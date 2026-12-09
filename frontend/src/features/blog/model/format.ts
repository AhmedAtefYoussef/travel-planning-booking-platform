/** A post or comment date such as "Dec 6, 2026", the same for every visitor (UTC calendar day). */
export function formatPostDate(iso: string, locale = 'en'): string {
  return new Intl.DateTimeFormat(locale, {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(iso));
}

/** "1 like", "3 comments": counts read naturally in lists and on the post page. */
export function countLabel(count: number, singular: string, plural: string) {
  return `${count} ${count === 1 ? singular : plural}`;
}

/**
 * A post body is plain text (the API stores no HTML). Blank lines separate paragraphs; single line
 * breaks are kept inside a paragraph by the renderer. Rendering text, never HTML, rules out XSS.
 */
export function toParagraphs(body: string): string[] {
  return body
    .split(/\r?\n\s*\r?\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}
