import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsMongoId,
  IsOptional,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination';
import { FavouriteType } from '../schemas/favourite.schema';

/** How many ids one "which of these are saved?" call may ask about (a search page shows 10). */
export const SAVED_IDS_MAX = 50;

const upper = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.toUpperCase() : value;

/** "a,b,c" (or a repeated parameter) becomes a list of trimmed, non-empty ids. */
const idList = ({ value }: { value: unknown }): unknown => {
  if (value === undefined) return value;
  const values: unknown[] = Array.isArray(value) ? value : [value];
  return values
    .flatMap((v): unknown[] => (typeof v === 'string' ? v.split(',') : [v]))
    .map((p): unknown => (typeof p === 'string' ? p.trim() : p))
    .filter((p) => p !== '');
};

const TYPE_MESSAGE = `type must be one of ${Object.values(FavouriteType).join(', ')}`;

/** BON-02 list: page only (fixed size 10, GEN-05) and an optional type filter. */
export class ListFavouritesQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    enum: Object.values(FavouriteType),
    example: FavouriteType.Hotel,
    description: 'HOTEL or ITINERARY; omit for both',
  })
  @IsOptional()
  @Transform(upper)
  @IsEnum(FavouriteType, { message: TYPE_MESSAGE })
  type?: FavouriteType;
}

/** BON-02 heart state for a page of results: which of these ids has the caller saved? */
export class SavedFavouritesQueryDto {
  @ApiProperty({
    enum: Object.values(FavouriteType),
    example: FavouriteType.Hotel,
  })
  @Transform(upper)
  @IsEnum(FavouriteType, { message: TYPE_MESSAGE })
  type!: FavouriteType;

  @ApiProperty({
    type: String,
    example: '6af0eaaec77901aa9f228660,6af0eaaec77901aa9f228661',
    description: `Comma-separated hotel or itinerary ids, 1 to ${SAVED_IDS_MAX}`,
  })
  @Transform(idList)
  @IsArray({ message: 'ids must be a comma-separated list of ids' })
  @ArrayMinSize(1, { message: 'ids must contain at least one id' })
  @ArrayMaxSize(SAVED_IDS_MAX, {
    message: `ids must contain at most ${SAVED_IDS_MAX} ids`,
  })
  @IsMongoId({ each: true, message: 'each id must be a 24-character hex id' })
  ids!: string[];
}
