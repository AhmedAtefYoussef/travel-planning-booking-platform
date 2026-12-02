import { Suspense } from 'react';
import { loadFlightBookings, loadHotelBookings } from '../api/bookings.server';
import { bookingsHref } from '../model/hrefs';
import { parseListParams, type ListParams } from '../model/params';
import { BookingListSkeleton } from './booking-list-skeleton';
import { BookingListView, type LoadedList } from './booking-list-view';
import { BookingTabs } from './booking-tabs';

async function loadList({
  kind,
  group,
  page,
}: ListParams): Promise<LoadedList> {
  const returnTo = bookingsHref({ kind, group, page });
  if (kind === 'flights') {
    const r = await loadFlightBookings(group, page, returnTo);
    return r.ok ? { ok: true, kind, data: r.data } : r;
  }
  const r = await loadHotelBookings(group, page, returnTo);
  return r.ok ? { ok: true, kind, data: r.data } : r;
}

async function BookingList({ params }: { params: ListParams }) {
  return <BookingListView params={params} result={await loadList(params)} />;
}

/**
 * The signed-in user's bookings (FLT-25, HTL-20). Rendering: Dynamic SSR, because the list is private,
 * per user and authorised by the session cookie. The tabs show at once; the list streams in behind a
 * skeleton, keyed by the URL so a tab or page change shows the fallback again.
 */
export async function BookingsView({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = parseListParams(await searchParams);
  return (
    <div className="flex flex-col gap-6">
      <BookingTabs params={params} />
      <Suspense
        key={`${params.kind}-${params.group}-${params.page}`}
        fallback={<BookingListSkeleton />}
      >
        <BookingList params={params} />
      </Suspense>
    </div>
  );
}
