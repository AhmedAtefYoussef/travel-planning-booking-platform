import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, QueryFilter, Types } from 'mongoose';
import type { AuthUser } from '../../common/auth/auth.types';
import {
  REFERENCE_SERVICE,
  VISIBLE_CONTENT_FILTER,
  type ReferenceService,
} from '../../common/contracts';
import { AppException } from '../../common/errors/app.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { paginate, type Page } from '../../common/pagination/pagination';
import { Hotel } from '../hotels';
import { Itinerary, ItineraryVisibility } from '../itineraries';
import { UsersService } from '../users';
import type {
  FavouriteDto,
  FavouriteHotelDto,
  FavouriteItineraryDto,
  SavedFavouritesDto,
} from './dto/favourite.dto';
import { Favourite, FavouriteType } from './schemas/favourite.schema';

const DUPLICATE_KEY = 11000;

type LeanFavourite = Favourite & { _id: Types.ObjectId };
type LeanHotel = Pick<
  Hotel,
  | 'name'
  | 'cityId'
  | 'countryCode'
  | 'starClass'
  | 'ratingAvg'
  | 'ratingCount'
  | 'photos'
> & { _id: Types.ObjectId };
type LeanItinerary = Pick<Itinerary, 'title' | 'startDate' | 'countries'> & {
  _id: Types.ObjectId;
  days: unknown[];
};

const HOTEL_FIELDS =
  'name cityId countryCode starClass ratingAvg ratingCount photos';
const ITINERARY_FIELDS = 'title startDate countries days';

/**
 * BON-02: a registered user's favourites. Only an active hotel (ACC-15) or a public itinerary that
 * anyone may open (ITN-21: public, not hidden by an admin, author not deactivated) can be saved; any
 * other id gets the same 404 as an unknown one, so private itineraries stay invisible (ACC-11). The
 * list reads the items live and marks the ones that have since gone as no longer available.
 */
@Injectable()
export class FavouritesService {
  constructor(
    @InjectModel(Favourite.name)
    private readonly favourites: Model<Favourite>,
    @InjectModel(Hotel.name) private readonly hotels: Model<Hotel>,
    @InjectModel(Itinerary.name)
    private readonly itineraries: Model<Itinerary>,
    private readonly users: UsersService,
    @Inject(REFERENCE_SERVICE) private readonly reference: ReferenceService,
  ) {}

  /** Idempotent: saving an item already saved returns the existing entry (same id and savedAt). */
  async save(
    user: AuthUser,
    type: FavouriteType,
    id: string,
  ): Promise<FavouriteDto> {
    const targetId = new Types.ObjectId(id);
    if (!(await this.isAvailable(type, targetId))) throw notFound(type);
    const key = { userId: ownerId(user), type, targetId };
    let entry = await this.findEntry(key);
    if (!entry) {
      try {
        await this.favourites.create(key);
      } catch (err) {
        // A concurrent save of the same item won the unique index: return that one.
        if ((err as { code?: number }).code !== DUPLICATE_KEY) throw err;
      }
      entry = await this.findEntry(key);
    }
    if (!entry) throw notFound(type);
    const [dto] = await this.describe([entry]);
    return dto;
  }

  /** Idempotent: removing an item that is not saved (or never existed) is not an error. */
  async remove(user: AuthUser, type: FavouriteType, id: string): Promise<void> {
    await this.favourites
      .deleteOne({
        userId: ownerId(user),
        type,
        targetId: new Types.ObjectId(id),
      })
      .exec();
  }

  /** The caller's favourites, newest first, 10 per page (GEN-05), optionally of one type. */
  async list(
    user: AuthUser,
    query: { page: number; type?: FavouriteType },
  ): Promise<Page<FavouriteDto>> {
    const filter: QueryFilter<Favourite> = { userId: ownerId(user) };
    // $eq keeps the type a literal even if a non-string ever got past the DTO (NoSQL injection).
    if (query.type) filter.type = { $eq: query.type };
    const page = await paginate<Favourite, LeanFavourite>(
      this.favourites,
      filter,
      query.page,
      { sort: { createdAt: -1 } },
    );
    return { ...page, items: await this.describe(page.items) };
  }

  /** Which of `ids` the caller has saved, in the order asked (duplicates once). */
  async saved(
    user: AuthUser,
    type: FavouriteType,
    ids: string[],
  ): Promise<SavedFavouritesDto> {
    const unique = [...new Set(ids.map((id) => id.toLowerCase()))];
    const rows = await this.favourites
      .find(
        {
          userId: ownerId(user),
          // $eq keeps the type a literal even if a non-string ever got past the DTO.
          type: { $eq: type },
          targetId: { $in: unique.map((id) => new Types.ObjectId(id)) },
        },
        { targetId: 1 },
      )
      .lean<{ targetId: Types.ObjectId }[]>()
      .exec();
    const found = new Set(rows.map((r) => r.targetId.toHexString()));
    return { ids: unique.filter((id) => found.has(id)) };
  }

