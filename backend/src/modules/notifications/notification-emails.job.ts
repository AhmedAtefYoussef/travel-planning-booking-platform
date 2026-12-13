import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { MAILER, type Mailer } from '../../common/contracts';
import { IntervalJob, type JobTask } from '../../common/utils/interval-job';
import type { EnvironmentVariables } from '../../config/env.validation';
import { UsersService } from '../users';
import { EmailStatus, Notification } from './schemas/notification.schema';

export const EMAIL_JOB_INTERVAL_MS = 15_000;
/** Emails sent per tick at most, so one tick stays short. */
export const EMAIL_BATCH = 25;
/** Attempts before an email is given up as FAILED. */
export const EMAIL_MAX_ATTEMPTS = 3;
/** How long a claimed email is reserved for the attempt in progress (another instance skips it). */
export const EMAIL_LEASE_MS = 2 * 60_000;
/** Wait before retry n is n times this. */
export const EMAIL_RETRY_MS = 60_000;

type Claimed = Notification & { _id: Types.ObjectId };

export interface EmailRun {
  sent: number;
  failed: number;
  skipped: number;
  retrying: number;
}

/** "Connection timeout", "Invalid login: 535 ..." without anything after a newline; at most 300 chars. */
function shortReason(e: unknown): string {
  const raw = e instanceof Error ? e.message : String(e);
  return raw.split('\n')[0].slice(0, 300);
}

/**
 * GEN-01-B: sends the email copy of each notification queued by NotificationsService (the outbox). It
 * only sees committed notifications, because the outbox entry is written in the producer's transaction.
 * Each email is claimed with a conditional update (a lease), so several API instances never send the
 * same one twice at once; a failure is retried after 1, then 2 minutes, then marked FAILED. IntervalJob
 * runs it every 15 seconds outside tests, which call `sendPending` directly.
 */
@Injectable()
export class NotificationEmailsJob extends IntervalJob {
  constructor(
    @InjectModel(Notification.name)
    private readonly model: Model<Notification>,
    @Inject(MAILER) private readonly mailer: Mailer,
    private readonly users: UsersService,
    config: ConfigService<EnvironmentVariables, true>,
  ) {
    super(config, EMAIL_JOB_INTERVAL_MS, 'Notification email job');
  }

  protected tasks(): JobTask[] {
    return [
      { name: 'send pending emails', run: () => this.sendPending(new Date()) },
    ];
  }

  /** Sends up to EMAIL_BATCH due emails, oldest first. */
  async sendPending(now: Date): Promise<EmailRun> {
    const run: EmailRun = { sent: 0, failed: 0, skipped: 0, retrying: 0 };
    if (!this.mailer.enabled) return run;
    for (let i = 0; i < EMAIL_BATCH; i++) {
      const claimed = await this.claim(now);
      if (!claimed) break;
      run[await this.deliver(claimed, now)]++;
    }
    return run;
  }

  private claim(now: Date): Promise<Claimed | null> {
    return this.model
      .findOneAndUpdate(
        {
          'email.status': EmailStatus.Pending,
          'email.nextAttemptAt': { $lte: now },
        },
        {
          $set: {
            'email.nextAttemptAt': new Date(now.getTime() + EMAIL_LEASE_MS),
          },
          $inc: { 'email.attempts': 1 },
        },
        {
          sort: { 'email.nextAttemptAt': 1, _id: 1 },
          returnDocument: 'after',
          timestamps: false,
        },
      )
      .lean<Claimed>()
      .exec();
  }

  private async deliver(n: Claimed, now: Date): Promise<keyof EmailRun> {
    const attempts = n.email!.attempts;
    const [profile] = await this.users.findProfiles([n.userId.toHexString()]);
    if (!profile?.email) {
      await this.finish(n, attempts, {
        'email.status': EmailStatus.Skipped,
        'email.lastError': 'No account or email to send to',
      });
      return 'skipped';
    }
    try {
      await this.mailer.send({
        to: profile.email,
        subject: n.title,
        text: this.text(n),
      });
    } catch (e) {
      const lastError = shortReason(e);
      if (attempts >= EMAIL_MAX_ATTEMPTS) {
        await this.finish(n, attempts, {
          'email.status': EmailStatus.Failed,
          'email.lastError': lastError,
        });
        this.logger.warn(
          `Email of notification ${n._id.toHexString()} failed after ${attempts} attempts: ${lastError}`,
        );
        return 'failed';
      }
      await this.finish(n, attempts, {
        'email.nextAttemptAt': new Date(
          now.getTime() + attempts * EMAIL_RETRY_MS,
        ),
        'email.lastError': lastError,
      });
      return 'retrying';
    }
    await this.finish(n, attempts, {
      'email.status': EmailStatus.Sent,
      'email.sentAt': now,
      'email.lastError': null,
    });
    return 'sent';
  }

  /** Records the outcome only if no later claim of the same email happened meanwhile. */
  private async finish(
    n: Claimed,
    attempts: number,
    set: Record<string, unknown>,
  ): Promise<void> {
    await this.model
      .updateOne(
        { _id: n._id, 'email.attempts': attempts },
        { $set: set },
        { timestamps: false },
      )
      .exec();
  }

  private text(n: Claimed): string {
    const lines = [n.body];
    if (n.link) lines.push('', `Open it: ${this.mailer.appUrl(n.link)}`);
    lines.push(
      '',
      '--',
      'You get this email because of activity on your Travel Platform account.',
      'You can also find this message under Notifications in the app.',
    );
    return lines.join('\n');
  }
}
