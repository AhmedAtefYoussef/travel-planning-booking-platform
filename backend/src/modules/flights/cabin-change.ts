import type { UpdateCabinDto } from './dto/cabin.dto';

/** Cabin edit rules (FLT-04, FLT-05) kept pure so they are unit-testable. */

/** The conditional cabin update: `elem` guards the cabin as we read it, `update` is the write. */
export interface CabinChange {
  elem: Record<string, unknown>;
  update: { $set: Record<string, number>; $inc?: Record<string, number> };
}

/**
 * FLT-04/FLT-05: builds the positional update for one cabin. Seats booked or held are
 * totalSeats - seatsAvailable (ADR-0002), so a new total moves seatsAvailable by the same delta, and
 * the guard requires the total we read plus enough free seats to absorb a reduction.
 */
export function buildCabinChange(
  dto: UpdateCabinDto,
  cabin: { _id: unknown; totalSeats: number },
): CabinChange {
  const set: Record<string, number> = {};
  if (dto.priceMinor != null) set['cabins.$.priceMinor'] = dto.priceMinor;
  if (dto.freeBags != null) set['cabins.$.freeBags'] = dto.freeBags;
  if (dto.maxKgPerBag != null) set['cabins.$.maxKgPerBag'] = dto.maxKgPerBag;

  const elem: Record<string, unknown> = { _id: cabin._id };
  const update: CabinChange['update'] = { $set: set };
  if (dto.totalSeats != null && dto.totalSeats !== cabin.totalSeats) {
    const delta = dto.totalSeats - cabin.totalSeats;
    // Same total as we read, and enough free seats left to absorb a reduction.
    elem.totalSeats = cabin.totalSeats;
    elem.seatsAvailable = { $gte: Math.max(0, -delta) };
    set['cabins.$.totalSeats'] = dto.totalSeats;
    update.$inc = { 'cabins.$.seatsAvailable': delta };
  }
  return { elem, update };
}
