/** Browser calls for notifications (GEN-01). Cookies only, through the shared client (ACC-19). */
import { api, unwrap } from '@/shared/api/client';
import type { Notification } from '../model/notifications';

/**
 * `passive` marks a background poll: the API still checks the session but does not count the request as
 * activity, so polling cannot keep an abandoned session signed in (ACC-06).
 */
export async function fetchUnreadCount(options?: {
  passive?: boolean;
}): Promise<number> {
  const { count } = await unwrap(
    api.GET('/api/notifications/unread-count', {
      headers: options?.passive ? { 'x-session-passive': '1' } : undefined,
    }),
  );
  return count;
}

export function markRead(id: string): Promise<Notification> {
  return unwrap(
    api.PATCH('/api/notifications/{id}/read', { params: { path: { id } } }),
  );
}

export async function markAllRead(): Promise<number> {
  const { updated } = await unwrap(api.PATCH('/api/notifications/read-all'));
  return updated;
}
