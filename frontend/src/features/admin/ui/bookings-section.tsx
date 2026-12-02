import { loadAdminBookings } from '../api/admin-lists.server';
import { parseBookingsQuery } from '../model/bookings-filters';
import type { RawQuery } from '../model/search-params';
import { BookingsView } from './bookings-view';

/** Reads the admin bookings per request for the URL's filters; render it inside <Suspense>. */
export async function AdminBookingsSection({ query }: { query: RawQuery }) {
  const parsed = parseBookingsQuery(query);
  const result = await loadAdminBookings(parsed.apiFilters, parsed.page);
  return <BookingsView query={parsed} result={result} />;
}
