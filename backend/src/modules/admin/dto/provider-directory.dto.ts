import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { ProviderType } from '../../../common/auth/auth.types';
import { PaginationQueryDto } from '../../../common/pagination/pagination';
import { PROVIDER_KINDS, type ProviderKind } from '../provider-kind.pipe';

export const PROVIDER_QUERY_MAX = 100;
export const PROVIDER_STATUSES = ['ACTIVE', 'INACTIVE'] as const;
export type ProviderListStatus = (typeof PROVIDER_STATUSES)[number];

const lower = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;
const upper = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;
const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/** ACC-15, ACC-13: filters of the admin provider list. Every filter is optional and they combine (AND). */
export class ProviderListQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    enum: PROVIDER_KINDS,
    example: 'airline',
    description:
      'Airlines or hotels only, spelled as in /api/admin/providers/{type}/{id}/deactivate (case-insensitive); both when left out',
  })
  @IsOptional()
  @Transform(lower)
  @IsIn(PROVIDER_KINDS, {
    message: `type must be one of ${PROVIDER_KINDS.join(', ')}`,
  })
  type?: ProviderKind;

  @ApiPropertyOptional({
    example: 'egypt',
    maxLength: PROVIDER_QUERY_MAX,
    description:
      'Case-insensitive part of the name, or of the airline code (1-100 characters, trimmed; taken literally, no wildcards)',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(PROVIDER_QUERY_MAX)
  q?: string;

  @ApiPropertyOptional({
    enum: PROVIDER_STATUSES,
    example: 'INACTIVE',
    description:
      'ACTIVE: bookable providers. INACTIVE: deactivated ones (ACC-15). Both when left out',
  })
  @IsOptional()
  @Transform(upper)
  @IsIn(PROVIDER_STATUSES, {
    message: `status must be one of ${PROVIDER_STATUSES.join(', ')}`,
  })
  status?: ProviderListStatus;
}

/** ACC-15, ACC-13: one airline or hotel in the admin provider list. */
export class ProviderListItemDto {
  @ApiProperty({
    example: '6730c5f1e4b0a1b2c3d4e5aa',
    description: 'Pass it as providerId when creating a moderator (ACC-13)',
  })
  id!: string;

  @ApiProperty({ enum: ProviderType, example: ProviderType.Airline })
  type!: ProviderType;

  @ApiProperty({ example: 'EgyptAir' })
  name!: string;

  @ApiProperty({
    nullable: true,
    type: String,
    example: 'MS',
    description: 'Airline IATA code; null for a hotel',
  })
  code!: string | null;

  @ApiProperty({
    nullable: true,
    type: String,
    example: null,
    description: 'City of the hotel; null for an airline',
  })
  cityId!: string | null;

  @ApiProperty({
    example: true,
    description:
      'false: deactivated (hidden from search, refuses new bookings, ACC-15)',
  })
  isActive!: boolean;
}
