import { applyDecorators } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsMongoId,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
  ValidateBy,
  type ValidationArguments,
} from 'class-validator';
import { Omittable } from '../../../common/validation';
import type { SummaryCategory } from '../budget-rules';
import { BudgetCategory } from '../schemas/budget-entry.schema';
import { TransportMode } from '../schemas/transport-cost.schema';

/** Largest amount accepted, in minor units (well inside the 2^53 safe-integer range). */
export const MAX_AMOUNT_MINOR = 1_000_000_000_000;

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
const upper = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;

/**
 * ITN-14 / ITN-16: a non-negative whole number of minor units up to MAX_AMOUNT_MINOR. One validator
 * with one message per invalid value (GEN-02): stacked IsWholeNumber/Min/Max all fired for `null`.
 */
const AmountRules = () =>
  ValidateBy({
    name: 'isAmountMinor',
    validator: {
      validate: (value: unknown) =>
        typeof value === 'number' &&
        Number.isSafeInteger(value) &&
        value >= 0 &&
        value <= MAX_AMOUNT_MINOR,
      defaultMessage: (args?: ValidationArguments) => {
        const value: unknown = args?.value;
        if (typeof value !== 'number' || !Number.isSafeInteger(value)) {
          return 'amountMinor must be a whole number of minor units';
        }
        if (value < 0) return 'amountMinor must not be negative';
        return `amountMinor must not be greater than ${MAX_AMOUNT_MINOR}`;
      },
    },
  });
const CurrencyRules = () =>
  applyDecorators(
    Transform(upper),
    IsString(),
    Matches(/^[A-Z]{3}$/, {
      message: 'currency must be a 3-letter ISO 4217 code',
    }),
  );
const CityRules = () =>
  applyDecorators(Transform(trim), IsString(), Length(1, 64));

const AMOUNT_DESCRIPTION =
  'Non-negative whole number in minor units of `currency` (e.g. 2550 = 25.50 EUR; JPY has no minor unit).';
const CURRENCY_DESCRIPTION =
  'A supported currency code (GET /api/currencies), e.g. EGP, EUR, USD.';

/** ITN-14: add a budget entry to a day. */
export class CreateBudgetEntryDto {
  @ApiProperty({ enum: BudgetCategory, example: BudgetCategory.Food })
  @IsEnum(BudgetCategory, {
    message: `category must be one of ${Object.values(BudgetCategory).join(', ')}`,
  })
  category!: BudgetCategory;

  @ApiProperty({ example: 2550, minimum: 0, description: AMOUNT_DESCRIPTION })
  @AmountRules()
  amountMinor!: number;

  @ApiProperty({ example: 'EGP', description: CURRENCY_DESCRIPTION })
  @CurrencyRules()
  currency!: string;

