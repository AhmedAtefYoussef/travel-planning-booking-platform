import { toApiError } from '@/shared/api/errors';

/** Shown only when the API could not be reached at all (connection refused, reset, DNS). */
export const UNREACHABLE =
  'The service is not reachable right now. Please try again in a moment.';

/**
 * ACC-11: a malformed id (400), an itinerary the caller may not see (403) and an unknown one (404)
 * all look the same to the visitor, so another user's private itinerary is never revealed, not
 * even by a different error message.
 */
export const NOT_FOUND_STATUSES: ReadonlySet<number> = new Set([400, 403, 404]);

export type LoadResult<T> =
  { ok: true; data: T } | { ok: false; reason: string };

export type ItemResult<T> =
  { ok: true; data: T } | { ok: false; notFound: boolean; reason: string };

/**
 * A list or reference request's outcome. On failure the API's own message is shown when it sent
 * one, otherwise a generic "Something went wrong" (via toApiError): the API answered, so it is
 * not "unreachable".
 */
export function toLoadResult<T>(
  response: Response,
  data: T | undefined,
  error: unknown,
): LoadResult<T> {
  if (response.ok && data !== undefined) return { ok: true, data };
  return { ok: false, reason: toApiError(response, error).message };
}

/** One owned item's outcome (an itinerary): not-found statuses become `notFound`, see above. */
export function toItemResult<T>(
  response: Response,
  data: T | undefined,
  error: unknown,
): ItemResult<T> {
  if (response.ok && data !== undefined) return { ok: true, data };
  if (NOT_FOUND_STATUSES.has(response.status))
    return { ok: false, notFound: true, reason: 'Not found.' };
  return {
    ok: false,
    notFound: false,
    reason: toApiError(response, error).message,
  };
}

/** The outcome when the request threw before any response (network failure). */
export function unreachable(): { ok: false; notFound: false; reason: string } {
  return { ok: false, notFound: false, reason: UNREACHABLE };
}
