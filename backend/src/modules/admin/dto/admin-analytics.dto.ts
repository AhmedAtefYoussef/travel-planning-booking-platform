import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional } from 'class-validator';
import { ProviderType } from '../../../common/auth/auth.types';
import { IsCalendarDate } from '../../hotels';
import { PROVIDER_KINDS, type ProviderKind } from '../provider-kind.pipe';

/** The longest period one request may cover, both ends included. */
export const ANALYTICS_MAX_DAYS = 366;
/** The period used when `from` and `to` are both left out: today and the 29 days before it. */
export const ANALYTICS_DEFAULT_DAYS = 30;

const lower = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

/**
 * BON-01: the period and provider type of the admin analytics. The period is on the payment capture
 * date (Payment.paidAt, UTC calendar days, both ends included).
 */
export class AdminAnalyticsQueryDto {
  @ApiPropertyOptional({
    example: '2028-06-01',
    description:
      'First day of the period (YYYY-MM-DD, UTC). With neither from nor to: the last 30 days up to today. With only to: the 30 days that end on it',
  })
  @IsOptional()
  @IsCalendarDate()
  from?: string;

  @ApiPropertyOptional({
    example: '2028-06-30',
    description:
      'Last day of the period (YYYY-MM-DD, UTC), not before from; the period is at most 366 days. With only from: up to today',
  })
  @IsOptional()
  @IsCalendarDate()
  to?: string;

  @ApiPropertyOptional({
    enum: PROVIDER_KINDS,
    example: 'airline',
    description: 'Airlines or hotels only; both when left out',
  })
  @IsOptional()
  @Transform(lower)
  @IsIn(PROVIDER_KINDS, {
    message: `type must be one of ${PROVIDER_KINDS.join(', ')}`,
  })
  type?: ProviderKind;
}

export class AnalyticsPeriodDto {
  @ApiProperty({ example: '2028-06-01' }) from!: string;
  @ApiProperty({ example: '2028-06-30' }) to!: string;
}

export class AnalyticsTotalsDto {
  @ApiProperty({ example: 42, description: 'Confirmed and completed bookings' })
  bookingsCount!: number;
  @ApiProperty({ example: 3, description: 'Cancelled bookings' })
  cancelledCount!: number;
  @ApiProperty({
    example: 4_200_000,
    description: 'Captured payments, minor units',
  })
  grossRevenueMinor!: number;
  @ApiProperty({
    example: 300_000,
    description: 'Refunds (pending and refunded) of those payments',
  })
  refundedMinor!: number;
  @ApiProperty({ example: 3_900_000, description: 'Gross minus refunded' })
  netRevenueMinor!: number;
}

/** BON-01: bookings and revenue of one provider over the period. */
export class ProviderAnalyticsDto extends AnalyticsTotalsDto {
  @ApiProperty({ example: '6730c5f1e4b0a1b2c3d4e5f6' }) providerId!: string;
  @ApiProperty({ example: 'EgyptAir' }) name!: string;
  @ApiProperty({ enum: Object.values(ProviderType) }) type!: ProviderType;
  @ApiProperty({ example: 'USD', description: 'PLATFORM_CURRENCY (PAY-04)' })
  currency!: string;
}

export class DailyAnalyticsDto {
  @ApiProperty({ example: '2028-06-14', description: 'UTC calendar day' })
  date!: string;
  @ApiProperty({ example: 5 }) bookings!: number;
  @ApiProperty({ example: 450_000 }) netRevenueMinor!: number;
}

export class AdminAnalyticsDto {
  @ApiProperty({ type: AnalyticsPeriodDto }) period!: AnalyticsPeriodDto;
  @ApiProperty({ enum: PROVIDER_KINDS, nullable: true, type: String })
  type!: ProviderKind | null;
  @ApiProperty({ example: 'USD' }) currency!: string;
  @ApiProperty({ type: AnalyticsTotalsDto }) totals!: AnalyticsTotalsDto;
  @ApiProperty({
    type: [ProviderAnalyticsDto],
    description: 'Highest net revenue first',
  })
  providers!: ProviderAnalyticsDto[];
  @ApiProperty({
    type: [DailyAnalyticsDto],
    description: 'One entry per day of the period, zero-filled, oldest first',
  })
  daily!: DailyAnalyticsDto[];
}
