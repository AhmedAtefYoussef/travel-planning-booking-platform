import type { Page } from '@/shared/api/types';

/** A page as openapi-typescript generates it: the API always sends `items`, but the schema marks it optional. */
export type ApiPage<T> = Omit<Page<T>, 'items'> & { items?: T[] };

/** The `Page<T>` envelope with `items` guaranteed (an absent list is an empty one). */
export function toPage<T>(page: ApiPage<T>): Page<T> {
  return { ...page, items: page.items ?? [] };
}

/** Safety stop: reference lists are small (a few pages), so a runaway loop is cut off here. */
export const MAX_REFERENCE_PAGES = 50;

/**
 * Collects every row of a paginated reference list (countries, cities, airports, currencies). The API
 * pages every list by 10 (GEN-05) and has no `limit`, so pickers need all pages. Stops at the last
 * page, at an empty or failed page (`undefined`), or after MAX_REFERENCE_PAGES.
 */
export async function fetchAllPages<T>(
  fetchPage: (page: number) => Promise<ApiPage<T> | undefined>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let page = 1; page <= MAX_REFERENCE_PAGES; page++) {
    const result = await fetchPage(page);
    const items = result?.items ?? [];
    if (!result || items.length === 0) break;
    rows.push(...items);
    if (page >= result.totalPages) break;
  }
  return rows;
}

/** Looks up display names for codes, falling back to the code itself when it is unknown. */
export function namesFor(
  codes: readonly string[],
  names: ReadonlyMap<string, string>,
): string[] {
  return codes.map((code) => names.get(code) ?? code);
}
