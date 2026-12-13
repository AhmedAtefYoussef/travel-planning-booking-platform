import type { SeatMap } from './types';

/** Seat letters per row; the API lays every cabin out as rows of A-F (FLT-28). */
export const SEAT_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'] as const;

export type SeatState = 'free' | 'taken' | 'mine' | 'yours-elsewhere';

export interface SeatRow {
  row: number;
  seats: { label: string; letter: string }[];
}

/** Rows of the cabin, built from the seat count the API reports; the last row may be short. */
export function seatRows(totalSeats: number): SeatRow[] {
  const rows: SeatRow[] = [];
  for (let i = 0; i < totalSeats; i += SEAT_LETTERS.length) {
    const row = i / SEAT_LETTERS.length + 1;
    const letters = SEAT_LETTERS.slice(0, Math.min(6, totalSeats - i));
    rows.push({
      row,
      seats: letters.map((letter) => ({ label: `${row}${letter}`, letter })),
    });
  }
  return rows;
}

/** How one seat looks to the passenger being seated: free, taken by someone else, theirs, or a travelling companion's. */
export function seatState(
  map: SeatMap,
  label: string,
  passengerIndex: number,
): SeatState {
  const mine = map.mine.find((m) => m.seat === label);
  if (mine)
    return mine.passengerIndex === passengerIndex ? 'mine' : 'yours-elsewhere';
  return map.taken.includes(label) ? 'taken' : 'free';
}

/** Infants sit on a lap and are not given a seat (the API answers 409). */
export function seatablePassengers<T extends { type: string }>(
  passengers: T[],
): { passenger: T; index: number }[] {
  return passengers
    .map((passenger, index) => ({ passenger, index }))
    .filter(({ passenger }) => passenger.type !== 'INFANT');
}
