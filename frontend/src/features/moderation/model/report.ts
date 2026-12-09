import { isApiError } from '@/shared/api/errors';

/** What can be reported (GEN-09); the API's ModeratableContentType. */
export type ReportTarget = 'POST' | 'COMMENT' | 'REVIEW' | 'ITINERARY';

/** Same limit as the API (1-500 characters after trimming), which stays the authority (GEN-13). */
export const REPORT_REASON_MAX = 500;

/** The report reason (GEN-09), checked before sending; null when it is fine. */
export function reportReasonError(reason: string): string | null {
  const length = reason.trim().length;
  if (length === 0) return 'Tell us what is wrong with it.';
  if (length > REPORT_REASON_MAX) {
    return `Keep the reason to ${REPORT_REASON_MAX} characters or fewer.`;
  }
  return null;
}

/** True when the caller already reported this item (GEN-09: at most once per item). */
export function isAlreadyReported(error: unknown): boolean {
  return isApiError(error) && error.code === 'REPORT_ALREADY_FILED';
}
