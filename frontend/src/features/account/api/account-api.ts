/**
 * Browser calls for the account pages. Every request goes through the shared client: same-origin,
 * cookies included, no token ever touched by JavaScript (ACC-19).
 */
import { api, unwrap } from '@/shared/api/client';
import type { Schemas, UserProfile } from '@/shared/api/types';
import type { ProfilePatch } from '../model/schemas';

export type LoginResult = Schemas['LoginResponseDto'];

export function login(email: string, password: string): Promise<LoginResult> {
  return unwrap(
    api.POST('/api/auth/login', { body: { email: email.trim(), password } }),
  );
}

export function register(body: Schemas['RegisterDto']): Promise<UserProfile> {
  return unwrap(api.POST('/api/auth/register', { body }));
}

export async function changePassword(
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  await unwrap(
    api.PATCH('/api/auth/change-password', {
      body: { currentPassword, newPassword },
    }),
  );
}

export function updateProfile(patch: ProfilePatch): Promise<UserProfile> {
  return unwrap(api.PATCH('/api/users/me', { body: patch }));
}

export async function deactivateAccount(password: string): Promise<void> {
  await unwrap(api.DELETE('/api/users/me', { body: { password } }));
}
