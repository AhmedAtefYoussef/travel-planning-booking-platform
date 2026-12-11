import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import type { OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppException } from '../../common/errors/app.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import {
  NodeEnv,
  type EnvironmentVariables,
} from '../../config/env.validation';
import { STRIPE_GATEWAY, type StripeGateway } from './stripe-gateway';
import {
  accountIdPrefix,
  accountPrefixOfPublishableKey,
  publishableKeyMatchesAccount,
} from './stripe-key-pairing';

export type KeyPairing = 'unchecked' | 'paired' | 'mismatch';

/**
 * PAY-01: at startup, checks once that STRIPE_PUBLISHABLE_KEY and STRIPE_SECRET_KEY belong to the same
 * Stripe account (GET /v1/account with the secret key). A mismatch is logged as an ERROR and makes
 * payment creation answer 503 PAYMENT_MISCONFIGURED instead of handing the browser a client secret its
 * publishable key cannot open. An unreachable Stripe only warns: the app keeps running. Skipped in
 * NODE_ENV=test and when either key is unset. Never logs a key, only the first 9 characters of the
 * account ids.
 */
@Injectable()
export class StripeKeyCheckService implements OnApplicationBootstrap {
  private readonly logger = new Logger(StripeKeyCheckService.name);
  private pairing: KeyPairing = 'unchecked';

  constructor(
    private readonly config: ConfigService<EnvironmentVariables, true>,
    @Inject(STRIPE_GATEWAY) private readonly stripe: StripeGateway,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    if (this.config.get('NODE_ENV', { infer: true }) === NodeEnv.Test) return;
    await this.check();
  }

  get state(): KeyPairing {
    return this.pairing;
  }

  /** Throws 503 PAYMENT_MISCONFIGURED while the keys are known to belong to different accounts. */
  assertConfigured(): void {
    if (this.pairing !== 'mismatch') return;
    throw new AppException(
      HttpStatus.SERVICE_UNAVAILABLE,
      ErrorCode.PAYMENT_MISCONFIGURED,
      "Payments are misconfigured: STRIPE_PUBLISHABLE_KEY and STRIPE_SECRET_KEY belong to different Stripe accounts. Use both keys from the same account's test mode (run `npm run stripe:check` in backend/) and restart the API.",
    );
  }

  /** Runs the check; never throws. */
  async check(): Promise<KeyPairing> {
    const publishableKey = this.config.get('STRIPE_PUBLISHABLE_KEY', {
      infer: true,
    });
    if (!publishableKey) {
      this.pairing = 'unchecked';
      return this.pairing;
    }
    let accountId: string;
    try {
      accountId = await this.stripe.retrieveAccountId();
    } catch (e) {
      this.logger.warn(
        `Could not check that the Stripe keys belong to the same account (${e instanceof Error ? e.message : String(e)}); continuing`,
      );
      this.pairing = 'unchecked';
      return this.pairing;
    }
    if (publishableKeyMatchesAccount(publishableKey, accountId)) {
      this.pairing = 'paired';
      this.logger.log(
        `Stripe keys belong to the same account (${accountIdPrefix(accountId)})`,
      );
    } else {
      this.pairing = 'mismatch';
      this.logger.error(
        `Stripe keys do not match: STRIPE_SECRET_KEY is for account ${accountIdPrefix(accountId)} but STRIPE_PUBLISHABLE_KEY is for account ${accountPrefixOfPublishableKey(publishableKey) ?? '(unrecognised key format)'}. Payments are refused (503 PAYMENT_MISCONFIGURED) until both come from the same Stripe test account; run npm run stripe:check.`,
      );
    }
    return this.pairing;
  }
}
