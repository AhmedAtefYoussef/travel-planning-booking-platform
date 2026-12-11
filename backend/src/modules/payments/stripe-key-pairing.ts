/**
 * PAY-01: the publishable key (browser) and the secret key (server) must come from the same Stripe account,
 * or Stripe Elements cannot load the PaymentIntent. A Stripe test publishable key starts with
 * `pk_test_51` followed by the account id without its `acct_1` prefix, so the pairing can be checked
 * from the account id Stripe reports for the secret key. Pure functions: no keys are ever logged.
 */

const PK_TEST_PREFIX = 'pk_test_51';
const ACCOUNT_PREFIX = 'acct_1';

/** Characters of an account id that are safe to show (never the keys). */
export const ACCOUNT_PREFIX_LENGTH = 9;

/** Whether the publishable key belongs to the Stripe account (`acct_1...`) the secret key authenticates as. */
export function publishableKeyMatchesAccount(
  publishableKey: string,
  accountId: string,
): boolean {
  if (!publishableKey.startsWith(PK_TEST_PREFIX)) return false;
  if (!accountId.startsWith(ACCOUNT_PREFIX)) return false;
  const suffix = accountId.slice(ACCOUNT_PREFIX.length);
  if (suffix.length < 3) return false;
  return publishableKey.slice(PK_TEST_PREFIX.length).startsWith(suffix);
}

/** `acct_1ABC` (the first 9 characters) of an account id; safe to log. */
export function accountIdPrefix(accountId: string): string {
  return accountId.slice(0, ACCOUNT_PREFIX_LENGTH);
}

/**
 * The account prefix a publishable key implies (`acct_1` plus the next 3 characters), or null when the
 * key does not have the `pk_test_51...` shape. Safe to log.
 */
export function accountPrefixOfPublishableKey(
  publishableKey: string,
): string | null {
  if (!publishableKey.startsWith(PK_TEST_PREFIX)) return null;
  const rest = publishableKey.slice(
    PK_TEST_PREFIX.length,
    PK_TEST_PREFIX.length + 3,
  );
  return rest.length === 3 ? `${ACCOUNT_PREFIX}${rest}` : null;
}

/** `test`, `live` or `unknown`, from the key's prefix only. */
export function keyMode(key: string): 'test' | 'live' | 'unknown' {
  if (/^(sk|rk)_test_/.test(key)) return 'test';
  if (/^(sk|rk)_live_/.test(key)) return 'live';
  return 'unknown';
}

/**
 * The account id the Stripe CLI is logged in to, from `stripe config --list`. Reads only the
 * `account_id` line (never the key lines).
 */
export function parseStripeCliAccountId(configList: string): string | null {
  const m = /^\s*account_id\s*=\s*['"]?(acct_[A-Za-z0-9]+)['"]?\s*$/m.exec(
    configList,
  );
  return m ? m[1] : null;
}
