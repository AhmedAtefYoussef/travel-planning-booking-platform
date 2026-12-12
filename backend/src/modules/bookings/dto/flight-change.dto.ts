import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsMongoId, IsOptional, Max, Min } from 'class-validator';
import { BookingStatus } from '../../../common/contracts';
import { IsWholeNumber } from '../../../common/validation';

/** FLT-27 (bonus): move one segment of a Confirmed booking to another flight on the same route and cabin. */
export class ChangeFlightDto {
  @ApiPropertyOptional({
    example: 0,
    description:
      'Which segment moves: 0 outbound (default), 1 return of a round trip',
  })
  @IsOptional()
  @IsWholeNumber('segmentIndex must be 0 or 1')
  @Min(0)
  @Max(1)
  segmentIndex?: number;

  @ApiProperty({
    description: 'The flight to move to (same route and airline)',
  })
  @IsMongoId()
  flightId!: string;

  @ApiProperty({
    description: 'Its cabin: the same cabin class as the booked one',
  })
  @IsMongoId()
  cabinId!: string;
}

/** What the change did and what is still to do. */
export class FlightChangeDto {
  @ApiProperty({
    description:
      'Pay a higher fare with POST /api/payments {bookingType: FLIGHT_CHANGE, bookingId: this id}',
  })
  id!: string;
  @ApiProperty() bookingId!: string;
  @ApiProperty({
    enum: Object.values(BookingStatus),
    description:
      'CONFIRMED: swapped in. PENDING_PAYMENT: the higher fare must be paid within 10 minutes. EXPIRED: not paid in time.',
  })
  status!: BookingStatus;
  @ApiProperty() segmentIndex!: number;
  @ApiProperty() fromFlightNumber!: string;
  @ApiProperty() toFlightNumber!: string;
  @ApiProperty({
    example: 12000,
    description:
      'New fare minus old fare, minor units: above 0 is paid, below 0 is refunded',
  })
  differenceMinor!: number;
  @ApiProperty({ description: 'The booking total once the change is in' })
  newTotalMinor!: number;
  @ApiProperty({ example: 'USD' }) currency!: string;
  @ApiProperty({
    nullable: true,
    type: Date,
    description: 'Payment deadline while PENDING_PAYMENT',
  })
  holdExpiresAt!: Date | null;
  @ApiProperty({
    nullable: true,
    description: 'The refund of a lower fare (PAY-03), when there is one',
    type: String,
  })
  refundId!: string | null;
}
