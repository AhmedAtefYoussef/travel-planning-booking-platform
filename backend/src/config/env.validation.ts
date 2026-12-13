import { plainToInstance, Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  Max,
  Min,
  MinLength,
  Validate,
  ValidatorConstraint,
  ValidatorConstraintInterface,
  validateSync,
} from 'class-validator';
import { parseTrustProxy } from '../common/security/trust-proxy';

export enum NodeEnv {
  Development = 'development',
  Test = 'test',
  Production = 'production',
}

const toBoolean = ({ value }: { value: unknown }): unknown =>
  value === 'true' ? true : value === 'false' ? false : value;
const DURATION = /^\d+(ms|s|m|h|d)$/;

@ValidatorConstraint({ name: 'isTrustProxy' })
class IsTrustProxy implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    return parseTrustProxy(value) !== null;
  }

  defaultMessage(): string {
    return 'TRUST_PROXY must be a number of proxies (0, 1, ...) or a list of addresses: loopback, linklocal, uniquelocal, an IP or a CIDR range, separated by commas';
  }
}

/**
 * Every variable listed in .env.example. The app refuses to start when one is missing or malformed
 * (TRVL-130: fail fast), so a misconfigured teammate sees the exact variable instead of a runtime bug.
 */
/**
 * PAY-04: the single currency of every price, payment and refund. It must be one the reference dataset
 * seeds (Countries.currency), because it is also the FX base currency (TRVL-133). A unit test keeps this
 * list equal to seed/data/Countries.csv.
 */
export const PLATFORM_CURRENCIES: readonly string[] = [
  'AED',
  'EGP',
  'EUR',
  'GBP',
  'JPY',
  'SAR',
  'USD',
];

/** An empty `KEY=` line in .env means "not set" for the optional email settings. */
const blankToUndefined = ({ value }: { value: unknown }): unknown =>
  value === '' ? undefined : value;

export class EnvironmentVariables {
  /** Required (no default): a deployment that forgets it must not silently run as development. */
  @IsEnum(NodeEnv, {
    message: 'NODE_ENV must be development, test or production',
  })
  NODE_ENV!: NodeEnv;

  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(1)
  @Max(65535)
  PORT = 3000;

  @IsOptional()
  @IsString()
  CORS_ORIGINS?: string;

  @Matches(/^mongodb(\+srv)?:\/\/.+/, {
    message:
      'MONGODB_URI must be a mongodb:// or mongodb+srv:// connection string',
  })
  MONGODB_URI!: string;

  @IsString()
  @MinLength(32, { message: 'JWT_SECRET must be at least 32 characters' })
  JWT_SECRET!: string;

  @Matches(DURATION, { message: 'JWT_ACCESS_TTL must look like 15m, 1h, 900s' })
  JWT_ACCESS_TTL!: string;

  @Matches(DURATION, { message: 'JWT_REFRESH_TTL must look like 7d, 168h' })
  JWT_REFRESH_TTL!: string;

  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(1)
  SESSION_IDLE_MINUTES!: number;

  @Transform(toBoolean)
  @IsBoolean()
  COOKIE_SECURE!: boolean;

  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  AUTH_STUB = false;

  /**
   * Serve Swagger UI and its JSON at /api/docs. Unset: on outside production, off in production (no public
   * map of every route). Set it to true for a deployment that is graded through Swagger.
   */
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  SWAGGER_ENABLED?: boolean;

  /**
   * Per-IP request limits (ADR-0007). Unset: on everywhere except NODE_ENV=test. Set false only to load-test.
   */
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  RATE_LIMIT_ENABLED?: boolean;

  /**
   * Which sources may report the client's IP in X-Forwarded-For (Express "trust proxy"), so the rate limit
   * sees the client instead of the proxy: a number of proxies, or a list such as `loopback,10.0.0.0/8`
   * (safer, see trust-proxy.ts). Unset or 0 when the API is reached directly.
   */
  @IsOptional()
  @Transform(
    ({ value }: { value: unknown }): unknown => parseTrustProxy(value) ?? value,
  )
  @Validate(IsTrustProxy)
  TRUST_PROXY?: number | string;

  @IsIn(PLATFORM_CURRENCIES, {
    message: `PLATFORM_CURRENCY must be one of the seeded currencies: ${PLATFORM_CURRENCIES.join(', ')} (PAY-04)`,
  })
  PLATFORM_CURRENCY!: string;

  // Brief section 6.4: payments must use Stripe TEST mode, so live keys are rejected outright.
  @Matches(/^sk_test_/, {
    message: 'STRIPE_SECRET_KEY must be a Stripe test-mode key (sk_test_...)',
  })
  STRIPE_SECRET_KEY!: string;

