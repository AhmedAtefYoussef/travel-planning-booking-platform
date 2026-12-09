/**
 * Leaves the page with a full browser navigation instead of the client router.
 *
 * Used after the session itself changed (a forced password change, ACC-07a). The client router
 * cache still holds the prefetches made while the password was pending, and those are redirects to
 * /account/change-password, so `router.replace()` would land on the form again. A full load asks the
 * server afresh with the new session. Kept in its own module so tests can replace it.
 */
export function hardNavigate(path: string): void {
  window.location.assign(path);
}
