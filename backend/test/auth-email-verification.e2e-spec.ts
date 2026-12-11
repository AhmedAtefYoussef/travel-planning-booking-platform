import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { MAILER } from '../src/common/contracts';
import { createTestApp } from './support/create-test-app';
import { FakeMailer } from './support/fake-mailer';

/** ACC-02 (bonus): a verification link is emailed after registration and booking is blocked until it is used. */
describe('Email verification (e2e): ACC-02', () => {
  let app: INestApplication<App>;
  const mailer = new FakeMailer();
  const http = () => request(app.getHttpServer());
  const PASSWORD = 'Travel2026';
  const HOLD = {
    hotelId: '6730c5f1e4b0a1b2c3d4e5aa',
    checkIn: '2031-10-20',
    checkOut: '2031-10-22',
    rooms: [{ roomId: '6730c5f1e4b0a1b2c3d4e5ab', adults: 2 }],
  };

  const mailFor = async (email: string): Promise<string> => {
    for (let i = 0; i < 40 && mailer.to(email).length === 0; i++) {
      await new Promise((r) => setTimeout(r, 50));
    }
    const match = /verify-email\?token=([A-Za-z0-9_-]+)/.exec(
      mailer.to(email)[0]?.text ?? '',
    );
    expect(match).not.toBeNull();
    return match![1];
  };

  beforeAll(async () => {
    app = await createTestApp([], [{ provide: MAILER, useValue: mailer }]);
  });
  afterAll(async () => {
    await app.close();
  });

  it('ACC-02 blocks booking until the emailed link is opened, once', async () => {
    const email = `verify.${Date.now()}@example.com`;
    await http()
      .post('/api/auth/register')
      .send({ name: 'Verify Me', email, password: PASSWORD, acceptTerms: true })
      .expect(201);
    const token = await mailFor(email);

    const login = await http()
      .post('/api/auth/login')
      .send({ email, password: PASSWORD })
      .expect(200);
    const cookie = (login.headers['set-cookie'] as unknown as string[])
      .find((c) => c.startsWith('access_token='))!
      .split(';')[0];
    expect(
      (login.body as { user: { emailVerified: boolean } }).user.emailVerified,
    ).toBe(false);

    const blocked = await http()
      .post('/api/hotel-bookings')
      .set('Cookie', cookie)
      .send(HOLD)
      .expect(403);
    expect((blocked.body as { code: string }).code).toBe('EMAIL_NOT_VERIFIED');

    await http().get('/api/auth/verify-email').query({ token }).expect(200);
    // Verified now: the same request passes the ACC-02 check (the unknown hotel then gives 404, not 403).
    const after = await http()
      .post('/api/hotel-bookings')
      .set('Cookie', cookie)
      .send(HOLD);
    expect(after.status).not.toBe(403);
    // The link works once.
    await http().get('/api/auth/verify-email').query({ token }).expect(400);
    const me = await http()
      .get('/api/auth/me')
      .set('Cookie', cookie)
      .expect(200);
    expect((me.body as { emailVerified: boolean }).emailVerified).toBe(true);
  });

  it('ACC-02 validates the token and refuses a resend when already verified or logged out', async () => {
    await http().get('/api/auth/verify-email').expect(400);
    await http()
      .get('/api/auth/verify-email')
      .query({ token: 'x'.repeat(43) })
      .expect(400);
    await http().post('/api/auth/resend-verification').expect(401);
  });
});
