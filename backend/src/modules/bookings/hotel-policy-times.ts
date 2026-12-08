import { HttpStatus } from '@nestjs/common';
import { AppException } from '../../common/errors/app.exception';
import { ErrorCode } from '../../common/errors/error-codes';

/**
 * PAY-02 / HTL-09: a hotel reservation can only be shown and accepted with the hotel's check-in and
 * check-out times, so a hotel that has not set both cannot be booked or have its policies accepted.
 */
export function assertHotelTimesSet(hotel: {
  checkInTime: string | null;
  checkOutTime: string | null;
}): void {
  if (!hotel.checkInTime || !hotel.checkOutTime) {
    throw new AppException(
      HttpStatus.CONFLICT,
      ErrorCode.HOTEL_POLICIES_INCOMPLETE,
      'This hotel has not set its check-in and check-out times yet, so it cannot be booked',
    );
  }
}
