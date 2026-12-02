/** Upper bound the API accepts for `?page=` (GEN-05); anything else falls back to page 1. */
export const MAX_PAGE = 100_000;

/**
 * Reads `?page=` from a URL search param. Lists start at page 1, and anything that is not a whole
 * number in 1..MAX_PAGE becomes 1, so a hand-edited URL never turns into a 400 from the API.
 */
export function parsePageParam(value: string | string[] | undefined): number {
  const raw = Array.isArray(value) ? value[0] : value;
  if (raw === undefined || !/^\d+$/.test(raw)) return 1;
  const page = Number(raw);
  return page >= 1 && page <= MAX_PAGE ? page : 1;
}
