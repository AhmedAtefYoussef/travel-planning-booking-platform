import { Injectable, PipeTransform } from '@nestjs/common';
import { ValidationFailedException } from '../../common/errors/app.exception';
import { FavouriteType } from './schemas/favourite.schema';

/** The `:type` segment of /api/favourites/:type/:id, lower case like /admin/content/:type/:id. */
export const FAVOURITE_TYPE_SEGMENTS = Object.values(FavouriteType).map((t) =>
  t.toLowerCase(),
);

/** 400 with a `type` field error (GEN-02) unless the segment is hotel or itinerary. */
@Injectable()
export class ParseFavouriteTypePipe implements PipeTransform<
  unknown,
  FavouriteType
> {
  transform(value: unknown): FavouriteType {
    if (typeof value === 'string' && FAVOURITE_TYPE_SEGMENTS.includes(value)) {
      return value.toUpperCase() as FavouriteType;
    }
    throw new ValidationFailedException([
      {
        field: 'type',
        message: `type must be one of ${FAVOURITE_TYPE_SEGMENTS.join(', ')}`,
      },
    ]);
  }
}
