/**
 * Form rules for the account pages (FE-03). They mirror the API's DTOs so mistakes show before a
 * request is sent, but the API stays the authority and its field errors are always shown (GEN-13).
 */
import { z } from 'zod';

export const NAME_MAX = 100;
export const EMAIL_MAX = 254;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX_BYTES = 72;

export const PASSWORD_HINT = `At least ${PASSWORD_MIN} characters with a letter and a digit.`;
export const PHONE_HINT =
  'International format with the country code, for example +201001234567.';

/** E.164 after removing spaces, dashes and brackets, like the API (ACC-09). */
const PHONE_PATTERN = /^\+[1-9]\d{6,14}$/;

export function compactPhone(value: string): string {
  return value.replace(/[\s().-]/g, '');
}

const email = z
  .string()
  .trim()
  .min(1, 'Enter your email address.')
  .max(EMAIL_MAX, `Use at most ${EMAIL_MAX} characters.`)
  .pipe(z.email('Enter a valid email address.'));

const name = z
  .string()
  .trim()
  .min(1, 'Enter your name.')
  .max(NAME_MAX, `Use at most ${NAME_MAX} characters.`);

/** ACC-01 / ACC-08 password rules: 8+ characters, a letter, a digit, at most 72 bytes. */
export const newPasswordSchema = z
  .string()
  .min(PASSWORD_MIN, `Use at least ${PASSWORD_MIN} characters.`)
  .refine((v) => /[A-Za-z]/.test(v), 'Include at least one letter.')
  .refine((v) => /\d/.test(v), 'Include at least one digit.')
  .refine(
    (v) => new TextEncoder().encode(v).length <= PASSWORD_MAX_BYTES,
    `Use at most ${PASSWORD_MAX_BYTES} bytes.`,
  );

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Enter your password.'),
});
export type LoginValues = z.infer<typeof loginSchema>;
export const LOGIN_FIELDS = ['email', 'password'] as const;

export const registerSchema = z.object({
  name,
  email,
  password: newPasswordSchema,
  acceptTerms: z
    .boolean()
    .refine((v) => v, 'Accept the terms and privacy policy to continue.'),
});
export type RegisterValues = z.infer<typeof registerSchema>;
export const REGISTER_FIELDS = [
  'name',
  'email',
  'password',
  'acceptTerms',
] as const;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password.'),
    newPassword: newPasswordSchema,
    confirmPassword: z.string().min(1, 'Repeat the new password.'),
  })
  .refine((v) => v.confirmPassword === v.newPassword, {
    path: ['confirmPassword'],
    message: 'The two new passwords do not match.',
  })
  .refine((v) => v.newPassword !== v.currentPassword, {
    path: ['newPassword'],
    message: 'Choose a password different from your current one.',
  });
export type ChangePasswordValues = z.infer<typeof changePasswordSchema>;
export const CHANGE_PASSWORD_FIELDS = [
  'currentPassword',
  'newPassword',
  'confirmPassword',
] as const;

/** ACC-07: ask for a reset link. */
export const forgotPasswordSchema = z.object({ email });
export type ForgotPasswordValues = z.infer<typeof forgotPasswordSchema>;
export const FORGOT_PASSWORD_FIELDS = ['email'] as const;

/** ACC-07: choose a new password from the emailed link. */
export const resetPasswordSchema = z
  .object({
    newPassword: newPasswordSchema,
    confirmPassword: z.string().min(1, 'Repeat the new password.'),
  })
  .refine((v) => v.confirmPassword === v.newPassword, {
    path: ['confirmPassword'],
    message: 'The two new passwords do not match.',
  });
export type ResetPasswordValues = z.infer<typeof resetPasswordSchema>;
export const RESET_PASSWORD_FIELDS = [
  'newPassword',
  'confirmPassword',
] as const;

/** The API's reset tokens are 43 base64url characters; anything else cannot be a link we sent. */
export function isResetToken(value: string | null): value is string {
  return value !== null && /^[A-Za-z0-9_-]{43}$/.test(value);
}

/**
 * ACC-09. The API cannot remove a phone number once saved (null is rejected), so an empty phone is
 * allowed only when there was none before.
 */
export function profileSchema(hadPhone: boolean) {
  return z.object({
    name,
    phone: z
      .string()
      .trim()
      .refine(
        (v) => (v === '' ? !hadPhone : PHONE_PATTERN.test(compactPhone(v))),
        hadPhone
          ? 'Enter an international number such as +201001234567.'
          : 'Enter an international number such as +201001234567, or leave it empty.',
      ),
    preferredCurrency: z.string(),
  });
}
export type ProfileValues = z.infer<ReturnType<typeof profileSchema>>;
export const PROFILE_FIELDS = ['name', 'phone', 'preferredCurrency'] as const;

export interface ProfileSnapshot {
  name: string;
  phone?: string;
  preferredCurrency?: string;
}

export type ProfilePatch = Partial<
  Record<'name' | 'phone' | 'preferredCurrency', string>
>;

/** Only the fields that changed, so a PATCH never rewrites what the user did not touch. */
export function profilePatch(
  before: ProfileSnapshot,
  values: ProfileValues,
): ProfilePatch {
  const patch: ProfilePatch = {};
  const name = values.name.trim();
  if (name !== before.name) patch.name = name;
  const phone = compactPhone(values.phone.trim());
  if (phone !== '' && phone !== (before.phone ?? '')) patch.phone = phone;
  if (
    values.preferredCurrency !== '' &&
    values.preferredCurrency !== (before.preferredCurrency ?? '')
  ) {
    patch.preferredCurrency = values.preferredCurrency;
  }
  return patch;
}

export const deactivateSchema = z.object({
  password: z.string().min(1, 'Enter your password to confirm.'),
});
export type DeactivateValues = z.infer<typeof deactivateSchema>;
