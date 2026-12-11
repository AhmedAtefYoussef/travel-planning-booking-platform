import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, QueryFilter, Types } from 'mongoose';
import type { AuthUser } from '../../common/auth/auth.types';
import {
  ACCOUNT_ADMIN,
  ACTIVE_PROVIDER_FILTER,
  VISIBLE_CONTENT_FILTER,
} from '../../common/contracts';
import type { AccountAdmin } from '../../common/contracts/services.contract';
import { AppException } from '../../common/errors/app.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { type Page, pageOf } from '../../common/pagination/pagination';
import { Hotel } from '../hotels';
import { Itinerary, ItineraryVisibility } from '../itineraries';
import { UsersService } from '../users';
import type {
  FavouriteHotelDto,
  FavouriteIdsDto,
  FavouriteItemDto,
  FavouriteItineraryDto,
  FavouriteStateDto,
} from './dto/favourite.dto';
import { FavouriteType } from './favourite-type';
import { Favourite } from './schemas/favourite.schema';

/** Shown when an author's account no longer exists (the itinerary stays public). */
const UNKNOWN_AUTHOR = 'Former member';

type HotelRow = Pick<
  Hotel,
  | 'name'
  | 'cityId'
  | 'countryCode'
  | 'starClass'
  | 'ratingAvg'
  | 'ratingCount'
  | 'photos'
> & { _id: Types.ObjectId };

type ItineraryRow = Pick<
  Itinerary,
  'title' | 'countries' | 'startDate' | 'ownerId'
> & { _id: Types.ObjectId; days?: unknown[] };

function isDuplicateKey(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    (err as { code?: unknown }).code === 11000
  );
}

/**
 * Favourites (BON-02). A registered user saves hotels and public itineraries and views the list.
 * Only a target that is visible now can be added (an active hotel; a PUBLIC itinerary an admin has not
 * hidden and whose owner has not deactivated their account), and the list silently leaves out a saved
 * target that has since become private, hidden, deactivated or deleted. The row itself is kept, so it
 * comes back if the target becomes visible again, and the user can always remove it.
 */
@Injectable()
export class FavouritesService {
  constructor(
    @InjectModel(Favourite.name) private readonly favourites: Model<Favourite>,
    @InjectModel(Hotel.name) private readonly hotels: Model<Hotel>,
    @InjectModel(Itinerary.name)
    private readonly itineraries: Model<Itinerary>,
    @Inject(ACCOUNT_ADMIN) private readonly accounts: AccountAdmin,
    private readonly users: UsersService,
  ) {}

  /** Idempotent add: saving a target the caller already saved changes nothing. */
  async add(
    user: AuthUser,
    type: FavouriteType,
    targetId: string,
  ): Promise<FavouriteStateDto> {
    const visible = await this.visibleIds(type, [targetId]);
    if (!visible.has(targetId)) throw targetNotFound(type);
    try {
      await this.favourites
        .updateOne(
          {
            userId: new Types.ObjectId(user.id),
            type,
            targetId: new Types.ObjectId(targetId),
          },
          { $setOnInsert: {} },
          { upsert: true, runValidators: true },
        )
        .exec();
    } catch (err) {
      // Two simultaneous first saves: the unique index let one win, which is the result we wanted.
      if (!isDuplicateKey(err)) throw err;
    }
    return { type, targetId, favourited: true };
  }

  /** Idempotent remove, even for a target that no longer exists. */
  async remove(
    user: AuthUser,
    type: FavouriteType,
    targetId: string,
  ): Promise<FavouriteStateDto> {
    await this.favourites
      .deleteOne({
        userId: new Types.ObjectId(user.id),
        type,
        targetId: new Types.ObjectId(targetId),
      })
      .exec();
    return { type, targetId, favourited: false };
  }

  /** Ids only, for the heart toggles on cards and detail pages. */
  async ids(user: AuthUser, type?: FavouriteType): Promise<FavouriteIdsDto> {
    const rows = await this.favourites
      .find(this.ownFilter(user, type), { targetId: 1 })
      .sort({ createdAt: -1, _id: -1 })
      .lean<{ targetId: Types.ObjectId }[]>()
      .exec();
    return { ids: rows.map((r) => r.targetId.toHexString()) };
  }

