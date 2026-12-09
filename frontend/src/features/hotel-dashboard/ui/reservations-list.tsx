import { ReceiptText } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import type { Page } from '@/shared/api/types';
import { formatCalendarDate, formatMoney } from '@/shared/lib/format';
import { cn } from '@/shared/lib/utils';
import { EmptyState } from '@/shared/ui/empty-state';
import { Pagination } from '@/shared/ui/pagination';
import { StatusBadge, bookingStatusLabel } from '@/shared/ui/status-badge';
import type { HotelReservation } from '../api/dashboard.server';
import {
  guestsText,
  RESERVATION_FILTERS,
  reservationsHref,
  type ReservationFilter,
} from '../model/calendar';

type ReservationsListProps = {
  base: string;
  filter: ReservationFilter;
  reservations: Page<HotelReservation>;
};

/**
 * HTL-22: the hotel's reservations, latest check-in first, 10 per page (GEN-05), filtered by status
 * with links (the filter lives in the URL). Server-rendered; no client code.
 */
export function ReservationsList({
  base,
  filter,
  reservations,
}: ReservationsListProps) {
  return (
    <div className="grid gap-4">
      <nav aria-label="Filter by status">
        <ul className="flex flex-wrap gap-2">
          {RESERVATION_FILTERS.map((f) => (
            <li key={f || 'all'}>
              <Link
                href={reservationsHref(base, f) as Route}
                aria-current={f === filter ? 'page' : undefined}
                className={cn(
                  'inline-flex h-8 items-center rounded-full border px-3 text-sm',
                  f === filter
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'hover:bg-muted',
                )}
              >
                {f ? bookingStatusLabel(f) : 'All'}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {reservations.items.length === 0 ? (
        <EmptyState
          icon={ReceiptText}
          title={
            reservations.total > 0
              ? 'This page is past the end of the reservations'
              : filter
                ? `No ${bookingStatusLabel(filter).toLowerCase()} reservations`
                : 'No reservations yet'
          }
          description={
            filter
              ? 'Try another status, or All.'
              : 'Reservations appear here as soon as travellers book.'
          }
        />
      ) : (
        <ul className="grid gap-3">
          {reservations.items.map((r) => (
            <li
              key={r.id}
              className="grid gap-3 rounded-xl border bg-card p-4 text-card-foreground sm:grid-cols-[1fr_auto]"
            >
              <div className="grid gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">
                    {r.reference ?? 'Unpaid hold'}
                  </span>
                  <StatusBadge status={r.status} />
                </div>
                <p className="text-sm">
                  {r.guestName} · {guestsText(r.adults, r.children)}
                </p>
                <p className="text-sm text-muted-foreground">
                  {formatCalendarDate(r.checkIn)} →{' '}
                  {formatCalendarDate(r.checkOut)} · {r.nights} night
                  {r.nights === 1 ? '' : 's'}
                </p>
                <p className="text-sm text-muted-foreground">
                  {r.rooms
                    .map(
                      (room) =>
                        `Room ${room.roomNumber} (${guestsText(room.adults, room.childrenAges.length)})`,
                    )
                    .join(' · ')}
                </p>
              </div>
              <p className="font-semibold sm:text-right">
                {formatMoney(r.totalMinor, r.currency)}
              </p>
            </li>
          ))}
        </ul>
      )}

      <Pagination
        page={reservations.page}
        totalPages={reservations.totalPages}
        hrefFor={(p) => reservationsHref(base, filter, p)}
      />
    </div>
  );
}
