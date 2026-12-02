import { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import request from 'supertest';
import { App } from 'supertest/types';
import { Role } from '../src/common/auth/auth.types';
import { UPCOMING_BOOKINGS, UpcomingBookings } from '../src/common/contracts';
import { Session, User } from '../src/modules/users';
import { loginAs } from './support/auth';
import { createTestApp } from './support/create-test-app';

const noBookings: UpcomingBookings = {
  countUpcomingConfirmed: () => Promise.resolve(0),
};

/**
 * ACC-05 (TRVL-192): a wrong current password on change-password or account deactivation counts toward
 * the same lockout as a wrong login password, so a stolen session cannot brute-force the password.
 */
describe('Password confirmations count toward the lockout (e2e): ACC-05', () => {
  let app: INestApplication<App>;
  let users: Model<User>;
  let sessions: Model<Session>;
  const http = () => request(app.getHttpServer());
  const CURRENT = 'Travel2026';
  const WRONG = 'WrongPass1';

  const change = (cookie: string, currentPassword: string) =>
    http()
      .patch('/api/auth/change-password')
      .set('Cookie', cookie)
      .send({ currentPassword, newPassword: 'Journey2027' });
  const deactivate = (cookie: string, password: string) =>
    http().delete('/api/users/me').set('Cookie', cookie).send({ password });
  const login = (email: string, password: string) =>
    http().post('/api/auth/login').send({ email, password });
  const stored = (userId: string) =>
    users.findById(new Types.ObjectId(userId)).lean();

  beforeAll(async () => {
    app = await createTestApp(
      [],
      [{ provide: UPCOMING_BOOKINGS, useValue: noBookings }],
    );
    users = app.get(getModelToken(User.name));
    sessions = app.get(getModelToken(Session.name));
  });

  afterAll(async () => {
    await app.close();
  });

  const cases: [string, (cookie: string, pw: string) => request.Test][] = [
    ['PATCH /auth/change-password', change],
    ['DELETE /users/me', deactivate],
  ];

  describe.each(cases)('%s', (_name, act) => {
    it('locks the account on the 5th wrong answer, ends its sessions, and login refuses during the lock', async () => {
      const me = await loginAs(app, Role.User);
      for (let i = 0; i < 4; i += 1) {
        const res = await act(me.cookie, WRONG).expect(400);
        expect(res.body.code).toBe('VALIDATION_FAILED');
      }
      expect((await stored(me.userId))?.failedLoginCount).toBe(4);

      const fifth = await act(me.cookie, WRONG).expect(403);
      expect(fifth.body.code).toBe('ACCOUNT_LOCKED');
      expect((await stored(me.userId))?.lockedUntil).toBeDefined();
      expect(
        await sessions.countDocuments({
          userId: new Types.ObjectId(me.userId),
          revokedAt: { $exists: true },
        }),
      ).toBeGreaterThan(0);

      // The caller's session is gone, and even the right password is refused during the lock.
      await act(me.cookie, CURRENT).expect(401);
      const refused = await login(me.email, CURRENT).expect(403);
      expect(refused.body.code).toBe('ACCOUNT_LOCKED');
    });

    it('answers ACCOUNT_LOCKED (even to the right password) while a lock is in force', async () => {
      const me = await loginAs(app, Role.User);
      await users.updateOne(
        { _id: new Types.ObjectId(me.userId) },
        { $set: { lockedUntil: new Date(Date.now() + 600_000) } },
      );
      const res = await act(me.cookie, CURRENT).expect(403);
      expect(res.body.code).toBe('ACCOUNT_LOCKED');
    });
  });

  it('a right answer resets the counter like a successful login', async () => {
    const me = await loginAs(app, Role.User);
    for (let i = 0; i < 3; i += 1) await change(me.cookie, WRONG).expect(400);
    expect((await stored(me.userId))?.failedLoginCount).toBe(3);
    await change(me.cookie, CURRENT).expect(204);
    expect((await stored(me.userId))?.failedLoginCount).toBe(0);
  });
});
