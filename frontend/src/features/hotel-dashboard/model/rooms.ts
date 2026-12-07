/**
 * Rooms editor rules (HTL-03 to HTL-06), mirroring CreateRoomDto, UpdateRoomDto and the range DTOs so
 * the moderator sees problems before saving (GEN-16). The API stays the authority (GEN-13). Pure.
 */
import { z } from 'zod';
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

export type RoomDetailsValues = z.output<typeof roomDetailsSchema>;
export type NewRoomValues = z.output<typeof newRoomSchema>;
