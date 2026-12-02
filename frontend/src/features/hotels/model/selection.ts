/**
 * The stay and room choice on the hotel page (HTL-15), and the link into hotel checkout (HTL-16):
 *
 *   /checkout/hotel?hotelId=…&checkIn=…&checkOut=…&rooms=<roomId>:<adults>&rooms=…
 *
 * Checkout lets the traveller split adults and children per room, so this page only picks the
 * rooms and suggests a split of the searched guests. Pure: no React, no fetch.
 */
import { validateStay, type StayErrors } from '@/shared/lib/dates';
import {
  earliestCheckIn,
  MAX_GUESTS,
  MAX_ROOMS,
  MAX_STAY_NIGHTS,
} from './search-params';

type SearchParams = Record<string, string | string[] | undefined>;

export type Stay = { checkIn: string; checkOut: string; guests: number };

export type StayErrorsWithGuests = StayErrors & { guests?: string };

export type ParsedStay =
  /** No dates in the URL: ask for them. */
  | { status: 'none'; values: Stay }
  | { status: 'invalid'; values: Stay; errors: StayErrorsWithGuests }
  | { status: 'ok'; stay: Stay };

function one(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? '';
}

export function validateGuests(guests: number): string | undefined {
  return Number.isInteger(guests) && guests >= 1 && guests <= MAX_GUESTS
    ? undefined
    : `Guests must be a whole number from 1 to ${MAX_GUESTS}.`;
}

/** Problems with a stay before it is sent; the API stays the authority (GEN-13). */
export function validateStayForm(
  stay: Stay,
  now: Date = new Date(),
): StayErrorsWithGuests {
  const errors: StayErrorsWithGuests = validateStay({
    checkIn: stay.checkIn,
    checkOut: stay.checkOut,
    today: earliestCheckIn(now),
    maxNights: MAX_STAY_NIGHTS,
  });
  const guests = validateGuests(stay.guests);
  if (guests) errors.guests = guests;
  return errors;
}

/** The stay the hotel page was opened with (from the search, or changed on this page). */
export function parseStay(
  params: SearchParams,
  now: Date = new Date(),
): ParsedStay {
  const rawGuests = one(params.guests);
  const values: Stay = {
    checkIn: one(params.checkIn),
    checkOut: one(params.checkOut),
    guests:
      rawGuests === ''
        ? 2
        : /^\d{1,3}$/.test(rawGuests)
          ? Number(rawGuests)
          : Number.NaN,
  };
  if (!values.checkIn && !values.checkOut) return { status: 'none', values };
  const errors = validateStayForm(values, now);
  if (Object.keys(errors).length)
    return {
      status: 'invalid',
      values: {
        ...values,
        guests: Number.isNaN(values.guests) ? 2 : values.guests,
      },
      errors,
    };
  return { status: 'ok', stay: values };
}

/** A room as the picker keeps it: enough to show the choice and build the checkout link. */
export type PickedRoom = {
  id: string;
  number: string;
  type: string;
  maxOccupancy: number;
  stayTotalMinor: number;
};

export { MAX_ROOMS };

/**
 * A starting split of the searched guests as adults per room, in pick order: every room gets one,
 * then the rest fill each room up to its capacity. Guests that do not fit are left for checkout,
 * where the traveller sees the capacity error and can pick another room.
 */
export function splitGuests(
  guests: number,
  rooms: readonly PickedRoom[],
): number[] {
  const adults = rooms.map(() => 1);
  let left = Math.max(0, guests - rooms.length);
  rooms.forEach((room, i) => {
    const add = Math.min(left, Math.max(0, room.maxOccupancy - 1));
    adults[i] += add;
    left -= add;
  });
  return adults;
}

/** How many guests the picked rooms sleep together. */
export function capacity(rooms: readonly PickedRoom[]): number {
  return rooms.reduce((sum, room) => sum + room.maxOccupancy, 0);
}

/** The hotel checkout link for the picked rooms (the contract checkout's parseHotelSelection reads). */
export function checkoutHref(
  hotelId: string,
  stay: Stay,
  rooms: readonly PickedRoom[],
): string {
  const q = new URLSearchParams({
    hotelId,
    checkIn: stay.checkIn,
    checkOut: stay.checkOut,
  });
  splitGuests(stay.guests, rooms).forEach((adults, i) =>
    q.append('rooms', `${rooms[i].id}:${adults}`),
  );
  return `/checkout/hotel?${q.toString()}`;
}

/** The query string of the checkout link, for a typed `/checkout/hotel?…` href. */
export function checkoutQuery(
  hotelId: string,
  stay: Stay,
  rooms: readonly PickedRoom[],
): string {
  return checkoutHref(hotelId, stay, rooms).split('?')[1];
}
