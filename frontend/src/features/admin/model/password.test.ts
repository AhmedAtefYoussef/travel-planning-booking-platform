import { describe, expect, it } from 'vitest';
import {
  GENERATED_LENGTH,
  PASSWORD_MAX_BYTES,
  generatePassword,
  temporaryPasswordSchema,
  type RandomFill,
} from './password';

/** A small deterministic generator (LCG) so the tests never depend on real randomness. */
function seeded(seed: number): RandomFill {
  let state = seed >>> 0;
  return (values) => {
    for (let i = 0; i < values.length; i += 1) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      values[i] = state;
    }
    return values;
  };
}

describe('temporaryPasswordSchema', () => {
  it.each([
    ['', 'Use at least 8 characters.'],
    ['short1', 'Use at least 8 characters.'],
    ['12345678', 'Include at least one letter.'],
    ['abcdefgh', 'Include at least one digit.'],
  ])('rejects %j', (value, message) => {
    const result = temporaryPasswordSchema.safeParse(value);
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((i) => i.message)).toContain(message);
  });

  it('accepts a password with a letter and a digit', () => {
    expect(temporaryPasswordSchema.safeParse('Temp2026x').success).toBe(true);
  });

  it('rejects more than 72 bytes (multi-byte characters count)', () => {
    expect(
      temporaryPasswordSchema.safeParse('a1'.repeat(PASSWORD_MAX_BYTES / 2))
        .success,
    ).toBe(true);
    expect(
      temporaryPasswordSchema.safeParse(`${'é'.repeat(37)}a1`).success,
    ).toBe(false);
  });
});

describe('generatePassword', () => {
  it('has the default length and always passes the API rules', () => {
    for (let seed = 1; seed <= 50; seed += 1) {
      const password = generatePassword(seeded(seed));
      expect(password).toHaveLength(GENERATED_LENGTH);
      expect(temporaryPasswordSchema.safeParse(password).success).toBe(true);
      expect(password).toMatch(/[a-z]/);
      expect(password).toMatch(/[A-Z]/);
      expect(password).toMatch(/\d/);
      expect(password).toMatch(/[!#$%&*+\-=?@]/);
    }
  });

  it('leaves look-alike characters out', () => {
    for (let seed = 1; seed <= 50; seed += 1)
      expect(generatePassword(seeded(seed))).not.toMatch(/[0O1lI]/);
  });

  it('is decided by the random source only', () => {
    expect(generatePassword(seeded(7))).toBe(generatePassword(seeded(7)));
    expect(generatePassword(seeded(7))).not.toBe(generatePassword(seeded(8)));
  });

  it('honours a requested length, with a floor of four', () => {
    expect(generatePassword(seeded(3), 24)).toHaveLength(24);
    expect(generatePassword(seeded(3), 1)).toHaveLength(4);
  });

  it('redraws values from the uneven tail instead of using them (no modulo bias)', () => {
    let calls = 0;
    const fill: RandomFill = (values) => {
      calls += 1;
      values[0] = calls === 1 ? 0xffffffff : 0;
      return values;
    };
    const password = generatePassword(fill, 4);
    expect([...password].sort()).toEqual(['!', '2', 'A', 'a']);
    // 4 characters + 3 shuffle steps + 1 redraw.
    expect(calls).toBe(8);
  });

  it('uses the browser CSPRNG by default', () => {
    expect(temporaryPasswordSchema.safeParse(generatePassword()).success).toBe(
      true,
    );
  });
});
