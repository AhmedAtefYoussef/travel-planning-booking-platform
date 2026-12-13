/**
 * ADR-0007: the API rate-limits per client IP, and the Next.js server reaches it from one address.
 * A call made on a visitor's behalf therefore passes on X-Forwarded-For as the edge (load balancer or
 * host) wrote it, so the API can count the visitor and not this server. The API believes the header only
 * from the sources listed in its TRUST_PROXY; without an edge in front, there is nothing to pass on and
 * the call counts as this server's own.
 */
export function forwardedFor(
  value: string | null | undefined,
): Record<string, string> {
  const forwarded = value?.trim();
  return forwarded ? { 'x-forwarded-for': forwarded } : {};
}
