/** Search-param parsing for the public blog pages (BLG-02). Pure, so it is unit tested. */

type Raw = string | string[] | undefined;

/** Upper bound the API accepts for `?page=` (GEN-05). */
export const MAX_PAGE = 100_000;

const first = (value: Raw) => (Array.isArray(value) ? value[0] : value);

/** `?page=`: anything but a whole number in 1..MAX_PAGE becomes 1, so a hand-edited URL never 400s. */
export function parsePage(value: Raw): number {
  const raw = first(value);
  if (raw === undefined || !/^\d+$/.test(raw)) return 1;
  const page = Number(raw);
  return page >= 1 && page <= MAX_PAGE ? page : 1;
}

/** `?q=` (BLG-09): the trimmed keyword, or undefined when there is none (the plain listing). */
export function parseSearch(value: Raw): string | undefined {
  const text = first(value)?.trim();
  return text ? text : undefined;
}

/** A tag is 1-30 characters (BLG-08); anything else is "not found" without asking the API. */
export const MAX_TAG_LENGTH = 30;
export function isTag(value: string): boolean {
  const length = value.trim().length;
  return length >= 1 && length <= MAX_TAG_LENGTH;
}

/** Post and user ids are MongoDB ObjectIds; anything else is "not found" without asking the API. */
export function isObjectId(value: string): boolean {
  return /^[a-f\d]{24}$/i.test(value);
}

export const isPostId = isObjectId;