  @Matches(/^whsec_/, {
    message: 'STRIPE_WEBHOOK_SECRET must start with whsec_',
  })
  STRIPE_WEBHOOK_SECRET!: string;

  @IsString()
  @IsNotEmpty()
  FX_API_KEY!: string;

  @IsUrl({ require_tld: false, protocols: ['http', 'https'] })
  FX_API_BASE_URL!: string;

  @IsString()
  @IsNotEmpty()
  UPLOAD_DIR!: string;

  /** Where uploaded images live: `disk` (UPLOAD_DIR, the default) or `mongo` (no persistent disk needed). */
  @IsOptional()
  @IsIn(['disk', 'mongo'])
  UPLOAD_STORAGE?: 'disk' | 'mongo';

  /** Bearer secret of the scheduler that calls GET /api/internal/jobs/run (Vercel Cron). Unset: refused. */
  @IsOptional()
  @IsString()
  @MinLength(16)
  CRON_SECRET?: string;

  @IsEmail()
  ADMIN_SEED_EMAIL!: string;

  /**
   * GEN-01-B email via SMTP. Unset SMTP_HOST: no email is sent (each one is logged instead). In development
   * use a test inbox such as Ethereal (smtp.ethereal.email, port 587), which catches mail and never delivers.
   */
  @Transform(blankToUndefined, { toClassOnly: true })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  SMTP_HOST?: string;

  @IsOptional()
  @Transform(({ value }) => (value === '' ? undefined : Number(value)))
  @IsInt()
  @Min(1)
  @Max(65535)
  SMTP_PORT?: number;

  /** true for implicit TLS (usually port 465); false uses STARTTLS when the server offers it. */
  @IsOptional()
  @Transform((args) => (args.value === '' ? undefined : toBoolean(args)))
  @IsBoolean()
  SMTP_SECURE?: boolean;

  @Transform(blankToUndefined, { toClassOnly: true })
  @IsOptional()
  @IsString()
  SMTP_USER?: string;

  @Transform(blankToUndefined, { toClassOnly: true })
  @IsOptional()
  @IsString()
  SMTP_PASS?: string;

  /** Sender, e.g. "Travel Platform <no-reply@travel.example>". */
  @Transform(blankToUndefined, { toClassOnly: true })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  MAIL_FROM?: string;

  /** Frontend base URL used for links in emails; defaults to the first CORS origin. */
  @Transform(blankToUndefined, { toClassOnly: true })
  @IsOptional()
  @IsUrl({ require_tld: false, protocols: ['http', 'https'] })
  APP_URL?: string;

  @IsString()
  @MinLength(8)
  ADMIN_SEED_PASSWORD!: string;
}

export function validateEnv(
  config: Record<string, unknown>,
): EnvironmentVariables {
  const env = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: false,
  });
  const errors = validateSync(env, { skipMissingProperties: false });
  if (errors.length > 0) {
    const details = errors
      .map(
        (e) =>
          `  - ${e.property}: ${Object.values(e.constraints ?? {}).join('; ')}`,
      )
      .join('\n');
    throw new Error(
      `Invalid environment configuration (see .env.example):\n${details}`,
    );
  }
  assertProductionSafe(env);
  return env;
}

// Matches every placeholder in .env.example, including ADMIN_SEED_PASSWORD=ChangeMe!2026 (no hyphen).
const PLACEHOLDER = /change-?me|replace_?me|placeholder/i;
const SECRET_KEYS = [
  'JWT_SECRET',
  'STRIPE_SECRET_KEY',
  'STRIPE_WEBHOOK_SECRET',
  'FX_API_KEY',
  'ADMIN_SEED_PASSWORD',
] as const;

/** Settings that are fine on a laptop but must never reach a deployed environment. */
function assertProductionSafe(env: EnvironmentVariables): void {
  if (env.NODE_ENV !== NodeEnv.Production) return;
  const problems: string[] = [];
  if (env.AUTH_STUB) problems.push('AUTH_STUB must be false in production');
  if (!env.COOKIE_SECURE) {
    problems.push('COOKIE_SECURE must be true in production');
  }
  for (const key of SECRET_KEYS) {
    if (PLACEHOLDER.test(env[key])) {
      problems.push(`${key} still has the .env.example placeholder value`);
    }
  }
  if (problems.length) {
    throw new Error(
      `Unsafe production configuration:\n${problems.map((p) => `  - ${p}`).join('\n')}`,
    );
  }
}
