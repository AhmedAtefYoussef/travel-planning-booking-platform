import { networkError, toApiError } from './errors';

type FileResult = { data?: unknown; error?: unknown; response: Response };

/** The file name of a Content-Disposition header (`filename="x.pdf"`), or null. */
export function filenameFromDisposition(header: string | null): string | null {
  const match = /filename="?([^";]+)"?/i.exec(header ?? '');
  const name = match?.[1]?.trim().replace(/[\\/]/g, '_');
  return name || null;
}

/** Hands a blob to the browser as a download (an object URL on a temporary link). */
export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/**
 * Downloads the file an API call returns (call it with `parseAs: 'blob'` on the shared `api` client, so
 * a 401 refreshes the session and retries). Throws an ApiError for a failure, like `unwrap`.
 */
export async function downloadFile(
  call: Promise<FileResult>,
  fallbackName: string,
): Promise<void> {
  let result: FileResult;
  try {
    result = await call;
  } catch {
    throw networkError();
  }
  if (!result.response.ok) throw toApiError(result.response, result.error);
  const filename =
    filenameFromDisposition(
      result.response.headers.get('content-disposition'),
    ) ?? fallbackName;
  saveBlob(result.data as Blob, filename);
}
