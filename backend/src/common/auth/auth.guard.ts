import {
  CanActivate,
  ExecutionContext,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import { JsonWebTokenError } from 'jsonwebtoken';
import type { Request } from 'express';
import {
  SESSION_VALIDATOR,
  type SessionAccountStatus,
  type SessionValidator,
} from '../contracts';
import { AppException } from '../errors/app.exception';
import { ErrorCode } from '../errors/error-codes';
import { ACCESS_COOKIE, authUserFromClaims } from './auth-cookies';
import { AuthStubGuard } from './auth-stub.guard';
import {
  ALLOW_PENDING_PASSWORD_CHANGE_KEY,
  isPublicRoute,
  OPTIONAL_AUTH_KEY,
} from './auth.decorators';

declare module 'express' {
  interface Request {
    /** The session behind the access token (ACC-06); unset for stub callers. */
    sessionId?: string;
  }
}

/**
 * Global authentication guard (ACC-19, docs/architecture/auth-migration.md).
 *
 * - @Public() routes pass without a user.
 * - A request with an `access_token` cookie is authenticated from that signed token only; a bad or
 *   expired token is a 401, never a fall-through to the stub. Its session must also still be usable
 *   (not logged out, not idle for SESSION_IDLE_MINUTES), checked through SESSION_VALIDATOR (ACC-06),
 *   and its account must be ACTIVE: a suspended account gets 403, a deactivated or deleted one 401
 *   (ACC-11). A locked account (ACC-05) keeps its open sessions: the lock only stops new logins, so a
 *   stranger typing wrong passwords cannot log the real owner out.
 * - Without the cookie, the TRVL-131 stub (x-dev-user, AUTH_STUB=true, non-production, localhost)
 *   still works, so existing e2e suites and Swagger demos keep running until the stub is retired.
 *
 * Contract unchanged: `request.user` is an AuthUser or the request fails with 401.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  private readonly logger = new Logger(AuthGuard.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly stub: AuthStubGuard,
    @Inject(SESSION_VALIDATOR) private readonly sessions: SessionValidator,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();
    if (isPublicRoute(this.reflector, context)) {
      if (
        this.reflector.get<boolean | undefined>(
          OPTIONAL_AUTH_KEY,
          context.getHandler(),
        )
      ) {
        await this.attachOptionalUser(req);
      }
      return true;
    }
    const token = (req.cookies as Record<string, unknown> | undefined)?.[
      ACCESS_COOKIE
    ];
    if (typeof token !== 'string' || token.length === 0) {
      const allowed = this.stub.canActivate(context);
      // A stub caller naming a real account gets the same status and forced-change checks as a cookie
      // request (ACC-11, ACC-07a); stub ids that match no account (test doubles) are unaffected.
      const account = req.user
        ? await this.sessions.accountOf(req.user.id)
        : null;
      if (account) {
        this.assertUsable(account.status, account.mustChangePassword, context);
      }
      return allowed;
    }

    let claims: unknown;
    try {
      claims = await this.jwt.verifyAsync(token, { algorithms: ['HS256'] });
    } catch {
      throw sessionExpired();
    }
    const fromToken = authUserFromClaims(claims);
    if (!fromToken) throw sessionExpired();
    const sessionId = (claims as { sid: string }).sid;
    // ACC-06: a logged-out or 30-minute-idle session ends now, even though the JWT is still valid.
    // A background poll may mark a GET as passive so it does not renew the idle window. Only a GET
    // can do this, and a client can only shorten its own session by sending it.
    const passive =
      req.method === 'GET' && req.headers['x-session-passive'] === '1';
    const check = passive
      ? await this.sessions.touch(sessionId, fromToken.id, { passive: true })
      : await this.sessions.touch(sessionId, fromToken.id);
    if (!check.valid) throw sessionExpired();
    this.assertUsable(check.status, check.mustChangePassword, context);
    // Role and provider come from the database, not the token, so changes apply immediately.
    req.user = check.user;
    req.sessionId = sessionId;
    return true;
  }

  /**
   * @OptionalAuth() routes: set request.user when the access cookie is a valid token of a usable session
   * and an ACTIVE account; in every other case stay a guest and never throw (no 401/403 on a public page).
   */
  private async attachOptionalUser(req: Request): Promise<void> {
    const token = (req.cookies as Record<string, unknown> | undefined)?.[
      ACCESS_COOKIE
    ];
    if (typeof token !== 'string' || token.length === 0) return;
    try {
      const claims: unknown = await this.jwt.verifyAsync(token, {
        algorithms: ['HS256'],
      });
      const fromToken = authUserFromClaims(claims);
      if (!fromToken) return;
      const sessionId = (claims as { sid: string }).sid;
      const check = await this.sessions.touch(sessionId, fromToken.id);
      // A pending password change is not a usable session (ACC-07a): stay a guest.
      if (!check.valid || check.status !== 'ACTIVE' || check.mustChangePassword)
        return;
      req.user = check.user;
      req.sessionId = sessionId;
    } catch (err) {
      // A bad or expired token on a public page is just a guest. Anything else (for example the session
      // store being down) is still a guest, but is logged so the outage is visible.
      if (!(err instanceof JsonWebTokenError)) {
        this.logger.warn(
          `Optional authentication failed, serving as guest: ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
      }
    }
  }

  private assertUsable(
    status: SessionAccountStatus,
    mustChangePassword: boolean,
    context: ExecutionContext,
  ): void {
    // ACC-11, ACC-15/16: a suspension or deactivation applies from the next request.
    if (status === 'SUSPENDED') {
      throw new AppException(
        HttpStatus.FORBIDDEN,
        ErrorCode.ACCOUNT_SUSPENDED,
        'Your account is suspended. Please contact support.',
      );
    }
    if (status !== 'ACTIVE') throw sessionExpired();
    // ACC-07a, ACC-13: a temporary password must be replaced before the account can do anything else.
    if (mustChangePassword && !this.allowsPendingPasswordChange(context)) {
      throw new AppException(
        HttpStatus.FORBIDDEN,
        ErrorCode.PASSWORD_CHANGE_REQUIRED,
        'You must replace your temporary password first (PATCH /api/auth/change-password)',
      );
    }
  }

  private allowsPendingPasswordChange(context: ExecutionContext): boolean {
    return (
      this.reflector.getAllAndOverride<boolean | undefined>(
        ALLOW_PENDING_PASSWORD_CHANGE_KEY,
        [context.getHandler(), context.getClass()],
      ) === true
    );
  }
}

function sessionExpired(): AppException {
  return new AppException(
    HttpStatus.UNAUTHORIZED,
    ErrorCode.UNAUTHENTICATED,
    'Your session has expired or is invalid; please log in again',
  );
}
