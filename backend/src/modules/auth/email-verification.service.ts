import { createHash, randomBytes } from 'node:crypto';
import {
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  Optional,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model } from 'mongoose';
import { MAILER, type Mailer } from '../../common/contracts';
import { AppException } from '../../common/errors/app.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { UsersService } from '../users';
import { EmailVerification } from './schemas/email-verification.schema';
import { runInBackground } from '../../common/utils/background';

/** ACC-02: how long a verification link works. */
export const VERIFY_TTL_HOURS = 24;
const VERIFY_TTL_MS = VERIFY_TTL_HOURS * 60 * 60_000;

/** The frontend page the emailed link opens; it calls GET /api/auth/verify-email with the token. */
export const VERIFY_EMAIL_PATH = '/verify-email';

const hashToken = (token: string) =>
  createHash('sha256').update(token).digest('hex');

const invalidLink = () =>
  new AppException(
    HttpStatus.BAD_REQUEST,
    ErrorCode.VALIDATION_FAILED,
    'Validation failed',
    [
      {
        field: 'token',
        message:
          'This verification link is invalid, already used or expired. Request a new one.',
      },
    ],
  );

/**
 * ACC-02: email verification after registration. Registration (when SMTP is configured) flags the
 * account as "must verify" and emails a single-use link; booking is refused (403 EMAIL_NOT_VERIFIED)
 * until the link is opened. Only the token's SHA-256 is stored. Without SMTP nothing is flagged, so a
 * deployment with no mail server never locks anyone out.
 */
@Injectable()
export class EmailVerificationService {
  private readonly logger = new Logger(EmailVerificationService.name);

  constructor(
    @InjectModel(EmailVerification.name)
    private readonly links: Model<EmailVerification>,
    private readonly users: UsersService,
    @Optional() @Inject(MAILER) private readonly mailer?: Mailer,
  ) {}

  /** Starts verification for a new account in the background; never delays or fails registration. */
  start(user: { id: string; name: string; email: string }): void {
    runInBackground(
      this.issue(user).catch((e: unknown) =>
        this.logger.warn(
          `Verification email failed: ${e instanceof Error ? e.message.split('\n')[0] : String(e)}`,
        ),
      ),
    );
  }

  /** Flags the account and emails a fresh link (replacing any older one). Returns the token (tests only). */
  async issue(
    user: { id: string; name: string; email: string },
    now = new Date(),
  ): Promise<string | null> {
    if (!this.mailer?.enabled) return null;
    await this.users.requireEmailVerification(user.id);
    const token = randomBytes(32).toString('base64url');
    await this.links.updateOne(
      { userId: new Types.ObjectId(user.id) },
      {
        $set: {
          tokenHash: hashToken(token),
          expiresAt: new Date(now.getTime() + VERIFY_TTL_MS),
          usedAt: null,
        },
      },
      { upsert: true },
    );
    await this.mailer.send({
      to: user.email,
      subject: 'Verify your Travel Platform email',
      text: [
        `Hello ${user.name},`,
        '',
        'Welcome to Travel Platform. To start booking, confirm this is your email by opening:',
        '',
        `${this.mailer.appUrl(VERIFY_EMAIL_PATH)}?token=${token}`,
        '',
        `The link works once and expires in ${VERIFY_TTL_HOURS} hours.`,
        '',
        '--',
        'If you did not create this account, ignore this email.',
      ].join('\n'),
    });
    return token;
  }

  /** Claims the link atomically (unused, unexpired) and marks the account verified. */
  async verify(token: string, now = new Date()): Promise<void> {
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) throw invalidLink();
    const claimed = await this.links
      .findOneAndUpdate(
        { tokenHash: hashToken(token), usedAt: null, expiresAt: { $gt: now } },
        { $set: { usedAt: now } },
        { returnDocument: 'after' },
      )
      .lean()
      .exec();
    if (!claimed) throw invalidLink();
    await this.users.markEmailVerified(claimed.userId.toHexString(), now);
  }

  /**
   * Sends a new link to a logged-in account that still has to verify. An already verified account gets
   * 409 so the UI can hide the button; SMTP being off is reported as 503 rather than silently doing nothing.
   */
  async resend(userId: string): Promise<void> {
    const state = await this.users.findVerificationState(userId);
    if (!state) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.NOT_FOUND,
        'Account not found',
      );
    }
    if (state.verified) {
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.CONFLICT,
        'This email is already verified',
      );
    }
    if (!this.mailer?.enabled) {
      throw new AppException(
        HttpStatus.SERVICE_UNAVAILABLE,
        ErrorCode.SERVICE_UNAVAILABLE,
        'Email is not configured on this server, so a link cannot be sent',
      );
    }
    await this.issue({ id: userId, name: state.name, email: state.email });
  }
}
