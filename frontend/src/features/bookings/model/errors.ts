/** User-facing text for a failed bookings request; chosen by status and error code, never by message. */
export function bookingsErrorMessage(status: number, code?: string): string {
  if (status === 0)
    return 'We could not reach the server. Check your connection and try again.';
  if (status === 403 || code === 'FORBIDDEN') {
    return 'Your account cannot view these bookings.';
  }
  if (status === 429 || code === 'TOO_MANY_REQUESTS') {
    return 'Too many requests. Wait a moment and try again.';
  }
  if (status >= 500 || code === 'SERVICE_UNAVAILABLE') {
    return 'Our servers had a problem. Please try again shortly.';
  }
  if (status === 400 || code === 'VALIDATION_FAILED') {
    return 'That request was not valid. Go back to My bookings and try again.';
  }
  return 'We could not load your bookings. Please try again.';
}

/** The `code` of an API error body, if it has one. */
export function errorCode(body: unknown): string | undefined {
  if (typeof body === 'object' && body !== null && 'code' in body) {
    const code = (body as { code: unknown }).code;
    return typeof code === 'string' ? code : undefined;
  }
  return undefined;
}
