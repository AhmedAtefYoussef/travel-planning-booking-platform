/** Browser calls for notifications (GEN-01). Cookies only, through the shared client (ACC-19). */
import { api, unwrap } from '@/shared/api/client';
import type { Notification } from '../model/notifications';

export async function fetchUnreadCount(): Promise<number> {
  const { count } = await unwrap(api.GET('/api/notifications/unread-count'));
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
