/** Human labels for audit-log enums, plus the compact metadata and id helpers (GEN-07). */
import type { Role, Schemas } from '@/shared/api/types';

type AuditLog = Schemas['AuditLogDto'];
export type AuditAction = AuditLog['action'];
export type AuditTargetType = AuditLog['targetType'];

export const AUDIT_ACTIONS = [
  'CREATE_MODERATOR',
  'CREATE_PROVIDER',
  'RESET_PASSWORD',
  'SUSPEND_ACCOUNT',
  'REACTIVATE_ACCOUNT',
  'DEACTIVATE_PROVIDER',
  'REACTIVATE_PROVIDER',
  'RESOLVE_REPORT',
  'HIDE_CONTENT',
  'DELETE_CONTENT',
  'ADD_HOTEL_IMAGES',
  'REMOVE_HOTEL_IMAGE',
  'SET_AIRLINE_LOGO',
] as const satisfies readonly AuditAction[];

export const AUDIT_ACTION_LABELS: Record<AuditAction, string> = {
  CREATE_MODERATOR: 'Moderator created',
  CREATE_PROVIDER: 'Provider created',
  RESET_PASSWORD: 'Password reset',
  SUSPEND_ACCOUNT: 'Account suspended',
  REACTIVATE_ACCOUNT: 'Account reactivated',
  DEACTIVATE_PROVIDER: 'Provider deactivated',
  REACTIVATE_PROVIDER: 'Provider reactivated',
  RESOLVE_REPORT: 'Report resolved',
  HIDE_CONTENT: 'Content hidden',
  DELETE_CONTENT: 'Content deleted',
  ADD_HOTEL_IMAGES: 'Hotel images added',
  REMOVE_HOTEL_IMAGE: 'Hotel image removed',
  SET_AIRLINE_LOGO: 'Airline logo set',
};

export const AUDIT_TARGET_TYPES = [
  'USER',
  'AIRLINE',
  'HOTEL',
  'REPORT',
  'POST',
  'COMMENT',
  'REVIEW',
  'ITINERARY',
] as const satisfies readonly AuditTargetType[];

export const AUDIT_TARGET_LABELS: Record<AuditTargetType, string> = {
  USER: 'User',
  AIRLINE: 'Airline',
  HOTEL: 'Hotel',
  REPORT: 'Report',
  POST: 'Post',
  COMMENT: 'Comment',
  REVIEW: 'Review',
  ITINERARY: 'Itinerary',
};

export const ACTOR_ROLE_LABELS: Record<Role, string> = {
  USER: 'User',
  ADMIN: 'Admin',
  AIRLINE_MODERATOR: 'Airline moderator',
  HOTEL_MODERATOR: 'Hotel moderator',
};

/** `…f5e6d7` for a long id (the full id stays in a tooltip); short ids are returned as they are. */
export function shortId(id: string): string {
  return id.length > 8 ? `…${id.slice(-6)}` : id;
}

export type MetadataEntry = { key: string; value: string };
export type CompactMetadata = { entries: MetadataEntry[]; more: number };

const MAX_ENTRIES = 4;
const MAX_VALUE_LENGTH = 60;

function clip(text: string): string {
  return text.length > MAX_VALUE_LENGTH
    ? `${text.slice(0, MAX_VALUE_LENGTH - 1)}…`
    : text;
}

function renderValue(value: unknown): string {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'string') return clip(value);
  if (typeof value === 'number' || typeof value === 'boolean')
    return String(value);
  return clip(JSON.stringify(value) ?? '—');
}

/** `previousStatus` -> `previous status`. */
export function humanizeKey(key: string): string {
  return key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .toLowerCase();
}

/**
 * A short key/value list for the audit table: at most four entries, values clipped, nested values
 * flattened to one clipped line. `more` counts the entries left out. Never a raw JSON dump.
 */
export function compactMetadata(metadata: unknown): CompactMetadata {
  if (
    typeof metadata !== 'object' ||
    metadata === null ||
    Array.isArray(metadata)
  )
    return { entries: [], more: 0 };
  const all = Object.entries(metadata);
  return {
    entries: all.slice(0, MAX_ENTRIES).map(([key, value]) => ({
      key: humanizeKey(key),
      value: renderValue(value),
    })),
    more: Math.max(all.length - MAX_ENTRIES, 0),
  };
}
