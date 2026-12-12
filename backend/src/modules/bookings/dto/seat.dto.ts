import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsInt, IsString, Matches, Max, Min } from 'class-validator';

/** FLT-28: choose (or change) one passenger's seat on one segment of a booking. */
export class SelectSeatDto {
  @ApiProperty({
    example: 0,
    description: 'Which segment: 0 outbound, 1 return of a round trip',
  })
  @IsInt()
  @Min(0)
  @Max(1)
  segmentIndex!: number;

  @ApiProperty({
    example: 0,
    description: 'Position of the passenger in the booking, from 0',
  })
  @IsInt()
  @Min(0)
  @Max(8)
  passengerIndex!: number;

  @ApiProperty({ example: '12C', description: 'Seat label: row number + A-F' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @Matches(/^[0-9]{1,4}[A-F]$/, { message: 'seat must look like 12C' })
  seat!: string;
}

export class SeatSelectionDto {
  @ApiProperty({ example: 0 })
  passengerIndex!: number;

  @ApiProperty({ example: '12C' })
  seat!: string;
}

/** FLT-28: the seat map of one segment: every seat, which are taken, and the caller's own picks. */
export class SeatMapDto {
  @ApiProperty({ example: 0 })
  segmentIndex!: number;

  @ApiProperty({ example: 'ECONOMY' })
  cabinClass!: string;

  @ApiProperty({ example: 180 })
  totalSeats!: number;

  @ApiProperty({ type: [String], description: 'Seats nobody holds' })
  available!: string[];

  @ApiProperty({
    type: [String],
    description: 'Seats held by other bookings (not yours)',
  })
  taken!: string[];

  @ApiProperty({ type: [SeatSelectionDto] })
  mine!: SeatSelectionDto[];
}
