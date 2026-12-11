import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { FavouriteType } from '../schemas/favourite.schema';

/** What the list shows of a saved hotel (read live from HTL-11 data). */
export class FavouriteHotelDto {
  @ApiProperty({ example: 'Nile View Hotel' })
  name!: string;

  @ApiProperty({ example: '1' })
  cityId!: string;

  @ApiPropertyOptional({
    example: 'Cairo',
    description: 'City name from the reference data; absent if unknown',
  })
  cityName?: string;

  @ApiProperty({ example: 'EG' })
  countryCode!: string;

  @ApiPropertyOptional({ example: 4, minimum: 1, maximum: 5 })
  starClass?: number;

  @ApiProperty({
    type: Number,
    nullable: true,
    example: 4.5,
    description: 'Average review rating; null with no reviews yet',
  })
  averageRating!: number | null;

  @ApiPropertyOptional({
    example: '/uploads/hotels/6af0.jpg',
    description: 'First photo, if the hotel has one',
  })
  photo?: string;
}

/** What the list shows of a saved public itinerary (read live from ITN-21 data). */
export class FavouriteItineraryDto {
  @ApiProperty({ example: 'Ten days in Egypt' })
  title!: string;

  @ApiProperty({ example: '2027-03-01', description: 'Calendar date' })
  startDate!: string;

  @ApiProperty({ example: 10, description: 'Number of days' })
  days!: number;

  @ApiProperty({ type: [String], example: ['EG'] })
  countries!: string[];
}

/** One saved item of the caller (BON-02). */
export class FavouriteDto {
  @ApiProperty({ example: '6af0f1c2c77901aa9f228900' })
  id!: string;

  @ApiProperty({
    enum: Object.values(FavouriteType),
    example: FavouriteType.Hotel,
  })
  type!: FavouriteType;

  @ApiProperty({
    example: '6af0eaaec77901aa9f228660',
    description: 'The hotel id or the itinerary id',
  })
  targetId!: string;

  @ApiProperty({ example: '2026-12-11T10:15:30.000Z' })
  savedAt!: Date;

  @ApiProperty({
    example: true,
    description:
      'false when the hotel was deactivated or deleted, or the itinerary is no longer public (made private, hidden by an admin, deleted, or its author deactivated). Its details are then left out; the user can still remove it.',
  })
  available!: boolean;

  @ApiPropertyOptional({
    type: FavouriteHotelDto,
    description: 'Only for an available hotel',
  })
  hotel?: FavouriteHotelDto;

  @ApiPropertyOptional({
    type: FavouriteItineraryDto,
    description: 'Only for an available itinerary',
  })
  itinerary?: FavouriteItineraryDto;
}

export class SavedFavouritesDto {
  @ApiProperty({
    type: [String],
    example: ['6af0eaaec77901aa9f228660'],
    description:
      'The asked ids that the caller has saved, in the order they were asked',
  })
  ids!: string[];
}
