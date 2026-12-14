import { waitUntil } from '@vercel/functions';

/**
 * Runs work that must finish after the response has been sent, such as an email (ACC-02, ACC-07,
 * GEN-01-B). On a serverless host (Vercel) the function is frozen once it answers, so a bare
 * `void promise` can be cut off before the email leaves; waitUntil keeps the function alive until the
 * promise settles. Elsewhere waitUntil does nothing and the promise simply runs on, as before.
 *
 * The caller must handle the promise's errors itself (log them): nothing here awaits or rethrows it.
 */
export function runInBackground(work: Promise<unknown>): void {
  waitUntil(work);
}
