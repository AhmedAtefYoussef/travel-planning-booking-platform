import { ApiProperty } from '@nestjs/swagger';
import { ProviderType } from '../../../common/auth/auth.types';
import { IsCalendarDate } from '../../hotels';

/**
 * BON-01: the period of the admin analytics. A booking counts in the period when its payment was
 * confirmed (PAY-01) on a day from `from` to `to`, both included, in UTC calendar days.
 */
export class AdminAnalyticsQueryDto {
  @ApiProperty({
    example: '2028-06-01',
    description: 'First day of the period (YYYY-MM-DD, UTC, included)',
  })
  @IsCalendarDate()
  from!: string;

  @ApiProperty({
    example: '2028-06-30',
    description:
      'Last day of the period (YYYY-MM-DD, UTC, included), not before from and at most 366 days after it',
  })
  @IsCalendarDate()
  to!: string;
}

/** BON-01: bookings and revenue of one provider (airline or hotel) in the period. */
export class ProviderAnalyticsDto {
  @ApiProperty({ enum: Object.values(ProviderType) }) type!: ProviderType;
  @ApiProperty() id!: string;
  @ApiProperty({ example: 'EgyptAir' }) name!: string;
  @ApiProperty({
    example: 12,
    description:
      'Bookings paid in the period (confirmed, completed or later cancelled)',
  })
  bookings!: number;
  @ApiProperty({
    example: 2,
    description: 'Of those, how many were cancelled afterwards',
  })
  cancelled!: number;
  @ApiProperty({
    example: 1380000,
    description: 'Amount paid, minor units of the platform currency (PAY-04)',
  })
  grossMinor!: number;
  @ApiProperty({
    example: 115000,
    description:
      'Refunded or being refunded (failed refunds excluded), minor units',
  })
  refundedMinor!: number;
  @ApiProperty({
    example: 1265000,
    description: 'Revenue: grossMinor minus refundedMinor, minor units',
  })
  netMinor!: number;
}

export class AnalyticsTotalsDto {
  @ApiProperty({ example: 30 }) bookings!: number;
  @ApiProperty({ example: 4 }) cancelled!: number;
  @ApiProperty({ example: 3450000 }) grossMinor!: number;
  @ApiProperty({ example: 230000 }) refundedMinor!: number;
  @ApiProperty({ example: 3220000 }) netMinor!: number;
}

/** BON-01: bookings and revenue per provider over the period, highest revenue first. */
export class AdminAnalyticsDto {
  @ApiProperty({ example: '2028-06-01' }) from!: string;
  @ApiProperty({ example: '2028-06-30' }) to!: string;
  @ApiProperty({ example: 'USD', description: 'Platform currency (PAY-04)' })
  currency!: string;
  @ApiProperty({ type: AnalyticsTotalsDto }) totals!: AnalyticsTotalsDto;
  @ApiProperty({
    type: [ProviderAnalyticsDto],
    description:
      'Every provider with at least one booking paid in the period, highest net revenue first',
  })
  providers!: ProviderAnalyticsDto[];
}