  /** The caller's favourites, newest first, 10 per page, without targets that are no longer visible. */
  async list(
    user: AuthUser,
    page: number,
    type?: FavouriteType,
  ): Promise<Page<FavouriteItemDto>> {
    const rows = await this.favourites
      .find(this.ownFilter(user, type), { type: 1, targetId: 1, createdAt: 1 })
      .sort({ createdAt: -1, _id: -1 })
      .lean<
        { type: FavouriteType; targetId: Types.ObjectId; createdAt: Date }[]
      >()
      .exec();
    const idsOf = (t: FavouriteType) =>
      rows.filter((r) => r.type === t).map((r) => r.targetId.toHexString());
    const [hotelIds, itineraryIds] = await Promise.all([
      this.visibleIds(FavouriteType.Hotel, idsOf(FavouriteType.Hotel)),
      this.visibleIds(FavouriteType.Itinerary, idsOf(FavouriteType.Itinerary)),
    ]);
    const visible = rows.filter((r) =>
      (r.type === FavouriteType.Hotel ? hotelIds : itineraryIds).has(
        r.targetId.toHexString(),
      ),
    );
    const window = pageOf(visible, page);
    const hotels = await this.hotelSummaries(
      window.items
        .filter((r) => r.type === FavouriteType.Hotel)
        .map((r) => r.targetId),
    );
    const itineraries = await this.itinerarySummaries(
      window.items
        .filter((r) => r.type === FavouriteType.Itinerary)
        .map((r) => r.targetId),
    );
    return {
      ...window,
      items: window.items.map((r) => {
        const id = r.targetId.toHexString();
        return {
          type: r.type,
          targetId: id,
          createdAt: r.createdAt,
          hotel:
            r.type === FavouriteType.Hotel ? (hotels.get(id) ?? null) : null,
          itinerary:
            r.type === FavouriteType.Itinerary
              ? (itineraries.get(id) ?? null)
              : null,
        };
      }),
    };
  }

  private ownFilter(
    user: AuthUser,
    type?: FavouriteType,
  ): QueryFilter<Favourite> {
    return { userId: new Types.ObjectId(user.id), ...(type ? { type } : {}) };
  }

  /** Which of `ids` are visible to the public right now. */
  private async visibleIds(
    type: FavouriteType,
    ids: string[],
  ): Promise<Set<string>> {
    const valid = ids.filter((id) => Types.ObjectId.isValid(id));
    if (valid.length === 0) return new Set();
    const objectIds = valid.map((id) => new Types.ObjectId(id));
    if (type === FavouriteType.Hotel) {
      const rows = await this.hotels
        .find(
          { _id: { $in: objectIds }, ...ACTIVE_PROVIDER_FILTER },
          { _id: 1 },
        )
        .lean<{ _id: Types.ObjectId }[]>()
        .exec();
      return new Set(rows.map((r) => r._id.toHexString()));
    }
    const deactivated = await this.users.deactivatedIds();
    const rows = await this.itineraries
      .find(
        {
          _id: { $in: objectIds },
          visibility: ItineraryVisibility.Public,
          ...VISIBLE_CONTENT_FILTER,
          ...(deactivated.length
            ? {
                ownerId: {
                  $nin: deactivated.map((id) => new Types.ObjectId(id)),
                },
              }
            : {}),
        },
        { _id: 1 },
      )
      .lean<{ _id: Types.ObjectId }[]>()
      .exec();
    return new Set(rows.map((r) => r._id.toHexString()));
  }

  private async hotelSummaries(
    ids: Types.ObjectId[],
  ): Promise<Map<string, FavouriteHotelDto>> {
    if (ids.length === 0) return new Map();
    const rows = await this.hotels
      .find(
        { _id: { $in: ids } },
        {
          name: 1,
          cityId: 1,
          countryCode: 1,
          starClass: 1,
          ratingAvg: 1,
          ratingCount: 1,
          photos: 1,
        },
      )
      .lean<HotelRow[]>()
      .exec();
    return new Map(
      rows.map((h) => [
        h._id.toHexString(),
        {
          id: h._id.toHexString(),
          name: h.name,
          cityId: h.cityId,
          countryCode: h.countryCode,
          starClass: h.starClass,
          ratingAvg: h.ratingAvg ?? 0,
          ratingCount: h.ratingCount ?? 0,
          photo: h.photos?.[0] ?? null,
        },
      ]),
    );
  }

  private async itinerarySummaries(
    ids: Types.ObjectId[],
  ): Promise<Map<string, FavouriteItineraryDto>> {
    if (ids.length === 0) return new Map();
    const rows = await this.itineraries
      .find(
        { _id: { $in: ids } },
        { title: 1, countries: 1, startDate: 1, ownerId: 1, days: 1 },
      )
      .lean<ItineraryRow[]>()
      .exec();
    const out = new Map<string, FavouriteItineraryDto>();
    for (const it of rows) {
      const authorId = it.ownerId.toHexString();
      const account = await this.accounts.find(authorId);
      out.set(it._id.toHexString(), {
        id: it._id.toHexString(),
        title: it.title,
        countries: it.countries,
        startDate: it.startDate,
        days: it.days?.length ?? 0,
        author: { id: authorId, name: account?.name ?? UNKNOWN_AUTHOR },
      });
    }
    return out;
  }
}

function targetNotFound(type: FavouriteType): AppException {
  return new AppException(
    HttpStatus.NOT_FOUND,
    ErrorCode.NOT_FOUND,
    type === FavouriteType.Hotel ? 'Hotel not found' : 'Itinerary not found',
  );
}
