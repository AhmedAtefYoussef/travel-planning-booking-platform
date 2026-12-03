import 'server-only';
import { BellOff } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { cn } from '@/shared/lib/utils';
import { EmptyState } from '@/shared/ui/empty-state';
import { ErrorState } from '@/shared/ui/error-state';
import { Pagination } from '@/shared/ui/pagination';
import { loadNotifications } from '../api/notifications.server';
import {
  FILTERS,
  FILTER_LABELS,
  listHref,
  parseListParams,
} from '../model/notifications';
import { MarkAllRead } from './mark-all-read';
import { NotificationItem } from './notification-item';

type RawQuery = Record<string, string | string[] | undefined>;

/**
 * Notifications page body (GEN-01, FE-04): All / Unread tabs, 10 per page (GEN-05), mark one or all
 * as read. Dynamic SSR: private and per user; the page renders it inside <Suspense>.
 */
export async function NotificationsView({
  searchParams,
}: {
  searchParams: Promise<RawQuery>;
}) {
  await connection();
  const params = parseListParams(await searchParams);
  const result = await loadNotifications(params, listHref(params));
  const now = new Date().toISOString();

  return (
    <div className="grid gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <nav aria-label="Filter notifications" className="flex gap-1">
          {FILTERS.map((filter) => (
            <Link
              key={filter}
              href={listHref({ filter, page: 1 }) as Route}
              aria-current={filter === params.filter ? 'page' : undefined}
              className={cn(
                'rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
                filter === params.filter
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              {FILTER_LABELS[filter]}
            </Link>
          ))}
        </nav>
        <MarkAllRead disabled={!result.ok || result.data.total === 0} />
      </div>

      {!result.ok ? (
        <ErrorState
          title="Notifications could not be loaded"
          message="Something went wrong. Please reload the page."
        />
      ) : result.data.items.length === 0 ? (
        <EmptyState
          icon={BellOff}
          title={
            params.filter === 'unread'
              ? 'You are all caught up'
              : 'No notifications yet'
          }
          description={
            params.filter === 'unread'
              ? 'There are no unread notifications.'
              : 'Booking, refund, schedule and account updates will appear here.'
          }
        />
      ) : (
        <>
          <ul className="grid gap-3" aria-label="Notifications">
            {result.data.items.map((n) => (
              <NotificationItem
                key={`${n.id}-${n.readAt ?? 'unread'}`}
                notification={n}
                now={now}
              />
            ))}
          </ul>
          <Pagination
            page={result.data.page}
            totalPages={result.data.totalPages}
            hrefFor={(page) => listHref({ ...params, page })}
          />
        </>
      )}
    </div>
  );
}
