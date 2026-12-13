/** FLT-28: seats per row; a cabin is laid out in rows of A-F (3 + 3 across an aisle). */
export const SEAT_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'] as const;

/**
 * FLT-28: the seat labels of a cabin with `totalSeats` seats, in row order ("1A".."1F", "2A", ...). The
 * layout is derived from the capacity the airline already sets (FLT-04), so there is nothing extra to
 * maintain and every label is stable for a given capacity.
 */
export function seatLabels(totalSeats: number): string[] {
  const labels: string[] = [];
  for (let i = 0; i < totalSeats; i++) {
    labels.push(
      `${Math.floor(i / SEAT_LETTERS.length) + 1}${SEAT_LETTERS[i % SEAT_LETTERS.length]}`,
    );
  }
  return labels;
}

/** FLT-28: true when `seat` (any case) is a seat of a cabin with `totalSeats` seats. */
export function isSeatOf(totalSeats: number, seat: string): boolean {
  return seatLabels(totalSeats).includes(seat.toUpperCase());
}
