import { describe, expect, it } from 'vitest';
import { ApiError } from '@/shared/api/errors';
import {
  createModeratorSchema,
  moderatorErrorField,
  providerKindForRole,
} from './moderators';

const valid = {
  name: 'Nile Hotel Manager',
  email: 'manager@nilehotel.example',
  role: 'HOTEL_MODERATOR',
  providerId: '6730c5f1e4b0a1b2c3d4e5aa',
  temporaryPassword: 'Temp2026x',
};

function messages(input: unknown): string[] {
  const result = createModeratorSchema.safeParse(input);
  return result.success ? [] : result.error.issues.map((i) => i.message);
}

describe('createModeratorSchema', () => {
  it('accepts a valid moderator and trims name and email', () => {
    const result = createModeratorSchema.safeParse({
      ...valid,
      name: '  Nile  ',
      email: ' manager@nilehotel.example ',
    });
    expect(result.data).toMatchObject({
      name: 'Nile',
      email: 'manager@nilehotel.example',
    });
  });

  it('mirrors the API limits', () => {
    expect(messages({ ...valid, name: ' ' })).toContain('Enter a name.');
    expect(messages({ ...valid, name: 'x'.repeat(101) })).toContain(
      'Use at most 100 characters.',
    );
    expect(messages({ ...valid, email: 'nope' })).toContain(
      'Enter a valid email address.',
    );
    expect(
      messages({ ...valid, email: `${'a'.repeat(250)}@b.example` }),
    ).toContain('Use at most 254 characters.');
    expect(messages({ ...valid, role: 'ADMIN' })).not.toHaveLength(0);
    expect(messages({ ...valid, providerId: '' })).toContain(
      'Choose the airline or hotel to manage.',
    );
    expect(messages({ ...valid, temporaryPassword: 'short1' })).toContain(
      'Use at least 8 characters.',
    );
  });
});

describe('providerKindForRole', () => {
  it('maps a moderator role to its provider list', () => {
    expect(providerKindForRole('AIRLINE_MODERATOR')).toBe('airline');
    expect(providerKindForRole('HOTEL_MODERATOR')).toBe('hotel');
  });
});

describe('moderatorErrorField', () => {
  const error = (
    code: ApiError['code'],
    fieldErrors?: Record<string, string>,
  ) => new ApiError({ status: 409, code, message: 'x', fieldErrors });

  it('places code-only errors under the matching input', () => {
    expect(moderatorErrorField(error('EMAIL_ALREADY_REGISTERED'))).toBe(
      'email',
    );
    expect(moderatorErrorField(error('NOT_FOUND'))).toBe('providerId');
    expect(moderatorErrorField(error('PROVIDER_INACTIVE'))).toBe('providerId');
  });

  it('leaves field errors to applyApiErrors and unrelated errors alone', () => {
    expect(
      moderatorErrorField(
        error('EMAIL_ALREADY_REGISTERED', { email: 'Taken.' }),
      ),
    ).toBeNull();
    expect(moderatorErrorField(error('FORBIDDEN'))).toBeNull();
    expect(moderatorErrorField(new Error('boom'))).toBeNull();
  });
});
