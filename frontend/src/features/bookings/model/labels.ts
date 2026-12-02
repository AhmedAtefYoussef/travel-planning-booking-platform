import { ROUTES } from '@/shared/config/routes';
import type { BookingGroup, BookingKind } from './params';

export const KIND_LABELS: Readonly<Record<BookingKind, string>> = {
  flights: 'Flights',
  hotels: 'Hotels',
};

export const GROUP_LABELS: Readonly<Record<BookingGroup, string>> = {
  UPCOMING: 'Upcoming',
  PAST: 'Past',
  CANCELLED: 'Cancelled',
};

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}

export interface EmptyCopy {
  title: string;
  description: string;
  actionLabel: string;
  actionHref: string;
}

/** What an empty list says, with a helpful next step (GEN-04). */
export function emptyCopy(kind: BookingKind, group: BookingGroup): EmptyCopy {
  const noun = kind === 'flights' ? 'flight bookings' : 'hotel reservations';
  const search = {
    actionLabel: kind === 'flights' ? 'Search flights' : 'Search hotels',
    actionHref: kind === 'flights' ? ROUTES.flights : ROUTES.hotels,
  };
  if (group === 'UPCOMING') {
    return {
      title: `No upcoming ${noun}`,
      description: `When you book, your ${noun} appear here.`,
      ...search,
    };
  }
  if (group === 'PAST') {
    return {
      title: `No past ${noun}`,
      description: `Completed ${noun} appear here after the trip.`,
      ...search,
    };
  }
  return {
    title: `No cancelled ${noun}`,
    description: `Cancelled ${noun} and their refunds appear here.`,
    ...search,
  };
}

export function passengerTypeLabel(type: 'ADULT' | 'CHILD' | 'INFANT'): string {
  return type === 'ADULT' ? 'Adult' : type === 'CHILD' ? 'Child' : 'Infant';
}

/** Never show a full document number: bullets plus the last two characters (GEN-16 privacy). */
export function maskDocument(value: string): string {
  const tail = value.length > 4 ? value.slice(-2) : '';
  return `${'•'.repeat(4)}${tail}`;
}
