import type { Page, Schemas } from '@/shared/api/types';

export type AdminBooking = Schemas['AdminBookingDto'];
export type AuditLog = Schemas['AuditLogDto'];
export type AdminAccount = Schemas['AccountSummaryDto'];
export type AdminProvider = Schemas['ProviderListItemDto'];
export type AdminAnalytics = Schemas['AdminAnalyticsDto'];
export type ProviderAnalytics = Schemas['ProviderAnalyticsDto'];

export type ListFailure = {
  ok: false;
  status: number;
  message: string;
  /** API `fieldErrors` by filter name (GEN-02), shown next to the matching input. */
  fieldErrors: Record<string, string>;
};
export type ListResult<T> = { ok: true; page: Page<T> } | ListFailure;

export type AnalyticsResult = { ok: true; data: AdminAnalytics } | ListFailure;
