import {
  accountIdPrefix,
  accountPrefixOfPublishableKey,
  keyMode,
  parseStripeCliAccountId,
  publishableKeyMatchesAccount,
} from './stripe-key-pairing';

const ACCOUNT = 'acct_1QAbCdEfGhIjKlMn';
const PK_SAME = 'pk_test_51QAbCdEfGhIjKlMnXXXXXXXXXXXXXXXXXXXXXXXX';
const PK_OTHER = 'pk_test_51ZZzzYyyyXxxxWwwwXXXXXXXXXXXXXXXXXXXXXXXX';

describe('Stripe key pairing (PAY-01)', () => {
  describe('publishableKeyMatchesAccount', () => {
    it('is true when the key carries the account id after pk_test_51', () => {
      expect(publishableKeyMatchesAccount(PK_SAME, ACCOUNT)).toBe(true);
    });

    it('is false for a key of another account', () => {
      expect(publishableKeyMatchesAccount(PK_OTHER, ACCOUNT)).toBe(false);
    });

    it('is false for a live key, a secret key or a malformed key', () => {
      expect(
        publishableKeyMatchesAccount('pk_live_51QAbCdEfGhIjKlMnXXXX', ACCOUNT),
      ).toBe(false);
      expect(
        publishableKeyMatchesAccount('sk_test_51QAbCdEfGhIjKlMnXXXX', ACCOUNT),
      ).toBe(false);
      expect(publishableKeyMatchesAccount('', ACCOUNT)).toBe(false);
    });

    it('is false for an account id that is not acct_1... or is too short to compare', () => {
      expect(publishableKeyMatchesAccount(PK_SAME, 'acct_2QAbCdEf')).toBe(
        false,
      );
      expect(publishableKeyMatchesAccount(PK_SAME, 'acct_1')).toBe(false);
      expect(publishableKeyMatchesAccount(PK_SAME, 'acct_1QAb')).toBe(true);
      expect(publishableKeyMatchesAccount(PK_SAME, 'acct_1QA')).toBe(false);
      expect(publishableKeyMatchesAccount(PK_SAME, '')).toBe(false);
    });
  });

  describe('prefixes (safe to log)', () => {
    it('shows only the first 9 characters of an account id', () => {
      expect(accountIdPrefix(ACCOUNT)).toBe('acct_1QAb');
      expect(accountIdPrefix(ACCOUNT)).toHaveLength(9);
    });

    it('derives the same prefix from a publishable key without exposing it', () => {
      expect(accountPrefixOfPublishableKey(PK_SAME)).toBe('acct_1QAb');
      expect(accountPrefixOfPublishableKey('pk_live_51QAb')).toBeNull();
      expect(accountPrefixOfPublishableKey('pk_test_51Q')).toBeNull();
    });
  });

  describe('keyMode', () => {
    it('reads test or live from the prefix only', () => {
      expect(keyMode('sk_test_abc')).toBe('test');
      expect(keyMode('rk_test_abc')).toBe('test');
      expect(keyMode('sk_live_abc')).toBe('live');
      expect(keyMode('whatever')).toBe('unknown');
    });
  });

  describe('parseStripeCliAccountId', () => {
    it('reads only the account_id of `stripe config --list`', () => {
      const listing = [
        '[default]',
        "account_id = 'acct_1QAbCdEfGhIjKlMn'",
        "device_name = 'laptop'",
        "test_mode_api_key = 'rk_test_SECRETSECRET'",
        "test_mode_pub_key = 'pk_test_PUBPUBPUB'",
      ].join('\n');
      expect(parseStripeCliAccountId(listing)).toBe('acct_1QAbCdEfGhIjKlMn');
    });

    it('returns null when the CLI is not logged in', () => {
      expect(parseStripeCliAccountId("device_name = 'laptop'")).toBeNull();
      expect(parseStripeCliAccountId('')).toBeNull();
    });
  });
});
