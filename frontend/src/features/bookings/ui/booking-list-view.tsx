import type { Route } from 'next';
import Link from 'next/link';
import { Button } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/empty-state';
import { ErrorState } from '@/shared/ui/error-state';
import { Pagination } from '@/shared/ui/pagination';
import { bookingsErrorMessage } from '../model/errors';
import { pageHref } from '../model/hrefs';
import { emptyCopy } from '../model/labels';
import type { ListParams } from '../model/params';
import type {
  BookingPage,
  FlightBookingRow,
  HotelBookingRow,
} from '../model/types';
import { FlightBookingCard, HotelBookingCard } from './booking-card';

export type LoadedList =
  | { ok: true; kind: 'flights'; data: BookingPage<FlightBookingRow> }
  | { ok: true; kind: 'hotels'; data: BookingPage<HotelBookingRow> }
  | { ok: false; status: number; code?: string };

/** Pure view of one loaded list: cards, empty state or error, plus pagination (GEN-04, GEN-05, GEN-16). */
export function BookingListView({
  params,
  result,
}: {
  params: ListParams;
  result: LoadedList;
}) {
  if (!result.ok) {
    return (
      <ErrorState
        title="We could not load your bookings"
        message={bookingsErrorMessage(result.status, result.code)}
      />
    );
  }
  if (result.data.items.length === 0) {
    const empty = emptyCopy(params.kind, params.group);
    return (
      <EmptyState
        title={empty.title}
        description={empty.description}
        action={
          <Button asChild>
            <Link href={empty.actionHref as Route}>{empty.actionLabel}</Link>
          </Button>
        }
      />
    );
  }
  return (
    <div className="flex flex-col gap-6">
      <ul className="grid gap-4 md:grid-cols-2">
        {result.kind === 'flights'
          ? result.data.items.map((b) => (
              <li key={b.id}>
                <FlightBookingCard booking={b} />
              </li>
            ))
          : result.data.items.map((b) => (
              <li key={b.id}>
                <HotelBookingCard booking={b} />
              </li>
            ))}
      </ul>
      <Pagination
        page={result.data.page}
        totalPages={result.data.totalPages}
        hrefFor={(page) => pageHref(params, page)}
      />
    </div>
  );
}
