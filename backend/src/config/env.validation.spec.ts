import { TEST_ENV } from '../../test/support/test-env';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { NodeEnv, PLATFORM_CURRENCIES, validateEnv } from './env.validation';

const base = { ...TEST_ENV, MONGODB_URI: 'mongodb://localhost:27017/x' };

describe('validateEnv (fail fast, TRVL-130)', () => {
  it('accepts a complete configuration and converts types', () => {
    const env = validateEnv(base);
    expect(env.NODE_ENV).toBe(NodeEnv.Test);
    expect(env.PORT).toBe(3000);
    expect(env.SESSION_IDLE_MINUTES).toBe(30);
    expect(env.COOKIE_SECURE).toBe(false);
    expect(env.AUTH_STUB).toBe(true);
  });

  it('defaults optional values', () => {
    const rest: Record<string, string> = { ...base };
    for (const key of ['AUTH_STUB', 'PORT', 'CORS_ORIGINS']) {
      delete rest[key];
    }
    const env = validateEnv(rest);
    expect(env.AUTH_STUB).toBe(false);
    expect(env.PORT).toBe(3000);
  });

  it.each([
    [undefined, undefined],
    ['0', 0],
    ['2', 2],
    ['loopback', 'loopback'],
    ['loopback, 10.0.0.0/8', 'loopback,10.0.0.0/8'],
  ])('reads TRUST_PROXY=%j as %j (ADR-0007)', (value, expected) => {
    const env = validateEnv(
      value === undefined ? base : { ...base, TRUST_PROXY: value },
    );
    expect(env.TRUST_PROXY).toBe(expected);
  });

  it.each(['-1', '1.5', 'yes', '10.0.0.0/40', 'loopback,bogus'])(
    'refuses TRUST_PROXY=%j with a message that names the accepted forms',
    (value) => {
      expect(() => validateEnv({ ...base, TRUST_PROXY: value })).toThrow(
        /TRUST_PROXY must be a number of proxies/,
      );
    },
  );

  it('requires NODE_ENV explicitly', () => {
    const rest: Record<string, string> = { ...base };
    delete rest.NODE_ENV;
    expect(() => validateEnv(rest)).toThrow(/NODE_ENV/);
  });

  it('names every missing variable', () => {
    expect(() => validateEnv({})).toThrow(
      /MONGODB_URI[\s\S]*JWT_SECRET[\s\S]*STRIPE_SECRET_KEY/,
    );
  });

  it.each([
    ['MONGODB_URI', 'postgres://x'],
    ['JWT_SECRET', 'short'],
    ['JWT_ACCESS_TTL', 'fifteen minutes'],
    ['COOKIE_SECURE', 'yes'],
    ['PLATFORM_CURRENCY', 'usd'],
    ['PLATFORM_CURRENCY', 'ZZZ'],
    // A real ISO 4217 code that the reference dataset does not seed (PAY-04).
    ['PLATFORM_CURRENCY', 'CHF'],
    ['STRIPE_SECRET_KEY', 'sk_live_123'],
    ['STRIPE_WEBHOOK_SECRET', 'abc'],
    ['FX_API_BASE_URL', 'not a url'],
    ['ADMIN_SEED_EMAIL', 'admin'],
    ['PORT', '70000'],
  ])('rejects invalid %s', (key, value) => {
    expect(() => validateEnv({ ...base, [key]: value })).toThrow(
      new RegExp(key),
    );
  });

  describe('production safety', () => {
    const prod = {
      ...base,
      NODE_ENV: 'production',
      AUTH_STUB: 'false',
      COOKIE_SECURE: 'true',
      JWT_SECRET: 'a-real-production-secret-with-enough-entropy-123',
      STRIPE_SECRET_KEY: 'sk_test_fakeproductionkey',
      STRIPE_WEBHOOK_SECRET: 'whsec_fakeproductionsecret',
      ADMIN_SEED_PASSWORD: 'Str0ng!AdminPass',
    };

    it('accepts a hardened production configuration', () => {
      expect(validateEnv(prod).NODE_ENV).toBe(NodeEnv.Production);
    });

    it.each([
      ['AUTH_STUB', 'true', /AUTH_STUB must be false/],
      ['COOKIE_SECURE', 'false', /COOKIE_SECURE must be true/],
      [
        'STRIPE_SECRET_KEY',
        'sk_test_replace_me',
        /STRIPE_SECRET_KEY still has/,
      ],
    ])('rejects %s=%s', (key, value, message) => {
      expect(() => validateEnv({ ...prod, [key]: value })).toThrow(message);
    });
  });
});

describe('PLATFORM_CURRENCY (PAY-04)', () => {
  it('allows exactly the currencies the reference dataset seeds (Countries.currency)', () => {
    const csv = readFileSync(
      join(__dirname, '..', '..', 'seed', 'data', 'Countries.csv'),
      'utf8',
    );
    const [header, ...rows] = csv.trim().split(/\r?\n/);
    const column = header.split(',').indexOf('currency');
    const seeded = new Set(rows.map((row) => row.split(',')[column].trim()));
    expect([...PLATFORM_CURRENCIES].sort()).toEqual([...seeded].sort());
  });

  it.each([...PLATFORM_CURRENCIES])('accepts %s', (code) => {
    expect(
      validateEnv({ ...base, PLATFORM_CURRENCY: code }).PLATFORM_CURRENCY,
    ).toBe(code);
  });
});

describe('SMTP settings (GEN-01-B)', () => {
  it('treats blank email settings as unset, as in .env.example', () => {
    const env = validateEnv({
      ...base,
      SMTP_HOST: '',
      SMTP_PORT: '',
      SMTP_SECURE: '',
      SMTP_USER: '',
      SMTP_PASS: '',
      MAIL_FROM: '',
      APP_URL: '',
    });
    expect(env.SMTP_HOST).toBeUndefined();
    expect(env.SMTP_PORT).toBeUndefined();
    expect(env.SMTP_SECURE).toBeUndefined();
    expect(env.MAIL_FROM).toBeUndefined();
    expect(env.APP_URL).toBeUndefined();
  });

  it('converts a configured SMTP server', () => {
    const env = validateEnv({
      ...base,
      SMTP_HOST: 'smtp.ethereal.email',
      SMTP_PORT: '587',
      SMTP_SECURE: 'false',
      SMTP_USER: 'someone@ethereal.email',
      SMTP_PASS: 'secret',
      MAIL_FROM: 'Travel Platform <no-reply@travel.local>',
      APP_URL: 'http://localhost:3001',
    });
    expect(env).toMatchObject({
      SMTP_HOST: 'smtp.ethereal.email',
      SMTP_PORT: 587,
      SMTP_SECURE: false,
      APP_URL: 'http://localhost:3001',
    });
  });

  it('rejects a bad port, a non-boolean TLS flag and a non-URL APP_URL', () => {
    expect(() =>
      validateEnv({
        ...base,
        SMTP_PORT: '70000',
        SMTP_SECURE: 'yes',
        APP_URL: 'not a url',
      }),
    ).toThrow(/SMTP_PORT[\s\S]*SMTP_SECURE[\s\S]*APP_URL/);
  });
});
