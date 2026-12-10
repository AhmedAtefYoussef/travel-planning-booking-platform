import { api, unwrap } from '@/shared/api/client';
import type { Schemas } from '@/shared/api/types';
import { reasonBody } from '../model/account-actions';
import {
  noteBody,
  type ContentKind,
  type ContentModerationResult,
  type ResolveAction,
} from '../model/reports';
import type { CreateModeratorBody } from '../model/moderators';
import type {
  CreateAirlineBody,
  CreateHotelBody,
} from '../model/provider-create';
import type { ProviderKind } from '../model/providers-filters';
import type { AdminProvider } from '../model/types';

export type AccountStatusChange = Schemas['AccountStatusDto'];
export type ProviderStatusChange = Schemas['ProviderStatusDto'];

/** PATCH /api/admin/accounts/{id}/suspend (ACC-16): the optional reason goes to the audit log. */
export function suspendAccount(
  id: string,
  reason = '',
): Promise<AccountStatusChange> {
  return unwrap(
    api.PATCH('/api/admin/accounts/{id}/suspend', {
      params: { path: { id } },
      body: reasonBody(reason),
    }),
  );
}

/** PATCH /api/admin/accounts/{id}/reactivate (ACC-16). */
export function reactivateAccount(
  id: string,
  reason = '',
): Promise<AccountStatusChange> {
  return unwrap(
    api.PATCH('/api/admin/accounts/{id}/reactivate', {
      params: { path: { id } },
      body: reasonBody(reason),
    }),
  );
}

/** POST /api/admin/users/{id}/reset-password (ACC-07a): 204; the user must change it at next login. */
export async function resetPassword(
  id: string,
  temporaryPassword: string,
): Promise<void> {
  await unwrap(
    api.POST('/api/admin/users/{id}/reset-password', {
      params: { path: { id } },
      body: { temporaryPassword },
    }),
  );
}

/** POST /api/admin/moderators (ACC-13): 201, 404 provider, 409 email already registered. */
export function createModerator(body: CreateModeratorBody) {
  return unwrap(api.POST('/api/admin/moderators', { body }));
}

export type ProviderSearch = {
  type: ProviderKind;
  q?: string;
  status?: 'ACTIVE' | 'INACTIVE';
};

/** GET /api/admin/providers (ACC-15): the first page of matches, for the moderator form's picker. */
export async function searchProviders(
  search: ProviderSearch,
  signal?: AbortSignal,
): Promise<AdminProvider[]> {
  const q = search.q?.trim();
  const data = await unwrap(
    api.GET('/api/admin/providers', {
      params: {
        query: { type: search.type, status: search.status, q: q || undefined },
      },
      signal,
    }),
  );
  return data.items ?? [];
}

/** PATCH /api/admin/providers/{airline|hotel}/{id}/deactivate or /reactivate (ACC-15, GEN-03). */
export function setProviderActive(
  kind: ProviderKind,
  id: string,
  active: boolean,
  reason = '',
): Promise<ProviderStatusChange> {
  const params = {
    params: { path: { type: kind, id } },
    body: reasonBody(reason),
  };
  return unwrap(
    active
      ? api.PATCH('/api/admin/providers/{type}/{id}/reactivate', params)
      : api.PATCH('/api/admin/providers/{type}/{id}/deactivate', params),
  );
}

/** POST /api/airlines (FLT-01): 201, 400 field errors, 409 code already used. The logo is uploaded later (GEN-08). */
export function createAirline(body: CreateAirlineBody) {
  return unwrap(api.POST('/api/airlines', { body }));
}

/** POST /api/hotels (HTL-01): 201, 400 field errors (including an unknown city). Photos are uploaded later (GEN-08). */
export function createHotel(body: CreateHotelBody) {
  return unwrap(api.POST('/api/hotels', { body }));
}

export type ResolvedReport = Schemas['ResolvedReportDto'];

/** PATCH /api/admin/reports/{id} (GEN-10): dismiss, hide or delete; 409 when already resolved. */
export function resolveReport(
  id: string,
  action: ResolveAction,
  note = '',
): Promise<ResolvedReport> {
  return unwrap(
    api.PATCH('/api/admin/reports/{id}', {
      params: { path: { id } },
      body: { action, ...noteBody(note) },
    }),
  );
}

/** PATCH /api/admin/content/{type}/{id}/hide (GEN-10): no report needed; 409 if already hidden. */
export function hideContent(
  type: ContentKind,
  id: string,
): Promise<ContentModerationResult> {
  return unwrap(
    api.PATCH('/api/admin/content/{type}/{id}/hide', {
      params: { path: { type, id } },
    }),
  );
}

/** DELETE /api/admin/content/{type}/{id} (GEN-10): removes the content for everyone. */
export function deleteContent(
  type: ContentKind,
  id: string,
): Promise<ContentModerationResult> {
  return unwrap(
    api.DELETE('/api/admin/content/{type}/{id}', {
      params: { path: { type, id } },
    }),
  );
}
