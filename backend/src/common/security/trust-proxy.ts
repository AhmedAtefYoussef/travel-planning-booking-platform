import { isIP } from 'node:net';

/** Express names for address groups ("trust proxy" accepts them next to plain addresses and CIDR ranges). */
const GROUPS = new Set(['loopback', 'linklocal', 'uniquelocal']);

function isValidEntry(entry: string): boolean {
  if (GROUPS.has(entry.toLowerCase())) return true;
  const [address, prefix, ...rest] = entry.split('/');
  const version = isIP(address);
  if (version === 0 || rest.length > 0) return false;
  if (prefix === undefined) return true;
  return /^\d+$/.test(prefix) && Number(prefix) <= (version === 4 ? 32 : 128);
}

/**
 * ADR-0007: reads TRUST_PROXY, the setting that tells Express which sources may report the client's
 * address in X-Forwarded-For. It is either a number (that many proxies in front of the API: 0 trusts
 * none) or a comma-separated list of the addresses to trust (loopback, linklocal, uniquelocal, an IP or a
 * CIDR range). Returns null when the value is neither.
 *
 * A list is the safer form: with a count, a client that can reach the API directly could send its own
 * X-Forwarded-For and get a fresh rate-limit bucket on every request; with a list, the header is only
 * believed when it comes from one of the listed addresses.
 */
export function parseTrustProxy(raw: unknown): number | string | null {
  if (typeof raw === 'number')
    return Number.isInteger(raw) && raw >= 0 ? raw : null;
  if (typeof raw !== 'string') return null;
  const value = raw.trim();
  if (/^\d+$/.test(value)) return Number(value);
  const entries = value.split(',').map((entry) => entry.trim());
  return entries.length > 0 && entries.every(isValidEntry)
    ? entries.join(',')
    : null;
}
