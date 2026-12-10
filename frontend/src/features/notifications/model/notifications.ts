/** In-app notifications (GEN-01, FE-04): list filters, labels and the bell's refresh rules. Pure. */
import { safeNextPath } from '@/features/auth';
import type { Schemas } from '@/shared/api/types';
import { ROUTES } from '@/shared/config/routes';

export type Notification = Schemas['NotificationDto'];
export type NotificationType = Notification['type'];

export const FILTERS = ['all', 'unread'] as const;
export type Filter = (typeof FILTERS)[number];

export const FILTER_LABELS: Record<Filter, string> = {
  all: 'All',
  unread: 'Unread',
};

export interface ListParams {
  filter: Filter;
  page: number;
}

type RawQuery = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** `?filter=unread&page=2`; anything unexpected falls back to the first page of everything. */
export function parseListParams(query: RawQuery): ListParams {
  const filter: Filter = first(query.filter) === 'unread' ? 'unread' : 'all';
  const raw = Number(first(query.page));
  const page = Number.isInteger(raw) && raw >= 1 && raw <= 100_000 ? raw : 1;
  return { filter, page };
}

export function listHref({ filter, page }: ListParams): string {
  const query = new URLSearchParams();
  if (filter !== 'all') query.set('filter', filter);
  if (page > 1) query.set('page', String(page));
  const qs = query.toString();
  return qs ? `${ROUTES.notifications}?${qs}` : ROUTES.notifications;
}

/** The API's `unread` filter: true for the Unread tab, omitted for All (GEN-05: no page size). */
export function apiQuery({ filter, page }: ListParams): {
  page: number;
  unread?: boolean;
} {
  return filter === 'unread' ? { page, unread: true } : { page };
}

/** Short label shown above the title, grouped the way users think about them. */
export const TYPE_LABELS: Record<NotificationType, string> = {
  BOOKING_CONFIRMED: 'Booking',
  BOOKING_CANCELLED: 'Booking',
  REFUND_ISSUED: 'Refund',
  REFUND_UPDATED: 'Refund',
  FLIGHT_SCHEDULE_CHANGED: 'Schedule change',
  ACCOUNT_SUSPENDED: 'Account',
  ACCOUNT_REACTIVATED: 'Account',
  PROVIDER_DEACTIVATED: 'Provider',
  PROVIDER_REACTIVATED: 'Provider',
  REVIEW_REPLIED: 'Review reply',
};

/** The related page, only when it is a same-site path (the API promises one, the UI checks anyway). */
export function notificationLink(n: Pick<Notification, 'link'>): string | null {
  return n.link ? safeNextPath(n.link, '') || null : null;
}

/** "3" or "99+" for the badge; null hides it. */
export function badgeText(count: number): string | null {
  if (!Number.isFinite(count) || count <= 0) return null;
  return count > 99 ? '99+' : String(Math.floor(count));
}

/** How often the bell asks for the unread count while the tab is visible. */
export const POLL_INTERVAL_MS = 30_000;

/**
 * The bell stops polling after this long without a click, key press or the tab coming back. Every
 * poll refreshes the server session, so polling an unattended tab would defeat the 30-minute idle
 * expiry (ACC-06); 25 minutes leaves the session its own margin.
 */
export const POLL_IDLE_LIMIT_MS = 25 * 60_000;

/** Window event the notifications page fires after marking items read, so the bell updates at once. */
export const NOTIFICATIONS_CHANGED = 'notifications:changed';

const RELATIVE = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365 * 24 * 3600],
  ['month', 30 * 24 * 3600],
  ['week', 7 * 24 * 3600],
  ['day', 24 * 3600],
  ['hour', 3600],
  ['minute', 60],
];

/** "5 minutes ago", "yesterday"; under a minute is "just now". */
export function timeAgo(iso: string, now: Date = new Date()): string {
  const seconds = Math.round((new Date(iso).getTime() - now.getTime()) / 1000);
  if (!Number.isFinite(seconds)) return '';
  for (const [unit, size] of UNITS) {
    if (Math.abs(seconds) >= size) {
      return RELATIVE.format(Math.trunc(seconds / size), unit);
    }
  }
  return 'just now';
}
