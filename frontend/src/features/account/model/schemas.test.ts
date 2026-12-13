import { describe, expect, it } from 'vitest';
import {
  changePasswordSchema,
  compactPhone,
  forgotPasswordSchema,
  isResetToken,
  loginSchema,
  profilePatch,
  profileSchema,
  registerSchema,
  resetPasswordSchema,
} from './schemas';

function messages(result: {
  success: boolean;
  error?: { issues: { path: PropertyKey[]; message: string }[] };
}) {
  return Object.fromEntries(
    (result.error?.issues ?? []).map((i) => [i.path.join('.'), i.message]),
  );
}

describe('registerSchema (ACC-01)', () => {
  const valid = {
    name: 'Mona Hassan',
    email: 'mona@example.com',
    password: 'Travel2026',
    acceptTerms: true,
  };

  it('accepts a valid registration', () => {
    expect(registerSchema.safeParse(valid).success).toBe(true);
  });

  it('flags every broken rule at once', () => {
    const result = registerSchema.safeParse({
      name: '  ',
      email: 'not-an-email',
      password: 'onlyletters',
      acceptTerms: false,
    });
    expect(messages(result)).toEqual({
      name: 'Enter your name.',
      email: 'Enter a valid email address.',
      password: 'Include at least one digit.',
      acceptTerms: 'Accept the terms and privacy policy to continue.',
    });
  });

  it('applies the password rules: length, letter, digit, 72 bytes', () => {
    const pw = (password: string) =>
      messages(registerSchema.safeParse({ ...valid, password })).password;
    expect(pw('Ab1')).toBe('Use at least 8 characters.');
    expect(pw('12345678')).toBe('Include at least one letter.');
    expect(pw('a'.repeat(72) + '1')).toBe('Use at most 72 bytes.');
    expect(pw('é'.repeat(36) + 'a1')).toBe('Use at most 72 bytes.');
    expect(pw('Journey2027')).toBeUndefined();
  });
});

describe('loginSchema (ACC-04)', () => {
  it('needs an email and a password, without password rules', () => {
    expect(
      loginSchema.safeParse({ email: 'a@b.co', password: 'x' }).success,
    ).toBe(true);
    expect(
      messages(loginSchema.safeParse({ email: '', password: '' })),
    ).toEqual({
      email: 'Enter your email address.',
      password: 'Enter your password.',
    });
  });
});

describe('changePasswordSchema (ACC-08)', () => {
  it('requires the repeat to match and a new password', () => {
    const result = changePasswordSchema.safeParse({
      currentPassword: 'Travel2026',
      newPassword: 'Travel2026',
      confirmPassword: 'Other2027',
    });
    expect(messages(result)).toEqual({
      confirmPassword: 'The two new passwords do not match.',
      newPassword: 'Choose a password different from your current one.',
    });
  });

  it('accepts a valid change', () => {
    expect(
      changePasswordSchema.safeParse({
        currentPassword: 'Travel2026',
        newPassword: 'Journey2027',
        confirmPassword: 'Journey2027',
      }).success,
    ).toBe(true);
  });
});

describe('profileSchema and profilePatch (ACC-09)', () => {
  it('accepts formatted international numbers and compacts them', () => {
    const schema = profileSchema(false);
    expect(
      schema.safeParse({
        name: 'Mona',
        phone: '+20 (100) 123-4567',
        preferredCurrency: '',
      }).success,
    ).toBe(true);
    expect(compactPhone('+20 (100) 123-4567')).toBe('+201001234567');
  });

  it('rejects a local number', () => {
    expect(
      messages(
        profileSchema(false).safeParse({
          name: 'Mona',
          phone: '01001234567',
          preferredCurrency: '',
        }),
      ).phone,
    ).toMatch(/international number/);
  });

  it('allows an empty phone only when none was saved (the API cannot remove one)', () => {
    expect(
      profileSchema(false).safeParse({
        name: 'M',
        phone: '',
        preferredCurrency: '',
      }).success,
    ).toBe(true);
    expect(
      profileSchema(true).safeParse({
        name: 'M',
        phone: '',
        preferredCurrency: '',
      }).success,
    ).toBe(false);
  });

  it('sends only the fields that changed', () => {
    const before = {
      name: 'Mona',
      phone: '+201001234567',
      preferredCurrency: 'EGP',
    };
    expect(
      profilePatch(before, {
        name: 'Mona',
        phone: '+20 100 123 4567',
        preferredCurrency: 'EGP',
      }),
    ).toEqual({});
    expect(
      profilePatch(before, {
        name: ' Mona H ',
        phone: '+201001234567',
        preferredCurrency: 'USD',
      }),
    ).toEqual({
      name: 'Mona H',
      preferredCurrency: 'USD',
    });
    expect(
      profilePatch(
        { name: 'Mona' },
        { name: 'Mona', phone: '', preferredCurrency: '' },
      ),
    ).toEqual({});
    expect(
      profilePatch(
        { name: 'Mona' },
        { name: 'Mona', phone: '+44 20 7946 0958', preferredCurrency: '' },
      ),
    ).toEqual({
      phone: '+442079460958',
    });
  });
});

describe('forgot and reset password schemas (ACC-07)', () => {
  it('ACC-07 needs a valid email', () => {
    expect(messages(forgotPasswordSchema.safeParse({ email: ' ' }))).toEqual({
      email: 'Enter your email address.',
    });
    expect(
      forgotPasswordSchema.safeParse({ email: ' mona@example.com ' }).data,
    ).toEqual({ email: 'mona@example.com' });
  });

  it('ACC-07 applies the password rules and the repeat', () => {
    expect(
      messages(
        resetPasswordSchema.safeParse({
          newPassword: 'Journey2027',
          confirmPassword: 'Journey2028',
        }),
      ),
    ).toEqual({ confirmPassword: 'The two new passwords do not match.' });
    expect(
      messages(
        resetPasswordSchema.safeParse({
          newPassword: 'short1',
          confirmPassword: 'short1',
        }),
      ),
    ).toEqual({ newPassword: 'Use at least 8 characters.' });
    expect(
      resetPasswordSchema.safeParse({
        newPassword: 'Journey2027',
        confirmPassword: 'Journey2027',
      }).success,
    ).toBe(true);
  });

  it('ACC-07 recognises only the 43-character tokens the API sends', () => {
    expect(isResetToken('A'.repeat(41) + '_-')).toBe(true);
    expect(isResetToken(null)).toBe(false);
    expect(isResetToken('A'.repeat(42))).toBe(false);
    expect(isResetToken('A'.repeat(42) + '=')).toBe(false);
  });
});
