/**
 * PAY-01: reports whether the Stripe configuration of this machine hangs together, so a publishable and a
 * secret key from different Stripe accounts are found in seconds instead of as a blank payment form.
 * Usage (from backend/): npm run stripe:check
 * Reports: secret key mode, the account the secret key belongs to, whether STRIPE_PUBLISHABLE_KEY belongs to
 * that account, whether a webhook secret is set and, when the Stripe CLI is installed, whether it is logged
 * in to the same account. Never prints a key: only modes, yes/no answers and the first 9 characters of
 * account ids.
 */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import {
  accountIdPrefix,
  accountPrefixOfPublishableKey,
  keyMode,
  parseStripeCliAccountId,
  publishableKeyMatchesAccount,
} from '../src/modules/payments/stripe-key-pairing';

const line = (label: string, value: string) =>
  console.log(`${label.padEnd(34)} ${value}`);

async function accountOf(secretKey: string): Promise<string> {
  const res = await fetch('https://api.stripe.com/v1/account', {
    headers: { Authorization: `Bearer ${secretKey}` },
    signal: AbortSignal.timeout(8_000),
  });
  const body = (await res.json().catch(() => ({}))) as {
    id?: string;
    error?: { message?: string };
  };
  if (!res.ok || typeof body.id !== 'string') {
    throw new Error(
      `Stripe answered ${res.status}${body.error?.message ? `: ${body.error.message}` : ''}`,
    );
  }
  return body.id;
}

/** The account id the Stripe CLI is logged in to, null when it is not installed or not logged in. */
function cliAccount(): { installed: boolean; accountId: string | null } {
  try {
    const out = execFileSync('stripe', ['config', '--list'], {
      encoding: 'utf8',
      timeout: 10_000,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    // Only the account id is read; the key lines of the listing are never kept or printed.
    return { installed: true, accountId: parseStripeCliAccountId(out) };
  } catch (e) {
    const missing = (e as NodeJS.ErrnoException).code === 'ENOENT';
    return { installed: !missing, accountId: null };
  }
}

async function main(): Promise<void> {
  if (existsSync('.env')) process.loadEnvFile('.env');
  let problems = 0;
  const secret = process.env.STRIPE_SECRET_KEY;
  const publishable = process.env.STRIPE_PUBLISHABLE_KEY;

  if (!secret) {
    line('Secret key (STRIPE_SECRET_KEY)', 'NOT SET');
    process.exit(1);
  }
  const mode = keyMode(secret);
  line('Secret key mode', mode);
  if (mode !== 'test') {
    line('', 'ERROR: the API only accepts test-mode keys (sk_test_...)');
    problems++;
  }

  let account: string | null = null;
  try {
    account = await accountOf(secret);
    line('Secret key account', accountIdPrefix(account));
  } catch (e) {
    line(
      'Secret key account',
      `UNKNOWN (${e instanceof Error ? e.message : String(e)})`,
    );
    problems++;
  }

  if (!publishable) {
    line(
      'Publishable key (STRIPE_PUBLISHABLE_KEY)',
      'not set (the frontend falls back to NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY)',
    );
  } else {
    const implied = accountPrefixOfPublishableKey(publishable);
    line('Publishable key account', implied ?? 'unrecognised key format');
    if (account) {
      const match = publishableKeyMatchesAccount(publishable, account);
      line('Publishable key matches secret key', match ? 'yes' : 'NO');
      if (!match) {
        line(
          '',
          'ERROR: both keys must come from the same Stripe account (test mode). Copy them from',
        );
        line('', 'https://dashboard.stripe.com/test/apikeys of one account.');
        problems++;
      }
    }
  }

  line(
    'Webhook secret (STRIPE_WEBHOOK_SECRET)',
    process.env.STRIPE_WEBHOOK_SECRET ? 'present' : 'MISSING',
  );
  if (!process.env.STRIPE_WEBHOOK_SECRET) problems++;

  const cli = cliAccount();
  if (!cli.installed) {
    line('Stripe CLI', 'not found on PATH (skipped)');
  } else if (!cli.accountId) {
    line('Stripe CLI', 'installed, but not logged in (run: stripe login)');
  } else {
    line('Stripe CLI account', accountIdPrefix(cli.accountId));
    if (account) {
      const same = cli.accountId === account;
      line('Stripe CLI same account as secret key', same ? 'yes' : 'NO');
      if (!same) {
        line(
          '',
          'ERROR: stripe listen would sign webhooks for another account; run stripe login with the right one.',
        );
        problems++;
      }
    }
  }

  console.log(problems === 0 ? '\nOK' : `\n${problems} problem(s) found`);
  process.exit(problems === 0 ? 0 : 1);
}

void main();
