/** Create-moderator form (ACC-13): limits mirror the API's CreateModeratorDto. Pure. */
import { z } from 'zod';
import { isApiError } from '@/shared/api/errors';
import type { Schemas } from '@/shared/api/types';
import type { ProviderKind } from './providers-filters';
import { temporaryPasswordSchema } from './password';

export type ModeratorRole = Schemas['CreateModeratorDto']['role'];
export type CreateModeratorBody = Schemas['CreateModeratorDto'];

export const MODERATOR_ROLES = [
  'AIRLINE_MODERATOR',
  'HOTEL_MODERATOR',
] as const satisfies readonly ModeratorRole[];

export const MODERATOR_ROLE_LABELS: Record<ModeratorRole, string> = {
  AIRLINE_MODERATOR: 'Airline moderator',
  HOTEL_MODERATOR: 'Hotel moderator',
};

export const NAME_MAX = 100;
export const EMAIL_MAX = 254;

export const createModeratorSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Enter a name.')
    .max(NAME_MAX, `Use at most ${NAME_MAX} characters.`),
  email: z
    .string()
    .trim()
    .min(1, 'Enter an email address.')
    .max(EMAIL_MAX, `Use at most ${EMAIL_MAX} characters.`)
    .pipe(z.email('Enter a valid email address.')),
  role: z.enum(MODERATOR_ROLES),
  providerId: z.string().min(1, 'Choose the airline or hotel to manage.'),
  temporaryPassword: temporaryPasswordSchema,
});

export type CreateModeratorValues = z.infer<typeof createModeratorSchema>;

export const CREATE_MODERATOR_FIELDS = [
  'name',
  'email',
  'role',
  'providerId',
  'temporaryPassword',
] as const;

/** Which provider list the picker searches for a role. */
export function providerKindForRole(role: ModeratorRole): ProviderKind {
  return role === 'AIRLINE_MODERATOR' ? 'airline' : 'hotel';
}

/**
 * Errors that name no field in the response but belong to one input: a taken email goes under the
 * email field, a missing or deactivated provider under the provider picker (GEN-02).
 */
export function moderatorErrorField(
  error: unknown,
): 'email' | 'providerId' | null {
  if (!isApiError(error) || error.hasFieldErrors()) return null;
  if (error.code === 'EMAIL_ALREADY_REGISTERED') return 'email';
  if (error.code === 'NOT_FOUND' || error.code === 'PROVIDER_INACTIVE')
    return 'providerId';
  return null;
}
