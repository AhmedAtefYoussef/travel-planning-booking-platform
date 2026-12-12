import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import {
  CREDENTIALS_RATE_LIMIT,
  DEFAULT_RATE_LIMIT,
} from '../src/common/security/rate-limit';
import { createTestApp } from './support/create-test-app';

/**
 * ADR-0007 (TRVL-183): per-IP rate limits. Off in the test environment by default, so this suite turns
 * them on for its own app and restores the setting afterwards.
 */
describe('Rate limiting (e2e): per-IP limits on credentials, payments and the API', () => {
  let app: INestApplication<App>;
  const previous = process.env.RATE_LIMIT_ENABLED;

  beforeAll(async () => {
    process.env.RATE_LIMIT_ENABLED = 'true';
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
    if (previous === undefined) delete process.env.RATE_LIMIT_ENABLED;
    else process.env.RATE_LIMIT_ENABLED = previous;
  });

  const login = () =>
    request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'nobody@example.com', password: 'WrongPass1' });

  it('refuses the 11th login in a minute with 429 TOO_MANY_REQUESTS and a Retry-After', async () => {
    for (let i = 0; i < CREDENTIALS_RATE_LIMIT; i += 1) {
      await login().expect(401);
    }
    const res = await login().expect(429);
    expect(res.body).toMatchObject({
      statusCode: 429,
      code: 'TOO_MANY_REQUESTS',
    });
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
    expect(Number(res.headers['retry-after'])).toBeLessThanOrEqual(60);
  });

  it('ignores X-Forwarded-For unless TRUST_PROXY is set, so a client cannot pick a fresh address', async () => {
    await login().set('X-Forwarded-For', '203.0.113.7').expect(429);
  });

  it('counts each endpoint separately: registration still answers after login is exhausted', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({})
      .expect(400);
  });

  it('never limits the Stripe webhook', async () => {
    for (let i = 0; i < CREDENTIALS_RATE_LIMIT * 3; i += 1) {
      await request(app.getHttpServer())
        .post('/api/payments/webhook')
        .set('Stripe-Signature', 't=1,v1=bad')
        .send({})
        .expect(400);
    }
  });

  it(`allows ${DEFAULT_RATE_LIMIT} other requests a minute, then answers 429`, async () => {
    const server = app.getHttpServer();
    for (let i = 0; i < DEFAULT_RATE_LIMIT; i += 1) {
      await request(server).get('/api/countries').expect(200);
    }
    await request(server).get('/api/countries').expect(429);
    // The health probe is exempt even then.
    await request(server).get('/api/health').expect(200);
  });
});

/** ACC-05 / GEN-13: the password-confirming routes share login's stricter limit, so a hijacked session cannot guess the password. */
describe('Rate limiting (e2e): password-confirming routes use the credentials limit', () => {
  let app: INestApplication<App>;
  const previous = process.env.RATE_LIMIT_ENABLED;
  let cookie: string;

  beforeAll(async () => {
    process.env.RATE_LIMIT_ENABLED = 'true';
    app = await createTestApp();
    const server = app.getHttpServer();
    const email = 'limit.user@example.com';
    await request(server)
      .post('/api/auth/register')
      .send({ name: 'Lim', email, password: 'Travel2026', acceptTerms: true })
      .expect(201);
    const res = await request(server)
      .post('/api/auth/login')
      .send({ email, password: 'Travel2026' })
      .expect(200);
    cookie = (res.headers['set-cookie'] as unknown as string[])
      .map((c) => c.split(';')[0])
      .join('; ');
  });

  afterAll(async () => {
    await app.close();
    if (previous === undefined) delete process.env.RATE_LIMIT_ENABLED;
    else process.env.RATE_LIMIT_ENABLED = previous;
  });

  it('refuses the 11th PATCH /auth/change-password in a minute with 429 and a Retry-After', async () => {
    const attempt = () =>
      request(app.getHttpServer())
        .patch('/api/auth/change-password')
        .set('Cookie', cookie)
        .send({ currentPassword: 'WrongPass1', newPassword: 'Journey2027' });
    for (let i = 0; i < CREDENTIALS_RATE_LIMIT; i += 1) {
      await attempt().expect(400);
    }
    const res = await attempt().expect(429);
    expect(res.body).toMatchObject({ code: 'TOO_MANY_REQUESTS' });
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
  });

  it('refuses the 11th DELETE /users/me in a minute, counted apart from change-password', async () => {
    const attempt = () =>
      request(app.getHttpServer())
        .delete('/api/users/me')
        .set('Cookie', cookie)
        .send({ password: 'WrongPass1' });
    for (let i = 0; i < CREDENTIALS_RATE_LIMIT; i += 1) {
      await attempt().expect(400);
    }
    const res = await attempt().expect(429);
    expect(res.body).toMatchObject({ code: 'TOO_MANY_REQUESTS' });
  });
});

/**
 * ADR-0007: behind the Next.js server (which reaches the API from a trusted address and passes on the
 * client's address in X-Forwarded-For), each client has its own bucket. Only a listed source is believed.
 */
describe('Rate limiting (e2e): TRUST_PROXY lists the sources whose X-Forwarded-For is believed', () => {
  let app: INestApplication<App>;
  const previous = {
    enabled: process.env.RATE_LIMIT_ENABLED,
    trust: process.env.TRUST_PROXY,
  };

  afterEach(async () => {
    await app.close();
    for (const [key, value] of [
      ['RATE_LIMIT_ENABLED', previous.enabled],
      ['TRUST_PROXY', previous.trust],
    ] as const) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  const boot = async (trust: string) => {
    process.env.RATE_LIMIT_ENABLED = 'true';
    process.env.TRUST_PROXY = trust;
    app = await createTestApp();
  };
  const loginFrom = (forwardedFor: string) =>
    request(app.getHttpServer())
      .post('/api/auth/login')
      .set('X-Forwarded-For', forwardedFor)
      .send({ email: 'nobody@example.com', password: 'WrongPass1' });

  it('gives each forwarded client its own bucket when the sender is listed', async () => {
    await boot('loopback');
    for (let i = 0; i < CREDENTIALS_RATE_LIMIT; i += 1) {
      await loginFrom('203.0.113.7').expect(401);
    }
    await loginFrom('203.0.113.7').expect(429);
    await loginFrom('203.0.113.8').expect(401);
  });

  it('counts the address the trusted sender saw, not one the client prepended', async () => {
    await boot('loopback');
    for (let i = 0; i < CREDENTIALS_RATE_LIMIT; i += 1) {
      await loginFrom(`198.51.100.${i}, 203.0.113.7`).expect(401);
    }
    await loginFrom('198.51.100.200, 203.0.113.7').expect(429);
  });

  it('ignores X-Forwarded-For from a sender that is not listed', async () => {
    await boot('10.99.99.99');
    for (let i = 0; i < CREDENTIALS_RATE_LIMIT; i += 1) {
      await loginFrom(`203.0.113.${i}`).expect(401);
    }
    await loginFrom('203.0.113.200').expect(429);
  });
});
