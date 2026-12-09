type Raw = string | string[] | undefined;

/**
 * The `?currency=` the user picked (ITN-18), upper-cased, when it is a supported code. Anything else
 * is undefined, so the API falls back to the user's preferred currency (ACC-09). When the supported
 * list could not be loaded, any 3-letter code is passed on and the API validates it.
 */
export function parseCurrencyParam(
  value: Raw,
  supported: readonly string[],
): string | undefined {
  const raw = (Array.isArray(value) ? value[0] : value)?.trim().toUpperCase();
  if (!raw || !/^[A-Z]{3}$/.test(raw)) return undefined;
  return supported.length === 0 || supported.includes(raw) ? raw : undefined;
}
