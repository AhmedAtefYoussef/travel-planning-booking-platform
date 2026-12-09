/**
 * Where "Cancel" on a checkout details step goes (GEN-14): back to the flight or hotel the user
 * picked, with the same passengers or stay, so cancelling does not lose the search. Pure.
 */
import { ROUTES } from '@/shared/config/routes';
import type { FlightSelection } from './passengers';
import type { HotelSelection } from './rooms';

/** The outbound flight's details page, keeping the cabin, passengers and any chosen return leg. */
export function flightBackHref(selection: FlightSelection): string {
  const { outbound, counts } = selection;
  const q = new URLSearchParams({ cabin: outbound.cabinId });
  q.set('adults', String(counts.ADULT));
  if (counts.CHILD) q.set('children', String(counts.CHILD));
  if (counts.INFANT) q.set('infants', String(counts.INFANT));
  if (selection.return) {
    q.set('leg', 'outbound');
    q.set('paired', `${selection.return.flightId}:${selection.return.cabinId}`);
  }
  return `${ROUTES.flights}/${outbound.flightId}?${q.toString()}`;
}

/** The hotel's details page for the same stay, room count and guest count. */
export function hotelBackHref(selection: HotelSelection): string {
  const guests = selection.rooms.reduce(
    (sum, room) => sum + room.adults + room.childrenAges.length,
    0,
  );
  const q = new URLSearchParams({
    checkIn: selection.checkIn,
    checkOut: selection.checkOut,
    guests: String(guests),
    rooms: String(selection.rooms.length),
  });
  return `${ROUTES.hotels}/${selection.hotelId}?${q.toString()}`;
}