  private findEntry(key: QueryFilter<Favourite>) {
    return this.favourites.findOne(key).lean<LeanFavourite>().exec();
  }

  private async isAvailable(
    type: FavouriteType,
    id: Types.ObjectId,
  ): Promise<boolean> {
    if (type === FavouriteType.Hotel) {
      return (
        (await this.hotels.exists({ _id: id, isActive: true }).exec()) !== null
      );
    }
    const filter = await this.publicItineraryFilter();
    return (
      (await this.itineraries.exists({ _id: id, ...filter }).exec()) !== null
    );
  }

  /** ITN-21 "public": PUBLIC, not hidden (GEN-10), author not deactivated (ACC-12). */
  private async publicItineraryFilter(): Promise<QueryFilter<Itinerary>> {
    const deactivated = await this.users.deactivatedIds();
    return {
      visibility: ItineraryVisibility.Public,
      ...VISIBLE_CONTENT_FILTER,
      ...(deactivated.length
        ? { ownerId: { $nin: deactivated.map((id) => new Types.ObjectId(id)) } }
        : {}),
    };
  }

  /** Adds the live details of each item, in three queries whatever the page size. */
  private async describe(rows: LeanFavourite[]): Promise<FavouriteDto[]> {
    const idsOf = (type: FavouriteType) =>
      rows.filter((r) => r.type === type).map((r) => r.targetId);
    const hotelIds = idsOf(FavouriteType.Hotel);
    const itineraryIds = idsOf(FavouriteType.Itinerary);

    const [hotels, itineraries] = await Promise.all([
      hotelIds.length
        ? this.hotels
            .find({ _id: { $in: hotelIds }, isActive: true }, HOTEL_FIELDS)
            .lean<LeanHotel[]>()
            .exec()
        : Promise.resolve([] as LeanHotel[]),
      itineraryIds.length
        ? this.publicItineraryFilter().then((filter) =>
            this.itineraries
              .find({ _id: { $in: itineraryIds }, ...filter }, ITINERARY_FIELDS)
              .lean<LeanItinerary[]>()
              .exec(),
          )
        : Promise.resolve([] as LeanItinerary[]),
    ]);

    const cityNames = new Map(
      hotels.length
        ? (
            await this.reference.getCities([
              ...new Set(hotels.map((h) => h.cityId)),
            ])
          ).map((c) => [c.cityId, c.name] as const)
        : [],
    );
    const hotelById = new Map(
      hotels.map((h) => [h._id.toHexString(), toHotel(h, cityNames)]),
    );
    const itineraryById = new Map(
      itineraries.map((i) => [i._id.toHexString(), toItinerary(i)]),
    );

    return rows.map((row) => {
      const targetId = row.targetId.toHexString();
      const base = {
        id: row._id.toHexString(),
        type: row.type,
        targetId,
        savedAt: row.createdAt,
      };
      if (row.type === FavouriteType.Hotel) {
        const hotel = hotelById.get(targetId);
        return hotel
          ? { ...base, available: true, hotel }
          : { ...base, available: false };
      }
      const itinerary = itineraryById.get(targetId);
      return itinerary
        ? { ...base, available: true, itinerary }
        : { ...base, available: false };
    });
  }
}

function ownerId(user: AuthUser): Types.ObjectId {
  return new Types.ObjectId(user.id);
}

function notFound(type: FavouriteType): AppException {
  return new AppException(
    HttpStatus.NOT_FOUND,
    ErrorCode.NOT_FOUND,
    type === FavouriteType.Hotel
      ? 'Hotel not found'
      : 'Public itinerary not found',
  );
}

function toHotel(
  h: LeanHotel,
  cityNames: Map<string, string>,
): FavouriteHotelDto {
  const cityName = cityNames.get(h.cityId);
  return {
    name: h.name,
    cityId: h.cityId,
    ...(cityName ? { cityName } : {}),
    countryCode: h.countryCode,
    ...(h.starClass ? { starClass: h.starClass } : {}),
    averageRating: h.ratingCount > 0 ? h.ratingAvg : null,
    ...(h.photos?.length ? { photo: h.photos[0] } : {}),
  };
}

function toItinerary(i: LeanItinerary): FavouriteItineraryDto {
  return {
    title: i.title,
    startDate: i.startDate,
    days: i.days.length,
    countries: i.countries,
  };
}
