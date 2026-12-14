import { createHash, randomBytes } from 'node:crypto';
import {
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  Optional,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Types, type Connection, type Model } from 'mongoose';
import { MAILER, type Mailer } from '../../common/contracts';
import { AppException } from '../../common/errors/app.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { PasswordService } from '../../common/security/password.service';
import { AccountStatus, SessionsService, UsersService } from '../users';
import { PasswordReset } from './schemas/password-reset.schema';
import { runInBackground } from '../../common/utils/background';

/** ACC-07: how long a reset link works. */
export const RESET_TTL_MINUTES = 30;
const RESET_TTL_MS = RESET_TTL_MINUTES * 60_000;

/** The frontend page the emailed link opens. */
export const RESET_PASSWORD_PATH = '/reset-password';

export const FORGOT_PASSWORD_MESSAGE = `If an account uses this email, we sent it a link to reset the password. The link works once, for ${RESET_TTL_MINUTES} minutes.`;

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
          'This reset link is invalid, already used or expired. Request a new one.',
      },
    ],
  );

/**
 * ACC-07: forgot-password by email. A request creates a random 256-bit token, stores only its SHA-256
 * (one row per account, so a newer request replaces, and so invalidates, the older link) and emails
 * the link. Using the link claims the row atomically (unused and not expired), so it works once. The
 * request answers the same for every email and sends the email without waiting, so neither the
 * response nor its timing tells whether an account exists. Only ACTIVE accounts get a link.
 */
@Injectable()
export class PasswordResetService {
  private readonly logger = new Logger(PasswordResetService.name);

  constructor(
    @InjectModel(PasswordReset.name)
    private readonly resets: Model<PasswordReset>,
    @InjectConnection() private readonly connection: Connection,
    private readonly users: UsersService,
    private readonly sessions: SessionsService,
    private readonly passwords: PasswordService,
    @Optional() @Inject(MAILER) private readonly mailer?: Mailer,
  ) {}

  /** Starts the reset in the background and answers at once with the generic message. */
  requestReset(email: string, now = new Date()): { message: string } {
    runInBackground(
      this.issue(email, now).catch((e: unknown) =>
        this.logger.warn(
          `Password reset email failed: ${e instanceof Error ? e.message.split('\n')[0] : String(e)}`,
        ),
      ),
    );
    return { message: FORGOT_PASSWORD_MESSAGE };
  }

  /** Creates (or replaces) the account's link and emails it; returns the token (tests only). */
  async issue(email: string, now = new Date()): Promise<string | null> {
    const account = await this.users.findForLogin(email);
    if (!account || account.status !== AccountStatus.Active) return null;
    const token = randomBytes(32).toString('base64url');
    await this.resets.updateOne(
      { userId: new Types.ObjectId(account.id) },
      {
        $set: {
          tokenHash: hashToken(token),
          expiresAt: new Date(now.getTime() + RESET_TTL_MS),
          usedAt: null,
        },
      },
      { upsert: true },
    );
    if (this.mailer) {
      const link = `${this.mailer.appUrl(RESET_PASSWORD_PATH)}?token=${token}`;
      await this.mailer.send({
        to: account.user.email,
        subject: 'Reset your Travel Platform password',
        text: [
          `Hello ${account.user.name},`,
          '',
          'Someone asked to reset the password of your Travel Platform account. To choose a new password, open this link:',
          '',
          link,
          '',
          `The link works once and expires in ${RESET_TTL_MINUTES} minutes. Asking for another link cancels this one.`,
          '',
          '--',
          'If you did not ask for this, ignore this email: your password stays the same.',
        ].join('\n'),
      });
    }
    return token;
  }

  /**
   * Sets the new password if the token is the account's latest link, unused and not expired. Claiming
   * the link and changing the password commit together; every session of the account then ends, and an
   * ACC-05 lock or a forced password change is cleared.
   */
  async reset(
    token: string,
    newPassword: string,
    now = new Date(),
  ): Promise<void> {
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) throw invalidLink();
    // bcrypt is slow on purpose; hash before the transaction so it stays short.
    const passwordHash = await this.passwords.hash(newPassword);
    const userId = await this.connection.transaction(async (session) => {
      const claimed = await this.resets
        .findOneAndUpdate(
          {
            tokenHash: hashToken(token),
            usedAt: null,
            expiresAt: { $gt: now },
          },
          { $set: { usedAt: now } },
          { session, returnDocument: 'after' },
        )
        .lean()
        .exec();
      if (!claimed) throw invalidLink();
      const id = claimed.userId.toHexString();
      if (!(await this.users.resetPassword(id, passwordHash, session))) {
        throw invalidLink();
      }
      return id;
    });
    await this.sessions.revokeAllForUser(userId);
  }
}
