/**
 * Pure rules of a hotel reservation request and its confirmation (no I/O): occupancy, duplicate rooms,
 * the check-in date and why a confirmation is refused.
 *
 * Requirements: HTL-16 (guests per room), HTL-18 (10-minute hold, GEN-11 status machine), HTL-20/21
 * (reservation summary), GEN-06 (the check-in date is a date at the hotel).
 */
import { HttpStatus } from '@nestjs/common';
import { BookingStatus } from '../../common/contracts';
import {
  AppException,
  type FieldError,
} from '../../common/errors/app.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import type { HotelReservation } from './schemas/hotel-reservation.schema';

/** HTL-16: a room needs at least one guest and no more than it sleeps. */
export function occupancyError(
  r: { adults: number; childrenAges?: number[] },
  i: number,
  number: string,
  maxOccupancy: number,
): FieldError[] {
  const guests = r.adults + (r.childrenAges?.length ?? 0);
  if (guests === 0) {
    return [
      { field: `rooms[${i}]`, message: 'Each room needs at least one guest' },
    ];
  }
  if (guests > maxOccupancy) {
    return [
      {
        field: `rooms[${i}]`,
        message: `Room ${number} sleeps at most ${maxOccupancy}; ${guests} guests were assigned`,
      },
    ];
  }
  return [];
}

/** Each room may be listed once; the error names the position it first appeared at. */
function duplicateRoomError(
  roomId: string,
  i: number,
  seen: Map<string, number>,
): FieldError[] {
  const first = seen.get(roomId);
  if (first === undefined) {
    seen.set(roomId, i);
    return [];
  }
  return [
    {
      field: `rooms[${i}].roomId`,
      message: `This room is already rooms[${first}]; each room is listed once`,
    },
  ];
}

/**
 * HTL-16: every input problem of a reservation request, reported at once: check-in before today at the
 * hotel, a room listed twice, a room over or under occupied, and no adult at all.
 */
export function requestErrors(
  dto: {
    checkIn: string;
    rooms: { roomId: string; adults: number; childrenAges?: number[] }[];
  },
  stayRooms: readonly { number: string; maxOccupancy: number }[],
  today: string,
): FieldError[] {
  const errors: FieldError[] = [];
  if (dto.checkIn < today) {
    errors.push({
      field: 'checkIn',
      message: `checkIn cannot be before today (${today} at the hotel)`,
    });
  }
  const seen = new Map<string, number>();
  dto.rooms.forEach((r, i) => {
    errors.push(
      ...duplicateRoomError(r.roomId, i, seen),
      ...occupancyError(r, i, stayRooms[i].number, stayRooms[i].maxOccupancy),
    );
  });
  if (dto.rooms.every((r) => r.adults === 0)) {
    errors.push({
      field: 'rooms',
      message: 'A reservation needs at least one adult',
    });
  }
  return errors;
}

/**
 * Why a reservation could not be confirmed: HOLD_EXPIRED when the 10 minutes ran out (HTL-18),
 * otherwise INVALID_STATE_TRANSITION (GEN-11).
 */
export function confirmRefusal(
  current: Pick<HotelReservation, 'status' | 'holdExpiresAt'>,
  paidAt: Date,
): AppException {
  const holdOver =
    current.status === BookingStatus.Expired ||
    (current.status === BookingStatus.PendingPayment &&
      current.holdExpiresAt <= paidAt);
  return new AppException(
    HttpStatus.CONFLICT,
    holdOver ? ErrorCode.HOLD_EXPIRED : ErrorCode.INVALID_STATE_TRANSITION,
    holdOver
      ? 'The 10-minute hold on this reservation has expired'
      : `This reservation is ${current.status} and cannot be confirmed`,
  );
}
