/** Admin moderation (GEN-09, GEN-10, FE-15): report filters, labels, actions and notes. Pure. */
import { z } from 'zod';
import { isApiError } from '@/shared/api/errors';
import type { Schemas } from '@/shared/api/types';
import { ROUTES } from '@/shared/config/routes';
import {
  firstParam,
  pageSchema,
  withParams,
  type RawQuery,
} from './search-params';

export type AdminReport = Schemas['AdminReportDto'];
export type ReportStatus = AdminReport['status'];
export type ReportTargetType = AdminReport['targetType'];
export type ResolveAction = Schemas['ResolveReportDto']['action'];
export type ContentModerationResult = Schemas['ContentModerationResultDto'];

export const REPORT_STATUSES = [
  'OPEN',
  'DISMISSED',
  'HIDDEN',
  'DELETED',
] as const satisfies readonly ReportStatus[];

export const REPORT_STATUS_LABELS: Record<ReportStatus, string> = {
  OPEN: 'Open',
  DISMISSED: 'Dismissed',
  HIDDEN: 'Content hidden',
  DELETED: 'Content deleted',
};

export const TARGET_TYPES = [
  'POST',
  'COMMENT',
  'REVIEW',
  'ITINERARY',
] as const satisfies readonly ReportTargetType[];

export const TARGET_TYPE_LABELS: Record<ReportTargetType, string> = {
  POST: 'Post',
  COMMENT: 'Comment',
  REVIEW: 'Review',
  ITINERARY: 'Itinerary',
};

/** The lowercase spelling the direct content endpoints use in their path. */
export type ContentKind = 'post' | 'comment' | 'review' | 'itinerary';

export function contentKind(type: ReportTargetType): ContentKind {
  return type.toLowerCase() as ContentKind;
}

export type ReportFilters = {
  /** The API lists OPEN reports when no status is sent. */
  status: ReportStatus;
  targetType?: ReportTargetType;
};

export type ParsedReportsQuery = { filters: ReportFilters; page: number };

const schema = z.object({
  status: z.enum(REPORT_STATUSES).catch('OPEN'),
  targetType: z.enum(TARGET_TYPES).optional().catch(undefined),
  page: pageSchema,
});

export function parseReportsQuery(query: RawQuery): ParsedReportsQuery {
  const { page, ...filters } = schema.parse({
    status: firstParam(query, 'status')?.toUpperCase() ?? 'OPEN',
    targetType: firstParam(query, 'targetType')?.toUpperCase(),
    page: firstParam(query, 'page'),
  });
  return { filters, page };
}

/** Link to a page of the reports list; OPEN is the default and is left out of the URL. */
export function reportsHref(filters: ReportFilters, page = 1): string {
  return withParams(ROUTES.adminReports, {
    status: filters.status === 'OPEN' ? undefined : filters.status,
    targetType: filters.targetType,
    page,
  });
}

export const NOTE_MAX = 500;

/** The optional note as the API wants it: trimmed, and left out when empty (1-500 characters). */
export function noteBody(note: string): { note?: string } {
  const trimmed = note.trim();
  return trimmed ? { note: trimmed } : {};
}

/** What each resolution does, for the button, the dialog and the toast (GEN-03). */
export const RESOLVE_ACTIONS: Record<
  ResolveAction,
  {
    label: string;
    title: string;
    description: string;
    done: string;
    destructive: boolean;
  }
> = {
  DISMISS: {
    label: 'Dismiss',
    title: 'Dismiss this report?',
    description:
      'The content stays as it is. Only this report is closed; other reports of the same item stay open.',
    done: 'Report dismissed.',
    destructive: false,
  },
  HIDE: {
    label: 'Hide content',
    title: 'Hide the reported content?',
    description:
      'Only its author and admins will see it. Every open report of this item is closed as hidden.',
    done: 'Content hidden.',
    destructive: true,
  },
  DELETE: {
    label: 'Delete content',
    title: 'Delete the reported content?',
    description:
      'The content and what belongs only to it are removed for everyone. This cannot be undone. Every open report of this item is closed as deleted.',
    done: 'Content deleted.',
    destructive: true,
  },
};

/** "Content hidden. 2 other reports of it were closed too." */
export function resolvedMessage(action: ResolveAction, others: number): string {
  const base = RESOLVE_ACTIONS[action].done;
  if (others <= 0) return base;
  return `${base} ${others} other report${others === 1 ? ' of it was' : 's of it were'} closed too.`;
}

/** Moderation failures in words an admin can act on (GEN-16). */
export function describeModerationError(error: unknown): string {
  if (!isApiError(error)) return 'Something went wrong. Please try again.';
  switch (error.code) {
    case 'REPORT_ALREADY_RESOLVED':
      return 'Another admin already resolved this report. Refresh the list to see the outcome.';
    case 'CONTENT_ALREADY_HIDDEN':
      return 'This content is already hidden.';
    case 'NOT_FOUND':
      return 'This content or report no longer exists. Refresh the list.';
    case 'FORBIDDEN':
      return 'You are not allowed to do this.';
    case 'NETWORK_ERROR':
      return error.message;
    default:
      return error.fieldErrors.note ?? error.message;
  }
}

/** A Mongo ObjectId: 24 hexadecimal characters (the API answers 400 INVALID_ID otherwise). */
export function isObjectId(value: string): boolean {
  return /^[a-f\d]{24}$/i.test(value.trim());
}
