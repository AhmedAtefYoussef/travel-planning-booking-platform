import 'server-only';
import { notFound } from 'next/navigation';
import { requireUser } from '@/features/auth/server';
import { serverApi } from '@/shared/api/server';
import type { Page, Schemas } from '@/shared/api/types';
import { ROUTES } from '@/shared/config/routes';
import { addDays, todayIn } from '@/shared/lib/dates';

export type ManagedHotel = Schemas['HotelDto'];

/**
 * The hotel this moderator manages (brief section 4: exactly one). The proxy and the section layout
 * already refused other roles; this is the page-level check close to the data (ACC-11).
 */
export async function assignedHotelId(
  path: string = ROUTES.hotelDashboard,
): Promise<string> {
  const user = await requireUser(path);
  const provider = user.assignedProvider;
  if (provider?.type !== 'HOTEL') notFound();
  return provider.providerId;
}

/**
 * The moderator's hotel profile, policies and photos (HTL-01, HTL-09, HTL-10). Per request, with the
 * session cookie. Returns null when the API hides the hotel: it answers 404 for a hotel an admin has
 * deactivated (ACC-15), and the page explains that instead of a bare not-found. Other failures
 * throw, so the route's error boundary offers a retry.
 */
export async function getManagedHotel(
  hotelId: string,
): Promise<ManagedHotel | null> {
  const api = await serverApi();
  const { data, response } = await api.GET('/api/hotels/{id}', {
    params: { path: { id: hotelId } },
  });
  if (data) return data.hotel;
  if (response.status === 404) return null;
  throw new Error(`Hotel dashboard request failed with ${response.status}`);
}

export type RoomCalendar = Schemas['RoomCalendarDto'];
export type HotelReservation = Schemas['HotelReservationForHotelDto'];

/**
 * HTL-08 each room's status per night for [from, to), 10 rooms per page. Readable even while an
 * admin has deactivated the hotel. Per request: nights are booked and released all the time.
 */
export async function getRoomCalendar(
  hotelId: string,
  window: { from: string; to: string; page: number },
): Promise<Page<RoomCalendar>> {
  const api = await serverApi();
  const { data, response } = await api.GET('/api/hotels/{id}/availability', {
    params: {
      path: { id: hotelId },
      // Only what the API takes: it refuses unknown query fields (400).
      query: { from: window.from, to: window.to, page: window.page },
    },
  });
  if (data) return data as Page<RoomCalendar>;
  if (response.status === 404) notFound();
  throw new Error(`Room calendar request failed with ${response.status}`);
}

/** HTL-22 the hotel's reservations, latest check-in first, 10 per page, optionally one status. */
export async function getHotelReservations(
  hotelId: string,
  page: number,
  status?: Exclude<HotelReservation['status'], 'EXPIRED'>,
): Promise<Page<HotelReservation>> {
  const api = await serverApi();
  const { data, response } = await api.GET('/api/hotels/{id}/reservations', {
    params: { path: { id: hotelId }, query: { page, status } },
  });
  if (data) return data as Page<HotelReservation>;
  if (response.status === 404) notFound();
  throw new Error(`Reservations request failed with ${response.status}`);
}

/** A room as the editor shows it; beds, occupancy and price are known for active rooms only. */
export type ManagedRoom = {
  id: string;
  number: string;
  type: string;
  isActive: boolean;
  details: { beds: number; maxOccupancy: number; priceMinor: number } | null;
};

/**
 * HTL-03 to HTL-06 the hotel's rooms, 10 per page, inactive ones included. No endpoint lists them
 * with all their details yet, so this joins the calendar (every room, with its status) to the hotel
 * page (beds, occupancy and price of active rooms).
 */
export async function listManagedRooms(
  hotelId: string,
  page: number,
): Promise<Page<ManagedRoom>> {
  const today = todayIn();
  const [calendar, details] = await Promise.all([
    getRoomCalendar(hotelId, { from: today, to: addDays(today, 1), page }),
    activeRoomDetails(hotelId),
  ]);
  return {
    ...calendar,
    items: calendar.items.map((room) => ({
      id: room.roomId,
      number: room.number,
      type: room.type,
      isActive: room.isActive,
      details: details.get(room.roomId) ?? null,
    })),
  };
}

/** One room of this hotel, or a 404 for a room that isn't one of its rooms. */
export async function getManagedRoom(
  hotelId: string,
  roomId: string,
): Promise<ManagedRoom> {
  if (!/^[a-f0-9]{24}$/i.test(roomId)) notFound();
  for (let page = 1; page <= 50; page++) {
    const rooms = await listManagedRooms(hotelId, page);
    const room = rooms.items.find((r) => r.id === roomId);
    if (room) return room;
    if (page >= rooms.totalPages) break;
  }
  notFound();
}

async function activeRoomDetails(hotelId: string) {
  const hotel = await getHotelPage(hotelId);
  return new Map(
    (hotel?.rooms ?? []).map((r) => [
      r.id,
      { beds: r.beds, maxOccupancy: r.maxOccupancy, priceMinor: r.priceMinor },
    ]),
  );
}

async function getHotelPage(hotelId: string) {
  const api = await serverApi();
  const { data } = await api.GET('/api/hotels/{id}', {
    params: { path: { id: hotelId } },
  });
  return data ?? null;
}