  @ApiPropertyOptional({ example: 'Dinner at Abou El Sid', maxLength: 200 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  note?: string;
}

/** ITN-14: edit any subset of a budget entry. */
export class UpdateBudgetEntryDto {
  @ApiPropertyOptional({ enum: BudgetCategory })
  @Omittable()
  @IsEnum(BudgetCategory, {
    message: `category must be one of ${Object.values(BudgetCategory).join(', ')}`,
  })
  category?: BudgetCategory;

  @ApiPropertyOptional({ example: 3000, description: AMOUNT_DESCRIPTION })
  @Omittable()
  @AmountRules()
  amountMinor?: number;

  @ApiPropertyOptional({ example: 'EUR', description: CURRENCY_DESCRIPTION })
  @Omittable()
  @CurrencyRules()
  currency?: string;

  @ApiPropertyOptional({ maxLength: 200 })
  @Omittable()
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  note?: string;
}

/** ITN-16: add an intercity transport cost. */
export class CreateTransportCostDto {
  @ApiProperty({
    example: '6af0f1c2c77901aa9f228800',
    description: 'The itinerary day (days[]._id) the trip happens on',
  })
  @IsMongoId({ message: 'dayId must be a day id of this itinerary' })
  dayId!: string;

  @ApiProperty({ enum: TransportMode, example: TransportMode.Train })
  @IsEnum(TransportMode, {
    message: `mode must be one of ${Object.values(TransportMode).join(', ')}`,
  })
  mode!: TransportMode;

  @ApiProperty({
    example: 'cairo',
    description: 'City id from the reference data (GET /api/cities)',
  })
  @CityRules()
  fromCityId!: string;

  @ApiProperty({
    example: 'alexandria',
    description: 'City id; differs from fromCityId',
  })
  @CityRules()
  toCityId!: string;

  @ApiProperty({ example: 15000, minimum: 0, description: AMOUNT_DESCRIPTION })
  @AmountRules()
  amountMinor!: number;

  @ApiProperty({ example: 'EGP', description: CURRENCY_DESCRIPTION })
  @CurrencyRules()
  currency!: string;
}

/** ITN-16: edit any subset of a transport cost. */
export class UpdateTransportCostDto {
  @ApiPropertyOptional({ example: '6af0f1c2c77901aa9f228801' })
  @Omittable()
  @IsMongoId({ message: 'dayId must be a day id of this itinerary' })
  dayId?: string;

  @ApiPropertyOptional({ enum: TransportMode })
  @Omittable()
  @IsEnum(TransportMode, {
    message: `mode must be one of ${Object.values(TransportMode).join(', ')}`,
  })
  mode?: TransportMode;

  @ApiPropertyOptional({ example: 'cairo' })
  @Omittable()
  @CityRules()
  fromCityId?: string;

  @ApiPropertyOptional({ example: 'luxor' })
  @Omittable()
  @CityRules()
  toCityId?: string;

  @ApiPropertyOptional({ example: 20000, description: AMOUNT_DESCRIPTION })
  @Omittable()
  @AmountRules()
  amountMinor?: number;

  @ApiPropertyOptional({ example: 'EGP', description: CURRENCY_DESCRIPTION })
  @Omittable()
  @CurrencyRules()
  currency?: string;
}

/** ITN-18: the display currency of the summary. */
export class BudgetSummaryQueryDto {
  @ApiPropertyOptional({
    example: 'EUR',
    description:
      "Convert to this currency instead of the caller's preferred currency (ACC-09), which defaults to the platform currency.",
  })
  @IsOptional()
  @CurrencyRules()
  currency?: string;
}

export class BudgetEntryDto {
  @ApiProperty({ example: '6af0f1c2c77901aa9f228900' })
  id!: string;

  @ApiProperty({ example: '6af0f1c2c77901aa9f228700' })
  itineraryId!: string;

  @ApiProperty({ example: '6af0f1c2c77901aa9f228800' })
  dayId!: string;

  @ApiProperty({ enum: BudgetCategory })
  category!: BudgetCategory;

  @ApiProperty({ example: 2550 })
  amountMinor!: number;

  @ApiProperty({ example: 'EGP' })
  currency!: string;

  @ApiProperty({ example: 'Dinner at Abou El Sid' })
  note!: string;

  @ApiProperty({
    type: String,
    nullable: true,
    example: null,
    description:
      'ITN-27: the hotel reservation this entry was linked from (amount and currency read-only), or null',
  })
  bookingId!: string | null;
}

export class TransportCostDto {
  @ApiProperty({ example: '6af0f1c2c77901aa9f228910' })
  id!: string;

  @ApiProperty({ example: '6af0f1c2c77901aa9f228700' })
  itineraryId!: string;

  @ApiProperty({ example: '6af0f1c2c77901aa9f228800' })
  dayId!: string;

  @ApiProperty({ enum: TransportMode })
  mode!: TransportMode;

  @ApiProperty({ example: 'cairo' })
  fromCityId!: string;

  @ApiProperty({ example: 'alexandria' })
  toCityId!: string;

  @ApiProperty({ example: 15000 })
  amountMinor!: number;

  @ApiProperty({ example: 'EGP' })
  currency!: string;

  @ApiProperty({
    type: String,
    nullable: true,
    example: null,
    description:
      'ITN-27: the flight booking this cost was linked from (amount and currency read-only), or null',
  })
  bookingId!: string | null;
}

export class CategoryTotalsDto {
  @ApiProperty({ example: 5100 }) FOOD!: number;
  @ApiProperty({ example: 120000 }) ACCOMMODATION!: number;
  @ApiProperty({ example: 800 }) IN_CITY_TRANSPORT!: number;
  @ApiProperty({
    example: 3000,
    description: 'Activities budget entries plus activity costs (ITN-10)',
  })
  ACTIVITIES!: number;
  @ApiProperty({
    example: 15000,
    description: 'Intercity transport costs (ITN-16)',
  })
  INTERCITY_TRANSPORT!: number;
}

export class DayTotalDto {
  @ApiProperty({ example: '6af0f1c2c77901aa9f228800' })
  dayId!: string;

  @ApiProperty({ example: 1 })
  order!: number;

  @ApiProperty({
    example: '2027-03-01',
    description: 'startDate + (order - 1)',
  })
  date!: string;

  @ApiProperty({ example: 'cairo' })
  cityId!: string;

  @ApiProperty({ type: CategoryTotalsDto })
  byCategory!: Record<SummaryCategory, number>;

  @ApiProperty({ example: 143900 })
  totalMinor!: number;
}

/** ITN-09 / ITN-18: one run of consecutive days in the same city, totalled in the summary currency. */
export class CityGroupTotalDto {
  @ApiProperty({ example: 'cairo' })
  cityId!: string;

  @ApiProperty({ example: 1, description: 'Day number of the first day' })
  fromDay!: number;

  @ApiProperty({ example: 3, description: 'Day number of the last day' })
  toDay!: number;

  @ApiProperty({ example: 3 })
  dayCount!: number;

  @ApiProperty({ example: '2027-03-01' })
  fromDate!: string;

  @ApiProperty({ example: '2027-03-03' })
  toDate!: string;

  @ApiProperty({ type: CategoryTotalsDto })
  byCategory!: Record<SummaryCategory, number>;

  @ApiProperty({
    example: 143900,
    description:
      'Sum of the converted day totals of the group (no extra exchange-rate lookups)',
  })
  totalMinor!: number;
}

export class RateUsedDto {
  @ApiProperty({ example: 'EGP' })
  from!: string;

  @ApiProperty({ example: 0.0192 })
  rate!: number;

  @ApiProperty({ example: '2026-11-16' })
  rateDate!: string;
}

/** ITN-14 / ITN-18: the itinerary's budget, converted to one currency. */
export class BudgetSummaryDto {
  @ApiProperty({ example: '6af0f1c2c77901aa9f228700' })
  itineraryId!: string;

  @ApiProperty({
    example: 'EUR',
    description: 'All amounts below are minor units of this currency',
  })
  currency!: string;

  @ApiProperty({ example: 143900 })
  totalMinor!: number;

  @ApiProperty({ type: CategoryTotalsDto })
  byCategory!: Record<SummaryCategory, number>;

  @ApiProperty({ type: [DayTotalDto] })
  byDay!: DayTotalDto[];

  @ApiProperty({
    type: [CityGroupTotalDto],
    description:
      'One entry per run of consecutive days in the same city (ITN-09), in day order',
  })
  byCityGroup!: CityGroupTotalDto[];

  @ApiProperty({
    type: String,
    nullable: true,
    example: '2026-11-16',
    description:
      'The day of the exchange rates used (the oldest one when several were used); null when nothing needed converting',
  })
  rateDate!: string | null;

  @ApiProperty({ type: [RateUsedDto] })
  rates!: RateUsedDto[];
}

/** ITN-27: the kinds of booking that can be linked to an itinerary day. */
export enum LinkedBookingType {
  Flight = 'FLIGHT',
  Hotel = 'HOTEL',
}

/** ITN-27: link one of the user's confirmed bookings to a day of their itinerary. */
export class LinkBookingDto {
  @ApiProperty({ enum: LinkedBookingType, example: LinkedBookingType.Hotel })
  @IsEnum(LinkedBookingType, {
    message: `type must be one of ${Object.values(LinkedBookingType).join(', ')}`,
  })
  type!: LinkedBookingType;

  @ApiProperty({
    example: '6af0f1c2c77901aa9f228a00',
    description:
      'A Confirmed or Completed flight booking or hotel reservation of the caller (GET /api/flight-bookings, GET /api/hotel-bookings)',
  })
  @IsMongoId({ message: 'bookingId must be a booking id' })
  bookingId!: string;

  @ApiProperty({
    example: '6af0f1c2c77901aa9f228800',
    description:
      'The itinerary day (days[]._id): the flight day, or the first night of the stay',
  })
  @IsMongoId({ message: 'dayId must be a day id of this itinerary' })
  dayId!: string;
}

/**
 * ITN-27: the budget row a linked booking became. A flight is an intercity transport cost (ITN-16),
 * a hotel stay an accommodation budget entry (ITN-14), so the budget summary (ITN-18) counts it.
 */
export class LinkedBookingDto {
  @ApiProperty({ enum: LinkedBookingType })
  type!: LinkedBookingType;

  @ApiProperty({ example: '6af0f1c2c77901aa9f228a00' })
  bookingId!: string;

  @ApiProperty({
    type: () => TransportCostDto,
    nullable: true,
    description: 'Set for a flight booking',
  })
  transportCost!: TransportCostDto | null;

  @ApiProperty({
    type: () => BudgetEntryDto,
    nullable: true,
    description: 'Set for a hotel reservation',
  })
  budgetEntry!: BudgetEntryDto | null;
}
