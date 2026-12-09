/**
 * The `next` query parameter carries the page to return to after login or a session refresh
 * (ACC-10). Only same-site relative paths are accepted, so a crafted link can never redirect a user
 * to another site (open redirect).
 */
export function safeNextPath(
  value: string | null | undefined,
  fallback = '/',
): string {
  if (
    !value ||
    !value.startsWith('/') ||
    value.startsWith('//') ||
    value.includes('\\')
  ) {
    return fallback;
  }
  try {
    const url = new URL(value, 'http://local.invalid');
    if (url.origin !== 'http://local.invalid') return fallback;
    // Dot segments normalise away (`/.//evil.com` becomes `//evil.com`), so check the result too:
    // a path starting with `//` is protocol-relative and would leave the site.
    if (url.pathname.startsWith('//')) return fallback;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}

/** `/login?next=/bookings%3Fpage%3D2` style URL for a page that needs a signed-in user. */
export function withNext(path: string, next: string): string {
  return `${path}?${new URLSearchParams({ next: safeNextPath(next) })}`;
}

/** Pages that sign people in; returning to one of them after login would loop. */
const AUTH_PAGES = ['/login', '/register', '/session/refresh'];

export function isAuthPage(path: string): boolean {
  const pathname = path.split(/[?#]/)[0];
  return AUTH_PAGES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/**
 * ACC-10: the login (or register) page that brings the guest back to `here` afterwards. The home
 * page and the auth pages themselves are not worth remembering, so they give the plain page.
 */
export function signInPath(
  here: string | null | undefined,
  page: '/login' | '/register' = '/login',
): string {
  const target = safeNextPath(here, '');
  if (!target || target === '/' || isAuthPage(target)) return page;
  return withNext(page, target);
}
