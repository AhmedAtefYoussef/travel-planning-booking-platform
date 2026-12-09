import { describeApiError } from '@/shared/api/describe-error';

/**
 * GEN-16: one sentence for a toast or a confirmation dialog: what went wrong and how to recover
 * ("Please sign in again to continue.", "… Refresh the page …"), from the shared describeApiError.
 */
export function errorText(error: unknown): string {
  const { message, hint } = describeApiError(error);
  return hint ? `${message} ${hint}` : message;
}

/**
 * For handlers whose caller shows `error.message` (the shared ConfirmDialog): rethrow the failure
 * with the described text so the dialog keeps the recovery hint.
 */
export function withErrorText(error: unknown): Error {
  return new Error(errorText(error));
}
