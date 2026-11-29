/** Temporary passwords set by an admin (ACC-07a, ACC-13): rules, generator. Pure and injectable. */
import { z } from 'zod';

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX_BYTES = 72;

export const PASSWORD_HINT = `At least ${PASSWORD_MIN} characters with a letter and a digit. The user must change it at the next login.`;

/** Same rules as the API (it stays the authority): length, one letter, one digit, 72 bytes. */
export const temporaryPasswordSchema = z
  .string()
  .min(PASSWORD_MIN, `Use at least ${PASSWORD_MIN} characters.`)
  .refine((v) => /[A-Za-z]/.test(v), 'Include at least one letter.')
  .refine((v) => /\d/.test(v), 'Include at least one digit.')
  .refine(
    (v) => new TextEncoder().encode(v).length <= PASSWORD_MAX_BYTES,
    `Use at most ${PASSWORD_MAX_BYTES} bytes.`,
  );

/** Fills the array with random 32-bit values. The default is the browser's CSPRNG. */
export type RandomFill = (values: Uint32Array) => Uint32Array;

export const secureRandomFill: RandomFill = (values) =>
  crypto.getRandomValues(values);

const LOWER = 'abcdefghijkmnopqrstuvwxyz';
const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const DIGITS = '23456789';
const SYMBOLS = '!#$%&*+-=?@';
const ALL = LOWER + UPPER + DIGITS + SYMBOLS;

export const GENERATED_LENGTH = 16;

const TWO_POW_32 = 0x100000000;

/** An unbiased integer in [0, max): values in the uneven tail of the 32-bit range are redrawn. */
function randomBelow(max: number, fill: RandomFill): number {
  const limit = TWO_POW_32 - (TWO_POW_32 % max);
  const buffer = new Uint32Array(1);
  for (;;) {
    const value = fill(buffer)[0];
    if (value < limit) return value % max;
  }
}

function pick(chars: string, fill: RandomFill): string {
  return chars[randomBelow(chars.length, fill)];
}

/**
 * A strong random password: one lowercase, one uppercase, one digit and one symbol, the rest from
 * all four sets (look-alike characters left out), then shuffled. Always passes the API rules.
 */
export function generatePassword(
  fill: RandomFill = secureRandomFill,
  length: number = GENERATED_LENGTH,
): string {
  const size = Math.max(length, 4);
  const chars = [
    pick(LOWER, fill),
    pick(UPPER, fill),
    pick(DIGITS, fill),
    pick(SYMBOLS, fill),
  ];
  while (chars.length < size) chars.push(pick(ALL, fill));
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = randomBelow(i + 1, fill);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}
