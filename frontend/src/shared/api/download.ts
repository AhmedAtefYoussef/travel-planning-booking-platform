import { networkError, toApiError } from './errors';

type FetchResult = { data?: unknown; error?: unknown; response: Response };

/** `attachment; filename="e-ticket-ABC123.pdf"` (or the RFC 5987 `filename*=`) -> the file name. */
export function fileNameFrom(header: string | null): string | null {
  if (!header) return null;
  const star = /filename\*\s*=\s*(?:UTF-8'')?([^;]+)/i.exec(header)?.[1];
  if (star) {
    try {
      return decodeURIComponent(star.trim().replace(/^"|"$/g, ''));
    } catch {
      /* fall through to the plain form */
    }
  }
  const plain = /filename\s*=\s*"?([^";]+)"?/i.exec(header)?.[1];
  return plain ? plain.trim() : null;
}

/** Hands a blob to the browser as a download, through a temporary object URL. */
export function saveBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.rel = 'noopener';
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/**
 * FLT-23, FLT-29: downloads a file through the shared API client instead of a plain `<a download>`.
 * The client refreshes an expired access token once (single-flight) and replays the request, so the
 * user never lands on raw 401 JSON. Pass an `api.GET(..., { parseAs: 'blob' })` call. A failed
 * request throws the same `ApiError` as every other call; a successful one saves the file.
 */
export async function downloadFile(
  call: Promise<FetchResult>,
  fallbackName: string,
): Promise<void> {
  let result: FetchResult;
  try {
    result = await call;
  } catch {
    throw networkError();
  }
  if (!result.response.ok) throw toApiError(result.response, result.error);
  const blob =
    result.data instanceof Blob
      ? result.data
      : new Blob([result.data as BlobPart]);
  saveBlob(
    blob,
    fileNameFrom(result.response.headers.get('content-disposition')) ??
      fallbackName,
  );
}
