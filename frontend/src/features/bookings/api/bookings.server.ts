import 'server-only';
import { notFound, redirect } from 'next/navigation';
import { serverApi } from '@/shared/api/server';
import { ROUTES } from '@/shared/config/routes';
import { errorCode } from '../model/errors';
import type { BookingGroup } from '../model/params';
import type {
  BookingPage,
  FlightBookingDetails,
  FlightBookingRow,
  HotelBookingDetails,
  HotelBookingRow,
  RefundDetails,
} from '../model/types';

export type LoadResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; code?: string };

const NETWORK_FAILURE = { ok: false, status: 0 } as const;

/** An expired access cookie goes through the session refresh flow and comes back (ACC-10). */
function refreshSession(returnTo: string): never {
  redirect(
    `${ROUTES.sessionRefresh}?${new URLSearchParams({ next: returnTo })}`,
  );
}

export async function loadFlightBookings(
  group: BookingGroup,
  page: number,
  returnTo: string,
): Promise<LoadResult<BookingPage<FlightBookingRow>>> {
  try {
    const client = await serverApi();
    const { data, error, response } = await client.GET('/api/flight-bookings', {
      params: { query: { group, page } },
    });
    if (response.status === 401) refreshSession(returnTo);
    if (!data) {
      return { ok: false, status: response.status, code: errorCode(error) };
    }
    const items: FlightBookingRow[] = data.items ?? [];
    return {
      ok: true,
      data: {
        items,
        page: data.page,
        total: data.total,
        totalPages: data.totalPages,
      },
    };
  } catch (e) {
    if (isNextControlFlow(e)) throw e;
    return NETWORK_FAILURE;
  }
}

export async function loadHotelBookings(
  group: BookingGroup,
  page: number,
  returnTo: string,
): Promise<LoadResult<BookingPage<HotelBookingRow>>> {
  try {
    const client = await serverApi();
    const { data, error, response } = await client.GET('/api/hotel-bookings', {
      params: { query: { group, page } },
    });
    if (response.status === 401) refreshSession(returnTo);
    if (!data) {
      return { ok: false, status: response.status, code: errorCode(error) };
    }
    const items: HotelBookingRow[] = data.items ?? [];
    return {
      ok: true,
      data: {
        items,
        page: data.page,
        total: data.total,
        totalPages: data.totalPages,
      },
    };
  } catch (e) {
    if (isNextControlFlow(e)) throw e;
    return NETWORK_FAILURE;
  }
}

/** redirect() and notFound() throw on purpose; they must not be mistaken for a network failure. */
function isNextControlFlow(e: unknown): boolean {
  return (
    typeof e === 'object' &&
    e !== null &&
    'digest' in e &&
    typeof (e as { digest: unknown }).digest === 'string' &&
    (e as { digest: string }).digest.startsWith('NEXT_')
  );
}

export async function loadFlightBooking(
  id: string,
): Promise<LoadResult<FlightBookingDetails>> {
  const returnTo = `${ROUTES.bookingFlights}/${encodeURIComponent(id)}`;
  try {
    const client = await serverApi();
    const { data, error, response } = await client.GET(
      '/api/flight-bookings/{id}',
      { params: { path: { id } } },
    );
    if (response.status === 401) refreshSession(returnTo);
    if (response.status === 404 || response.status === 400) notFound();
    if (!data) {
      return { ok: false, status: response.status, code: errorCode(error) };
    }
    return { ok: true, data };
  } catch (e) {
    if (isNextControlFlow(e)) throw e;
    return NETWORK_FAILURE;
  }
}

export async function loadHotelBooking(
  id: string,
): Promise<LoadResult<HotelBookingDetails>> {
  const returnTo = `${ROUTES.bookingHotels}/${encodeURIComponent(id)}`;
  try {
    const client = await serverApi();
    const { data, error, response } = await client.GET(
      '/api/hotel-bookings/{id}',
      { params: { path: { id } } },
    );
    if (response.status === 401) refreshSession(returnTo);
    if (response.status === 404 || response.status === 400) notFound();
    if (!data) {
      return { ok: false, status: response.status, code: errorCode(error) };
    }
    return { ok: true, data };
  } catch (e) {
    if (isNextControlFlow(e)) throw e;
    return NETWORK_FAILURE;
  }
}

/** The refund behind a cancelled booking (PAY-03) for its percent; null when it cannot be loaded. */
export async function loadRefund(id: string): Promise<RefundDetails | null> {
  try {
    const client = await serverApi();
    const { data } = await client.GET('/api/refunds/{id}', {
      params: { path: { id } },
    });
    return data ?? null;
  } catch {
    return null;
  }
}

export type SegmentZones = Record<string, { from: string; to: string }>;

/**
 * Departure and arrival IANA zones per flight id from the public GET /api/flights/{id}, so the
 * detail page can show local airport times (GEN-06). A flight that cannot be loaded is left out
 * and its times fall back to UTC.
 */
export async function loadSegmentZones(
  flightIds: readonly string[],
): Promise<SegmentZones> {
  const client = await serverApi();
  const pairs = await Promise.all(
    [...new Set(flightIds)].map(async (id) => {
      try {
        const { data } = await client.GET('/api/flights/{id}', {
          params: { path: { id } },
        });
        return data
          ? ([
              id,
              { from: data.departure.timeZone, to: data.arrival.timeZone },
            ] as const)
          : null;
      } catch {
        return null;
      }
    }),
  );
  const zones: SegmentZones = {};
  for (const pair of pairs) if (pair) zones[pair[0]] = pair[1];
  return zones;
}
