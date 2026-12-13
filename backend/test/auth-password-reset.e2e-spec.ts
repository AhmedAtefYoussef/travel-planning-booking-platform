import { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import request from 'supertest';
import { App } from 'supertest/types';
import { Role } from '../src/common/auth/auth.types';
import { MAILER } from '../src/common/contracts';
import { PasswordResetService } from '../src/modules/auth/password-reset.service';
import { PasswordReset } from '../src/modules/auth/schemas/password-reset.schema';
import { AccountStatus, User } from '../src/modules/users';
import { loginAs, TEST_PASSWORD, type LoggedIn } from './support/auth';
import { createTestApp } from './support/create-test-app';
import { FakeMailer } from './support/fake-mailer';

const NEW_PASSWORD = 'Journey2027';
const GENERIC =
  'If an account uses this email, we sent it a link to reset the password. The link works once, for 30 minutes.';

/**
 * ACC-07: a user who forgot their password asks for a reset link by email; the link expires after 30
 * minutes, works once and is cancelled by a newer request, and the answer never reveals whether the
 * email has an account. Emails go to a FakeMailer (GEN-01-B), never a real inbox.
 */
describe('Forgot password (e2e): ACC-07', () => {
  let app: INestApplication<App>;
  let resets: Model<PasswordReset>;
  let users: Model<User>;
  let service: PasswordResetService;
  const mailer = new FakeMailer();
  const http = () => request(app.getHttpServer());

  const forgot = (email: unknown) =>
    http().post('/api/auth/forgot-password').send({ email });
  const reset = (token: unknown, newPassword: unknown = NEW_PASSWORD) =>
    http().post('/api/auth/reset-password').send({ token, newPassword });
  const login = (email: string, password: string) =>
    http().post('/api/auth/login').send({ email, password });

  /** The email is sent in the background: wait for it (at most 2 s). */
  const linkFor = async (email: string, nth = 1): Promise<string> => {
    for (let i = 0; i < 40 && mailer.to(email).length < nth; i++) {
      await new Promise((r) => setTimeout(r, 50));
    }
    const mail = mailer.to(email)[nth - 1];
    expect(mail).toBeDefined();
    const match = /reset-password\?token=([A-Za-z0-9_-]+)/.exec(mail.text);
    return match![1];
  };
  const fields = (body: { fieldErrors: { field: string }[] }) => [
    ...new Set(body.fieldErrors.map((e) => e.field)),
  ];
  const settle = () => new Promise((r) => setTimeout(r, 300));

  beforeAll(async () => {
    app = await createTestApp([], [{ provide: MAILER, useValue: mailer }]);
    resets = app.get(getModelToken(PasswordReset.name));
    users = app.get(getModelToken(User.name));
    service = app.get(PasswordResetService);
  });

  afterAll(async () => {
    await app.close();
  });

  it('ACC-07 emails a reset link; the new password works, the old one and the link do not', async () => {
    const user: LoggedIn = await loginAs(app, Role.User);
    const res = await forgot(user.email.toUpperCase()).expect(202);
    expect(res.body).toEqual({ message: GENERIC });

    const token = await linkFor(user.email);
    const [mail] = mailer.to(user.email);
    expect(mail.subject).toBe('Reset your Travel Platform password');
    expect(mail.text).toContain(
      `http://app.test/reset-password?token=${token}`,
    );
    expect(mail.text).toContain('expires in 30 minutes');

    // Only the token's hash is stored.
    const stored = (await resets
      .findOne({ userId: new Types.ObjectId(user.userId) })
      .lean())!;
    expect(stored.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(stored.tokenHash).not.toContain(token);

    await reset(token).expect(204);
    await login(user.email, NEW_PASSWORD).expect(200);
    await login(user.email, TEST_PASSWORD).expect(401);

    // Single use.
    const again = await reset(token, 'Another2028').expect(400);
    expect(again.body.fieldErrors).toEqual([
      {
        field: 'token',
        message:
          'This reset link is invalid, already used or expired. Request a new one.',
      },
    ]);
  });

  it('ACC-07 answers an unknown email exactly like a known one and sends nothing', async () => {
    const email = `nobody.${new Types.ObjectId().toHexString()}@example.com`;
    const res = await forgot(email).expect(202);
    expect(res.body).toEqual({ message: GENERIC });
    await settle();
    expect(mailer.to(email)).toEqual([]);
  });

  it('ACC-07 sends nothing to a suspended account, with the same answer', async () => {
    const user = await loginAs(app, Role.User);
    await users.updateOne(
      { _id: new Types.ObjectId(user.userId) },
      { $set: { status: AccountStatus.Suspended } },
    );
    await forgot(user.email)
      .expect(202)
      .expect((r) => expect(r.body).toEqual({ message: GENERIC }));
    await settle();
    expect(mailer.to(user.email)).toEqual([]);
  });

  it('ACC-07 cancels the older link when a newer one is requested', async () => {
    const user = await loginAs(app, Role.User);
    await forgot(user.email).expect(202);
    const first = await linkFor(user.email, 1);
    await forgot(user.email).expect(202);
    const second = await linkFor(user.email, 2);
    expect(second).not.toBe(first);
    await reset(first).expect(400);
    await reset(second).expect(204);
  });

  it('ACC-07 refuses a link older than 30 minutes', async () => {
    const user = await loginAs(app, Role.User);
    const token = (await service.issue(
      user.email,
      new Date(Date.now() - 31 * 60_000),
    ))!;
    await reset(token).expect(400);
    await login(user.email, TEST_PASSWORD).expect(200);
  });

  it('ACC-07 logs every session out and clears a lockout', async () => {
    const user = await loginAs(app, Role.User);
    for (let i = 0; i < 5; i++) await login(user.email, 'Wrong2026x');
    await login(user.email, TEST_PASSWORD).expect(403);

    await forgot(user.email).expect(202);
    await reset(await linkFor(user.email)).expect(204);

    await http().get('/api/auth/me').set('Cookie', user.cookie).expect(401);
    await login(user.email, NEW_PASSWORD).expect(200);
  });

  it('ACC-07 validates the input', async () => {
    const missing = await forgot(undefined).expect(400);
    expect(fields(missing.body)).toContain('email');

    const user = await loginAs(app, Role.User);
    await forgot(user.email).expect(202);
    const token = await linkFor(user.email);
    const weak = await reset(token, 'onlyletters').expect(400);
    expect(fields(weak.body)).toEqual(['newPassword']);
    // A rejected password does not use up the link.
    await reset(token).expect(204);

    const bad = await reset('not-a-token').expect(400);
    expect(fields(bad.body)).toEqual(['token']);
    const none = await reset(undefined).expect(400);
    expect(fields(none.body)).toContain('token');
  });
});
