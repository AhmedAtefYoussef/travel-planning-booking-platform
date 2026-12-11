import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination';
import { FavouriteType } from '../favourite-type';

/** GET /api/favourites: both kinds together, or one with `type`. */
export class FavouritesQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: FavouriteType })
  @IsOptional()
  @IsEnum(FavouriteType, { message: 'type must be HOTEL or ITINERARY' })
  type?: FavouriteType;
}

/** GET /api/favourites/ids */
export class FavouriteIdsQueryDto {
  @ApiPropertyOptional({ enum: FavouriteType })
  @IsOptional()
  @IsEnum(FavouriteType, { message: 'type must be HOTEL or ITINERARY' })
  type?: FavouriteType;
}

export class FavouriteStateDto {
  @ApiProperty({ enum: FavouriteType })
  type!: FavouriteType;

  @ApiProperty({ example: '6af0f1c2c77901aa9f228700' })
  targetId!: string;

  @ApiProperty({
    example: true,
    description: 'true after PUT, false after DELETE',
  })
  favourited!: boolean;
}

export class FavouriteIdsDto {
  @ApiProperty({
    type: [String],
    description: 'Target ids the caller saved (of the asked type, or both)',
  })
  ids!: string[];
}

export class FavouriteHotelDto {
  @ApiProperty({ example: '6af0f1c2c77901aa9f228700' })
  id!: string;

  @ApiProperty({ example: 'Nile View Hotel' })
  name!: string;

  @ApiProperty({ example: 'cairo' })
  cityId!: string;

  @ApiProperty({ example: 'EG' })
  countryCode!: string;

  @ApiPropertyOptional({ example: 4 })
  starClass?: number;

  @ApiProperty({ example: 4.5 })
  ratingAvg!: number;

  @ApiProperty({ example: 12 })
  ratingCount!: number;

  @ApiProperty({ type: String, nullable: true, description: 'First photo' })
  photo!: string | null;
}

export class FavouriteAuthorDto {
  @ApiProperty({ example: '6af0f1c2c77901aa9f228701' })
  id!: string;

  @ApiProperty({ example: 'Sara Ali' })
  name!: string;
}

export class FavouriteItineraryDto {
  @ApiProperty({ example: '6af0f1c2c77901aa9f228702' })
  id!: string;

  @ApiProperty({ example: 'A week in Egypt' })
  title!: string;

  @ApiProperty({ type: [String], example: ['EG'] })
  countries!: string[];

  @ApiProperty({ example: '2027-06-01' })
  startDate!: string;

  @ApiProperty({ example: 7, description: 'Number of days' })
  days!: number;

  @ApiProperty({ type: FavouriteAuthorDto })
  author!: FavouriteAuthorDto;
}

/** One saved target with a compact summary; the summary of the other kind is null. */
export class FavouriteItemDto {
  @ApiProperty({ enum: FavouriteType })
  type!: FavouriteType;

  @ApiProperty({ example: '6af0f1c2c77901aa9f228700' })
  targetId!: string;

  @ApiProperty({ description: 'When the caller saved it' })
  createdAt!: Date;

  @ApiProperty({ type: FavouriteHotelDto, nullable: true })
  hotel!: FavouriteHotelDto | null;

  @ApiProperty({ type: FavouriteItineraryDto, nullable: true })
  itinerary!: FavouriteItineraryDto | null;
}
