import { INestApplication } from '@nestjs/common';
import { getConnectionToken, getModelToken } from '@nestjs/mongoose';
import { Connection, Model, Types } from 'mongoose';
import request from 'supertest';
import { App } from 'supertest/types';
import { Role } from '../src/common/auth/auth.types';
import {
  MAILER,
  NOTIFICATIONS_SERVICE,
  NotificationType,
  type NotificationsService,
} from '../src/common/contracts';
import {
  EmailStatus,
  Notification,
  NotificationEmailsJob,
} from '../src/modules/notifications';
import { User } from '../src/modules/users';
import { loginAs, type LoggedIn } from './support/auth';
import { createTestApp } from './support/create-test-app';
import { FakeMailer } from './support/fake-mailer';

/**
 * GEN-01-B: every GEN-01 notification is also emailed, and new moderators get an invitation. The
 * email is queued with the notification in the producer's transaction and sent by the email job, which
 * tests run directly with a fixed `now` (FakeMailer records instead of sending).
 */
describe('Notification emails (e2e): GEN-01-B', () => {
  let app: INestApplication<App>;
  let notifications: Model<Notification>;
  let users: Model<User>;
  let connection: Connection;
  let notifier: NotificationsService;
  let job: NotificationEmailsJob;
  let admin: LoggedIn;
  const mailer = new FakeMailer();
  const http = () => request(app.getHttpServer());
  const later = (ms: number) => new Date(Date.now() + ms);

  /** Sends every due email, as the job's ticks would (all of this suite's pending ones). */
  const drain = (now = later(0)) => job.sendPending(now);
  const emailOf = async (userId: string) =>
    (await notifications
      .findOne({ userId: new Types.ObjectId(userId) })
      .sort({ _id: -1 })
      .lean()
      .exec())!.email;
  const notify = (userId: string, title = 'Booking confirmed') =>
    notifier.notify({
      userId,
      type: NotificationType.BookingConfirmed,
      title,
      body: 'Your flight booking FL-ABC12345 is confirmed.',
      link: '/bookings/flights/6af0eaaec77901aa9f228658',
    });

  beforeAll(async () => {
    app = await createTestApp([], [{ provide: MAILER, useValue: mailer }]);
    notifications = app.get(getModelToken(Notification.name));
    users = app.get(getModelToken(User.name));
    connection = app.get(getConnectionToken());
    notifier = app.get(NOTIFICATIONS_SERVICE);
    job = app.get(NotificationEmailsJob);
    admin = await loginAs(app, Role.Admin);
    await drain();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    mailer.enabled = true;
    mailer.failNext(0);
  });

  it('GEN-01-B emails a notification to its user with a link into the app', async () => {
    const user = await loginAs(app, Role.User);
    await notify(user.userId);
    expect(await emailOf(user.userId)).toMatchObject({
      status: EmailStatus.Pending,
      attempts: 0,
    });

    const run = await drain();
    expect(run.sent).toBeGreaterThanOrEqual(1);
    const [email] = mailer.to(user.email);
    expect(email.subject).toBe('Booking confirmed');
    expect(email.text).toContain(
      'Your flight booking FL-ABC12345 is confirmed.',
    );
    expect(email.text).toContain(
      'Open it: http://app.test/bookings/flights/6af0eaaec77901aa9f228658',
    );
    expect(await emailOf(user.userId)).toMatchObject({
      status: EmailStatus.Sent,
      attempts: 1,
      lastError: null,
      sentAt: expect.any(Date) as Date,
    });

    // Sent once: later ticks do not send it again.
    await drain(later(60 * 60_000));
    expect(mailer.to(user.email)).toHaveLength(1);
  });

  it('GEN-01-B emails a real GEN-01 notification: an account suspension', async () => {
    const user = await loginAs(app, Role.User);
    await http()
      .patch(`/api/admin/accounts/${user.userId}/suspend`)
      .set('Cookie', admin.cookie)
      .send({ reason: 'Spam' })
      .expect(200);
    await drain();
    expect(mailer.to(user.email).map((m) => m.subject)).toEqual([
      'Your account has been suspended',
    ]);
  });

  it('GEN-01-B sends nothing for a notification whose transaction was rolled back', async () => {
    const user = await loginAs(app, Role.User);
    await expect(
      connection.transaction(async (session) => {
        await notifier.notify(
          {
            userId: user.userId,
            type: NotificationType.BookingConfirmed,
            title: 'Never committed',
            body: 'This change was rolled back.',
          },
          session,
        );
        throw new Error('roll back');
      }),
    ).rejects.toThrow('roll back');
    await drain();
    expect(mailer.to(user.email)).toEqual([]);
  });

  it('GEN-01-B retries a failed send, then gives up after 3 attempts', async () => {
    const retried = await loginAs(app, Role.User);
    await notify(retried.userId);
    mailer.failNext(1);
    expect((await drain()).retrying).toBe(1);
    expect(await emailOf(retried.userId)).toMatchObject({
      status: EmailStatus.Pending,
      attempts: 1,
      lastError: 'Connection timeout',
    });
    // Not before the 1-minute backoff, then sent.
    await drain();
    expect(mailer.to(retried.email)).toEqual([]);
    await drain(later(61_000));
    expect(mailer.to(retried.email)).toHaveLength(1);
    expect((await emailOf(retried.userId))!.status).toBe(EmailStatus.Sent);

    const failed = await loginAs(app, Role.User);
    await notify(failed.userId);
    mailer.failNext(3);
    await drain();
    await drain(later(61_000));
    await drain(later(61_000 + 121_000));
    expect(await emailOf(failed.userId)).toMatchObject({
      status: EmailStatus.Failed,
      attempts: 3,
      lastError: 'Connection timeout',
    });
    await drain(later(24 * 60 * 60_000));
    expect(mailer.to(failed.email)).toEqual([]);
  });

  it('GEN-01-B skips a notification whose account no longer exists', async () => {
    const user = await loginAs(app, Role.User);
    await notify(user.userId);
    await users.deleteOne({ _id: new Types.ObjectId(user.userId) });
    expect((await drain()).skipped).toBe(1);
    expect((await emailOf(user.userId))!.status).toBe(EmailStatus.Skipped);
  });

  it('GEN-01-B sends each email once when two job runs overlap', async () => {
    const user = await loginAs(app, Role.User);
    await notify(user.userId);
    await Promise.all([drain(), drain()]);
    expect(mailer.to(user.email)).toHaveLength(1);
  });

  it('GEN-01-B queues no email while SMTP is not configured', async () => {
    mailer.enabled = false;
    const user = await loginAs(app, Role.User);
    await notify(user.userId);
    expect(await emailOf(user.userId)).toBeUndefined();
    mailer.enabled = true;
    await drain();
    expect(mailer.to(user.email)).toEqual([]);
  });

  const newAirline = async (name: string, code: string) =>
    (
      await http()
        .post('/api/airlines')
        .set('Cookie', admin.cookie)
        .send({ name, code })
        .expect(201)
    ).body.id as string;
  const createModerator = (email: string, name: string, providerId: string) =>
    http().post('/api/admin/moderators').set('Cookie', admin.cookie).send({
      name,
      email,
      role: 'AIRLINE_MODERATOR',
      providerId,
      temporaryPassword: 'Temp2026x',
    });

  it('GEN-01-B invites a new moderator by email, without the temporary password', async () => {
    const airlineId = await newAirline('Invite Air', 'IV');
    const email = `mod.${new Types.ObjectId().toHexString()}@example.com`;
    await createModerator(email, 'Ops Lead', airlineId).expect(201);
    const [invite] = mailer.to(email);
    expect(invite.subject).toBe('You are now a moderator of Invite Air');
    expect(invite.text).toContain('Hello Ops Lead,');
    expect(invite.text).toContain('manage the airline Invite Air');
    expect(invite.text).toContain('Sign in: http://app.test/login');
    expect(invite.text).not.toContain('Temp2026x');
  });

  it('GEN-01-B still creates the moderator when the invitation cannot be sent', async () => {
    const airlineId = await newAirline('Quiet Air', 'IW');
    mailer.failNext(1);
    const email = `mod.${new Types.ObjectId().toHexString()}@example.com`;
    await createModerator(email, 'Front Desk', airlineId).expect(201);
    expect(await users.exists({ email })).not.toBeNull();
    expect(mailer.to(email)).toEqual([]);
  });
});
