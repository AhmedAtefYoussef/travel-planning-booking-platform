/**
 * Rooms editor rules (HTL-03 to HTL-06), mirroring CreateRoomDto, UpdateRoomDto and the range DTOs so
 * the moderator sees problems before saving (GEN-16). The API stays the authority (GEN-13). Pure.
 */
import { z } from 'zod';
import { addDays, isIsoDate, nightsBetween } from '@/shared/lib/dates';
import { minorDigits, toMinorUnits } from '@/shared/lib/format';

const PRICE = /^\d{1,9}(\.\d{1,3})?$/;
const WHOLE = /^\d{1,3}$/;

const count = (label: string, max: number) =>
  z
    .string()
    .trim()
    .regex(WHOLE, `Enter a whole number from 1 to ${max}.`)
    .transform(Number)
    .refine((n) => n >= 1 && n <= max, `${label} must be from 1 to ${max}.`);

/** The editable numbers of a room: beds, maximum occupancy and price per night (major units). */
export const roomDetailsSchema = z.object({
  beds: count('Beds', 20),
  maxOccupancy: count('Guests', 50),
  price: z
    .string()
    .trim()
    .regex(PRICE, 'Enter a price such as 120 or 120.50.')
    .transform(Number)
    .refine((n) => n > 0, 'The price must be more than 0.'),
});

/** HTL-03 a new room: its number (unique in the hotel), type and the numbers above. */
export const newRoomSchema = roomDetailsSchema.extend({
  number: z
    .string()
    .trim()
    .min(1, 'Enter the room number or name.')
    .max(30, 'Use at most 30 characters.'),
  type: z
    .string()
    .trim()
    .min(2, 'Enter at least 2 characters, e.g. Double.')
    .max(50, 'Use at most 50 characters.'),
});

export type RoomDetailsInput = z.input<typeof roomDetailsSchema>;
export type NewRoomInput = z.input<typeof newRoomSchema>;

/** Body for PATCH .../rooms/:roomId (HTL-05) or the numbers of POST .../rooms (HTL-03). */
export function toRoomNumbers(
  values: z.output<typeof roomDetailsSchema>,
  currency: string,
) {
  return {
    beds: values.beds,
    maxOccupancy: values.maxOccupancy,
    priceMinor: toMinorUnits(values.price, currency),
  };
}

/** 12000 USD minor units -> "120.00", as the moderator would type it. */
export function toMajorText(minor: number, currency: string): string {
  const digits = minorDigits(currency);
  return (minor / 10 ** digits).toFixed(digits);
}

/** The API's range limit: a range covers at most 366 nights. */
export const MAX_RANGE_NIGHTS = 366;

export type RangeErrors = Partial<Record<'checkIn' | 'checkOut', string>>;

/**
 * A date range {from, to} as the room endpoints take it: `from` the first night, `to` the first night
 * not included, after today, at most 366 nights. (Keys follow DateRangeFields: checkIn/checkOut.)
 */
export function validateRange(
  range: { checkIn: string; checkOut: string },
  today: string,
): RangeErrors {
  const errors: RangeErrors = {};
  if (!isIsoDate(range.checkIn)) errors.checkIn = 'Choose the first night.';
  if (!isIsoDate(range.checkOut)) errors.checkOut = 'Choose the end date.';
  if (Object.keys(errors).length) return errors;
  const nights = nightsBetween(range.checkIn, range.checkOut);
  if (nights < 1) errors.checkOut = 'The end must be after the first night.';
  else if (range.checkOut <= today)
    errors.checkOut = 'The range must end after today.';
  else if (nights > MAX_RANGE_NIGHTS)
    errors.checkOut = `A range covers at most ${MAX_RANGE_NIGHTS} nights.`;
  return errors;
}

/** The {from, to} body item for a validated range. */
export function toRange(range: { checkIn: string; checkOut: string }) {
  return { from: range.checkIn, to: range.checkOut };
}

/** A sensible starting range: the next 30 nights from today. */
export function defaultRange(today: string) {
  return { checkIn: today, checkOut: addDays(today, 30) };
}

/** A bookable range as the API stores it: `from` the first night, `to` the first night not included. */
export type BookableRange = { from: string; to: string };

/**
 * The ranges worth showing and sending back, earliest first. A range that ended on or before today
 * no longer matters, and the API refuses to take one in a new list (HTL-05), so it is left out.
 */
export function upcomingRanges(
  ranges: readonly BookableRange[],
  today: string,
): BookableRange[] {
  return ranges
    .filter((r) => r.to > today)
    .map((r) => ({ from: r.from, to: r.to }))
    .sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0));
}

/**
 * HTL-04 / HTL-05: ranges may touch but not overlap. The message for the range at `index` when it
 * overlaps another one in the list, else null. The API repeats this check (GEN-13).
 */
export function overlapProblem(
  ranges: readonly BookableRange[],
  index: number,
): string | null {
  const mine = ranges[index];
  const other = ranges.find(
    (r, i) => i !== index && r.from < mine.to && mine.from < r.to,
  );
  return other
    ? `These dates overlap ${other.from} to ${other.to}. Ranges can touch but not overlap.`
    : null;
}

export type RoomDetailsValues = z.output<typeof roomDetailsSchema>;
export type NewRoomValues = z.output<typeof newRoomSchema>;
