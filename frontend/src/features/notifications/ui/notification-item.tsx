'use client';

import { Check } from 'lucide-react';
import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { describeApiError } from '@/shared/api/describe-error';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/shared/ui/button';
import { Spinner } from '@/shared/ui/spinner';
import { markRead } from '../api/notifications-api';
import {
  NOTIFICATIONS_CHANGED,
  TYPE_LABELS,
  notificationLink,
  timeAgo,
  type Notification,
} from '../model/notifications';

function announceChange() {
  window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));
}

/**
 * One notification (GEN-01): unread ones are marked with a dot and a "Mark as read" button. Opening
 * the related booking or content marks it read first.
 */
export function NotificationItem({
  notification,
  now,
}: {
  notification: Notification;
  /** Fixed "now" from the server render, so the relative time matches on hydration. */
  now: string;
}) {
  const router = useRouter();
  const [unread, setUnread] = useState(notification.readAt === null);
  const [pending, setPending] = useState(false);
  const link = notificationLink(notification);

  async function read(): Promise<boolean> {
    setPending(true);
    try {
      await markRead(notification.id);
      setUnread(false);
      announceChange();
      return true;
    } catch (error) {
      toast.error(describeApiError(error).message);
      return false;
    } finally {
      setPending(false);
    }
  }

  async function open() {
    if (unread) await read();
    if (link) router.push(link as Route);
  }

  return (
    <li
      className={cn(
        'flex flex-col gap-2 rounded-xl border p-4 sm:flex-row sm:items-start sm:justify-between',
        unread ? 'border-primary/30 bg-primary/5' : 'bg-card',
      )}
    >
      <div className="flex min-w-0 gap-3">
        <span
          aria-hidden="true"
          className={cn(
            'mt-2 size-2 shrink-0 rounded-full',
            unread ? 'bg-primary' : 'bg-transparent',
          )}
        />
        <div className="grid min-w-0 gap-1">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {TYPE_LABELS[notification.type]}
            {unread ? <span className="sr-only"> (unread)</span> : null}
          </p>
          <h3 className="font-medium">{notification.title}</h3>
          <p className="text-sm text-muted-foreground">{notification.body}</p>
          <time
            dateTime={notification.createdAt}
            suppressHydrationWarning
            title={new Date(notification.createdAt).toLocaleString('en')}
            className="text-xs text-muted-foreground"
          >
            {timeAgo(notification.createdAt, new Date(now))}
          </time>
        </div>
      </div>
      <div className="flex shrink-0 gap-2 pl-5 sm:pl-0">
        {link ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => void open()}
            disabled={pending}
          >
            View
          </Button>
        ) : null}
        {unread ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void read()}
            disabled={pending}
          >
            {pending ? (
              <Spinner label="Marking as read" />
            ) : (
              <Check aria-hidden="true" />
            )}
            Mark as read
          </Button>
        ) : null}
      </div>
    </li>
  );
}
