import {
  Body,
  Controller,
  Get,
  HttpCode,
  Patch,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ApiAcceptedResponse,
  ApiBody,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import {
  ACCESS_COOKIE,
  clearAuthCookies,
  REFRESH_COOKIE,
  setAuthCookies,
} from '../../common/auth/auth-cookies';
import {
  AllowPendingPasswordChange,
  CurrentUser,
  Public,
  Roles,
} from '../../common/auth/auth.decorators';
import type { AuthUser } from '../../common/auth/auth.types';
import { AppException } from '../../common/errors/app.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { ApiErrorResponses } from '../../common/swagger/api-responses.decorator';
import { CredentialsRateLimit } from '../../common/security/rate-limit';
import type { EnvironmentVariables } from '../../config/env.validation';
import { UserProfileDto } from '../users';
import { AuthService, type LoginResult } from './auth.service';
import { ChangePasswordDto } from './dto/change-password.dto';
import { LoginDto, LoginResponseDto } from './dto/login.dto';
import {
  ForgotPasswordDto,
  ForgotPasswordResponseDto,
  ResetForgottenPasswordDto,
} from './dto/forgot-password.dto';
import { RegisterDto } from './dto/register.dto';
import { EmailVerificationService } from './email-verification.service';
import {
  VerifyEmailQueryDto,
  VerifyEmailResponseDto,
} from './dto/verify-email.dto';
import { PasswordResetService } from './password-reset.service';

/** A cookie value as a non-empty string, or undefined. */
function cookie(req: Request, name: string): string | undefined {
  const value = (req.cookies as Record<string, unknown> | undefined)?.[name];
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

/** Authentication and account entry points (ACC-01, ACC-04..ACC-08, ACC-19). */
@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  private readonly secureCookies: boolean;

  constructor(
    private readonly auth: AuthService,
    private readonly resets: PasswordResetService,
    private readonly verification: EmailVerificationService,
    config: ConfigService<EnvironmentVariables, true>,
  ) {
    this.secureCookies = config.get('COOKIE_SECURE', { infer: true });
  }

  @Post('register')
  @CredentialsRateLimit()
  @Public()
  @ApiOperation({
    summary: 'ACC-01 Guest registers an account',
    description:
      'Name, unique email, password (8+ characters with a letter and a digit) and the terms-and-privacy consent (`acceptTerms: true`). ' +
      'The new account is an active USER: the role cannot be chosen, so admins and moderators cannot self-register (ACC-18, ACC-13). ' +
      'Each broken rule is returned as a field error (400); an email that is already registered returns 409 EMAIL_ALREADY_REGISTERED. ' +
      'Registering does not log in; call POST /api/auth/login next.',
  })
  @ApiBody({
    type: RegisterDto,
    examples: {
      valid: {
        summary: 'Valid registration',
        value: {
          name: 'Mona Hassan',
          email: 'mona@example.com',
          password: 'Travel2026',
          acceptTerms: true,
        },
      },
      invalid: {
        summary: 'Invalid: bad email, password without a digit, no consent',
        value: {
          name: 'Mona Hassan',
          email: 'not-an-email',
          password: 'onlyletters',
          acceptTerms: false,
        },
      },
      selfPromotion: {
        summary: 'Rejected: choosing a role is not allowed',
        value: {
          name: 'Eve',
          email: 'eve@example.com',
          password: 'Travel2026',
          acceptTerms: true,
          role: 'ADMIN',
        },
      },
    },
  })
  @ApiCreatedResponse({
    type: UserProfileDto,
    description: 'The new account (never includes the password)',
  })
  @ApiErrorResponses(400, 409, 429)
  async register(@Body() dto: RegisterDto): Promise<UserProfileDto> {
    const profile = await this.auth.register(dto);
    // ACC-02: with SMTP configured, email a verification link in the background (never delays or fails sign-up).
    this.verification.start(profile);
    return profile;
  }

  @Get('verify-email')
  @CredentialsRateLimit()
  @Public()
  @ApiOperation({
    summary: 'ACC-02 (bonus) Verify my email with the emailed link',
    description:
      'The token from the verification email sent after registration (the link opens /verify-email, which calls this). ' +
      'It works once and for 24 hours; a newer link cancels the older one. A token that is unknown, used, replaced or expired returns 400 with a `token` field error. ' +
      'Until the email is verified the account can search and plan but cannot create a flight or hotel booking (403 EMAIL_NOT_VERIFIED). ' +
      'Registrations while SMTP (GEN-01-B) is not configured are not flagged, so a deployment without a mail server never blocks anyone.',
  })
  @ApiOkResponse({ type: VerifyEmailResponseDto })
  @ApiErrorResponses(400, 429)
  async verifyEmail(
    @Query() query: VerifyEmailQueryDto,
  ): Promise<VerifyEmailResponseDto> {
    await this.verification.verify(query.token);
    return { message: 'Your email is verified. You can now book.' };
  }

  @Post('resend-verification')
  @CredentialsRateLimit()
  @Roles()
  @HttpCode(202)
  @ApiOperation({
    summary: 'ACC-02 (bonus) Send me a new verification link',
    description:
      'For a logged-in account that has not verified its email: emails a new link and cancels the older one. Already verified: 409. SMTP not configured: 503. One IP may call this at most 10 times a minute (429).',
  })
  @ApiAcceptedResponse({ type: VerifyEmailResponseDto })
  @ApiErrorResponses(401, 409, 429, 503)
  async resendVerification(
    @CurrentUser() user: AuthUser,
  ): Promise<VerifyEmailResponseDto> {
    await this.verification.resend(user.id);
    return { message: 'We sent a new verification link to your email.' };
  }

  @Post('login')
  @CredentialsRateLimit()
  @Public()
  @HttpCode(200)
  @ApiOperation({
    summary: 'ACC-04 / ACC-05 / ACC-19 Log in with email and password',
    description:
      'Works for users, admins and moderators. On success it sets two httpOnly, SameSite=Lax cookies (Secure when COOKIE_SECURE=true): ' +
      '`access_token` (JWT, JWT_ACCESS_TTL, path /) and `refresh_token` (random, stored hashed, JWT_REFRESH_TTL, path /api/auth). ' +
      "No token is ever returned in the body (ACC-19); the body has the profile and `homePath`, the role's home page. " +
      'Unknown email or wrong password: 401 INVALID_CREDENTIALS "Invalid email or password". ' +
      'Suspended account (correct password): 403 ACCOUNT_SUSPENDED. ' +
      'ACC-05: the 5th consecutive wrong password locks the account for 15 minutes and returns 403 ACCOUNT_LOCKED with the minutes left; ' +
      'during the lock even the right password is refused. A successful login resets the counter. ' +
      'At most 5 logins of one account are checked at the same instant; extra simultaneous requests get 429 TOO_MANY_REQUESTS (no lock). ' +
      'One IP may call login and register at most 10 times a minute each (429 with Retry-After). ' +
      'In Swagger, after logging in, every "Try it out" call sends the cookie automatically.',
  })
  @ApiBody({
    type: LoginDto,
    examples: {
      admin: {
        summary:
          'Seeded admin (values from ADMIN_SEED_EMAIL / ADMIN_SEED_PASSWORD)',
        value: { email: 'admin@example.com', password: 'ChangeMe!2026' },
      },
      traveller: {
        summary: 'A registered user',
        value: { email: 'mona@example.com', password: 'Travel2026' },
      },
      wrongPassword: {
        summary: 'Fails with the generic message',
        value: { email: 'mona@example.com', password: 'WrongPass1' },
      },
    },
  })
  @ApiOkResponse({
    type: LoginResponseDto,
    description: 'Logged in; cookies set via Set-Cookie',
  })
  @ApiErrorResponses(400, 401, 403, 429)
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<LoginResponseDto> {
    const result = await this.auth.login(dto);
    this.setAuthCookies(res, result);
    return { user: result.user, homePath: result.homePath };
  }

  @Post('refresh')
  @Public()
  @HttpCode(200)
  @ApiOperation({
    summary: 'ACC-06 / ACC-19 Refresh the access cookie',
    description:
      'Uses the httpOnly `refresh_token` cookie (sent only to /api/auth) to issue a new `access_token` cookie and a new refresh token; ' +
      'the old refresh token stops working (rotation). No body is needed and no token is returned in the body. ' +
      'Fails with 401 and clears both cookies when the session was logged out, has had no authenticated request for SESSION_IDLE_MINUTES (30), ' +
      'is past JWT_REFRESH_TTL, or an already-rotated refresh token is replayed (which also ends the session, as a stolen token). ' +
      'If another tab refreshed with the same token within the last 10 seconds, the answer is 409 REFRESH_SUPERSEDED and the cookies are left alone: ' +
      'the frontend should simply retry its request with the new cookies. A suspended account gets 403 ACCOUNT_SUSPENDED.',
  })
  @ApiOkResponse({ type: LoginResponseDto, description: 'New cookies set' })
  @ApiErrorResponses(401, 403, 409)
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<LoginResponseDto> {
    try {
      const result = await this.auth.refresh(cookie(req, REFRESH_COOKIE));
      this.setAuthCookies(res, result);
      return { user: result.user, homePath: result.homePath };
    } catch (error) {
      // A tab that lost a refresh race must not wipe the cookies the winning request just set.
      if (!(
        error instanceof AppException &&
        error.code === ErrorCode.REFRESH_SUPERSEDED
      )) {
        this.clearAuthCookies(res);
      }
      throw error;
    }
  }

  @Post('logout')
  @Public()
  @HttpCode(204)
  @ApiOperation({
    summary: 'ACC-06 Log out',
    description:
      'Revokes the session on the server (its refresh token and access token stop working at once) and clears both auth cookies. ' +
      'Public on purpose, so a user whose access token already expired can still log out; it always answers 204, even when called twice.',
  })
  @ApiNoContentResponse({
    description: 'Logged out; cookies cleared via Set-Cookie',
  })
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.auth.logout(
      cookie(req, REFRESH_COOKIE),
      cookie(req, ACCESS_COOKIE),
    );
    this.clearAuthCookies(res);
  }

  private setAuthCookies(res: Response, result: LoginResult): void {
    setAuthCookies(res, this.secureCookies, result);
  }

  private clearAuthCookies(res: Response): void {
    clearAuthCookies(res, this.secureCookies);
  }

  @Post('forgot-password')
  @CredentialsRateLimit()
  @Public()
  @HttpCode(202)
  @ApiOperation({
    summary: 'ACC-07 Request a password reset link by email',
    description:
      'For a user who is not logged in. If an ACTIVE account uses this email, it is emailed a link to /reset-password that works once, for 30 minutes; a newer request cancels the older link. ' +
      'The answer is always the same 202 and message, whether or not the email belongs to an account, and the email is sent in the background, so neither the response nor its timing reveals which accounts exist. ' +
      'Needs SMTP (GEN-01-B); without it the request still answers 202 but no email can be sent. One IP may call this at most 10 times a minute (429 with Retry-After), like login.',
  })
  @ApiBody({
    type: ForgotPasswordDto,
    examples: {
      valid: { summary: 'Any email', value: { email: 'mona@example.com' } },
      missing: { summary: 'Invalid: no email (400)', value: {} },
    },
  })
  @ApiAcceptedResponse({ type: ForgotPasswordResponseDto })
  @ApiErrorResponses(400, 429)
  forgotPassword(@Body() dto: ForgotPasswordDto): ForgotPasswordResponseDto {
    return this.resets.requestReset(dto.email);
  }

  @Post('reset-password')
  @CredentialsRateLimit()
  @Public()
  @HttpCode(204)
  @ApiOperation({
    summary: 'ACC-07 Set a new password with the emailed reset link',
    description:
      'The token from the link and a new password that meets the ACC-01 rules (8+ characters with a letter and a digit). ' +
      'A token that is unknown, already used, replaced by a newer request or older than 30 minutes returns 400 with a `token` field error; a weak password returns 400 with a `newPassword` field error. ' +
      'On success the link stops working, every session of the account is logged out, and an ACC-05 lock or a forced password change (ACC-07a, ACC-13) is cleared. ' +
      'One IP may call this at most 10 times a minute (429 with Retry-After).',
  })
  @ApiBody({
    type: ResetForgottenPasswordDto,
    examples: {
      valid: {
        summary: 'Token from the email and a new password',
        value: {
          token: 'EXAMPLE_token_from_the_reset_email_link_xxx',
          newPassword: 'Journey2027',
        },
      },
      weak: {
        summary: 'Rejected: new password without a digit',
        value: {
          token: 'EXAMPLE_token_from_the_reset_email_link_xxx',
          newPassword: 'onlyletters',
        },
      },
    },
  })
  @ApiNoContentResponse({ description: 'Password reset; log in with it' })
  @ApiErrorResponses(400, 429)
  resetPassword(@Body() dto: ResetForgottenPasswordDto): Promise<void> {
    return this.resets.reset(dto.token, dto.newPassword);
  }

  @Patch('change-password')
  @CredentialsRateLimit()
  @Roles()
  @AllowPendingPasswordChange()
  @HttpCode(204)
  @ApiOperation({
    summary: 'ACC-08 Change my password',
    description:
      'Any logged-in account. Needs the current password and a new one that meets the ACC-01 rules (8+ characters with a letter and a digit). ' +
      'A wrong current password returns 400 with a `currentPassword` field error; a weak new password, or one equal to the current password, returns 400 with a `newPassword` field error. ' +
      'On success every other session of the account is logged out, this one stays logged in, and `mustChangePassword` is cleared (ACC-07a, ACC-13). ' +
      'One IP may call this at most 10 times a minute (429 with Retry-After), like login.',
  })
  @ApiBody({
    type: ChangePasswordDto,
    examples: {
      valid: {
        summary: 'Valid change',
        value: { currentPassword: 'Travel2026', newPassword: 'Journey2027' },
      },
      weakNew: {
        summary: 'Rejected: new password without a digit',
        value: { currentPassword: 'Travel2026', newPassword: 'onlyletters' },
      },
    },
  })
  @ApiNoContentResponse({ description: 'Password changed' })
  @ApiErrorResponses(400, 429)
  changePassword(
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
    @Body() dto: ChangePasswordDto,
  ): Promise<void> {
    return this.auth.changePassword(user, req.sessionId, dto);
  }

  @Get('me')
  @Roles()
  @AllowPendingPasswordChange()
  @ApiOperation({
    summary: 'ACC-04 / ACC-19 Current user',
    description:
      'Returns the logged-in account from the `access_token` cookie. The frontend uses this instead of reading any token (ACC-19). ' +
      '401 when not logged in, when the session expired, or when the account no longer exists.',
  })
  @ApiOkResponse({ type: UserProfileDto })
  me(@CurrentUser() user: AuthUser): Promise<UserProfileDto> {
    return this.auth.me(user);
  }
}
