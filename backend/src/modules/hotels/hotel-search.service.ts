import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { ACTIVE_PROVIDER_FILTER } from '../../common/contracts';
import type {
  HotelSearchQuery,
  HotelsSearch,
} from '../../common/contracts/services.contract';
import { ValidationFailedException } from '../../common/errors/app.exception';
import { PAGE_SIZE, type Page } from '../../common/pagination/pagination';
import { eachNight, parseIsoDate } from '../../common/utils/dates';
import type {
  HotelSearchQueryDto,
  HotelSearchResultDto,
} from './dto/hotel-search.dto';
import { MAX_DETAILS_STAY_NIGHTS } from './dto/hotel-details.dto';
import {
  HOTEL_SORTS,
  isMinorUnits,
  isRating,
  MAX_SEARCH_GUESTS,
  MAX_SEARCH_ROOMS,
  minorUnitsMessage,
  RATING_MESSAGE,
} from './dto/hotel-search.dto';
import { EARLIEST_ZONE, todayIn } from './dto/validators';
import { type FreeRoom, HotelDetailsService } from './hotel-details.service';
import { HotelsService } from './hotels.service';
import { Hotel } from './schemas/hotel.schema';

type HotelLean = Pick<
  Hotel,
  'name' | 'cityId' | 'countryCode' | 'starClass' | 'photos'
> & { _id: Types.ObjectId };

/**
 * HTL-11 hotel search, also the HOTELS_SEARCH contract (itineraries, ITN-25). Lists active hotels in
 * the city or country that have at least `rooms` rooms free for the whole stay (the HTL-02 free-room
 * rule) that together can hold `guests`. The "from" price is the cheapest such set of rooms, so it
 * is always a price the guests can actually book. HTL-12 filters by the cheapest qualifying room's
 * price per night (cheapestQualifyingRoom) and the visible average rating, and sorts by that price
 * (default) or rating.
 */
@Injectable()
export class HotelSearchService implements HotelsSearch {
  private readonly logger = new Logger(HotelSearchService.name);

  constructor(
    @InjectModel(Hotel.name) private readonly hotelModel: Model<Hotel>,
    private readonly details: HotelDetailsService,
    private readonly hotels: HotelsService,
  ) {}

  /** HOTELS_SEARCH contract entry point (same rules as the HTTP route). */
  search(query: HotelSearchQuery): Promise<Page<HotelSearchResultDto>> {
    return this.find(query);
  }

  /**
   * HTL-11/HTL-12: validate, load the active hotels of the place that can be held, keep those that
   * fit the request and the price and rating filters, sort and return one page of 10 (GEN-05).
   */
  async find(
    query: HotelSearchQueryDto | HotelSearchQuery,
  ): Promise<Page<HotelSearchResultDto>> {
    const where = placeOf(query);
    const filters = checkFilters(query);
    const nights = checkStay(query);
    // A quick bound before any hotel is read; each hotel's own local date is checked below.
    if (query.checkIn < todayIn(EARLIEST_ZONE)) throw pastCheckIn();

    const open = await this.openHotels(where, query.checkIn);
    const ids = open.map((h) => h._id);
    const [free, ratings] = await Promise.all([
      this.details.freeRoomsOf(ids, nights),
      this.details.visibleRatings(ids),
    ]);
    const results: HotelSearchResultDto[] = [];
    for (const hotel of open) {
      const id = hotel._id.toHexString();
      const result = toSearchResult(
        hotel,
        free.get(id) ?? [],
        ratings.get(id)?.avg ?? null,
        query,
        nights.length,
        filters,
      );
      if (result) results.push(result);
    }
    results.sort(comparatorFor(query.sort));
    return pageOf(results, query.page ?? 1);
  }

  /**
   * Active hotels of the city or country whose city has a time zone (a hotel without one cannot be
   * held, 503, so it is not offered) and whose local "today" is not after checkIn (HTL-11).
   */
  private async openHotels(
    where: { cityId?: string; countryCode?: string },
    checkIn: string,
  ): Promise<HotelLean[]> {
    const hotels = await this.hotelModel
      .find(
        { ...where, ...ACTIVE_PROVIDER_FILTER },
        { name: 1, cityId: 1, countryCode: 1, starClass: 1, photos: 1 },
      )
      .lean<HotelLean[]>()
      .exec();
    const zones = await this.hotels.timeZonesOf([
      ...new Set(hotels.map((h) => h.cityId)),
    ]);
    const zoned = hotels.filter((h) => zones.has(h.cityId));
    if (zoned.length < hotels.length) {
      const cityIds = [
        ...new Set(
          hotels.filter((h) => !zones.has(h.cityId)).map((h) => h.cityId),
        ),
      ];
      this.logger.warn(
        `Hotel search skipped ${hotels.length - zoned.length} hotel(s) in cities without a time zone: ${cityIds.join(', ')}`,
      );
    }
    const startsOk = checkInNotPast(zoned, zones, checkIn);
    const open = zoned.filter((h) => startsOk.has(h.cityId));
    if (where.cityId && zoned.length > 0 && open.length === 0) {
      throw pastCheckIn();
    }
    return open;
  }
}

interface SearchFilters {
  minPriceMinor?: number;
  maxPriceMinor?: number;
  minRating?: number;
}

/**
 * One hotel's result row, or null when it cannot satisfy the request (HTL-11: rooms and guests) or
 * falls outside the HTL-12 filters: the cheapest qualifying room's nightly price within the inclusive
 * bounds, and the visible average rating at least minRating (unrated hotels are excluded when a
 * rating filter is set).
 */
function toSearchResult(
  hotel: HotelLean,
  rooms: FreeRoom[],
  rating: number | null,
  query: { rooms: number; guests: number },
  nightCount: number,
  filters: SearchFilters,
): HotelSearchResultDto | null {
  const perNight = cheapestFit(rooms, query.rooms, query.guests);
  if (perNight === null) return null;
  const roomPerNight = cheapestQualifyingRoom(
    rooms,
    query.rooms,
    query.guests,
  ) as number;
  if (!withinFilters(roomPerNight, rating, filters)) return null;
  return {
    hotelId: hotel._id.toHexString(),
    name: hotel.name,
    cityId: hotel.cityId,
    countryCode: hotel.countryCode,
    starClass: hotel.starClass ?? null,
    photo: hotel.photos?.[0] ?? null,
    averageRating: rating,
    fromPricePerNightMinor: perNight,
    fromPriceMinor: perNight * nightCount,
    cheapestRoomPerNight: roomPerNight,
    freeRooms: rooms.length,
  };
}

/** HTL-12 price (inclusive) and rating filters. */
function withinFilters(
  roomPerNight: number,
  rating: number | null,
  { minPriceMinor, maxPriceMinor, minRating }: SearchFilters,
): boolean {
  if (minPriceMinor !== undefined && roomPerNight < minPriceMinor) return false;
  if (maxPriceMinor !== undefined && roomPerNight > maxPriceMinor) return false;
  return minRating === undefined || (rating !== null && rating >= minRating);
}

/**
 * HTL-12 sort: price (default) uses the cheapest qualifying room's nightly price, rating puts the
 * best rated first (unrated last); ties fall back to price, then name.
 */
function comparatorFor(
  sort: string | undefined,
): (a: HotelSearchResultDto, b: HotelSearchResultDto) => number {
  const roomPrice = (r: HotelSearchResultDto) =>
    r.cheapestRoomPerNight ?? r.fromPricePerNightMinor;
  const byPrice = (a: HotelSearchResultDto, b: HotelSearchResultDto) =>
    roomPrice(a) - roomPrice(b) || a.name.localeCompare(b.name);
  if (sort !== 'rating') return byPrice;
  return (a, b) =>
    (b.averageRating ?? -1) - (a.averageRating ?? -1) || byPrice(a, b);
}

/** GEN-05: 10 per page. */
function pageOf(
  results: HotelSearchResultDto[],
  page: number,
): Page<HotelSearchResultDto> {
  return {
    items: results.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    page,
    limit: PAGE_SIZE,
    total: results.length,
    totalPages: Math.ceil(results.length / PAGE_SIZE),
  };
}

/** The city ids (all with a known zone) whose local "today" is on or before checkIn. */
function checkInNotPast(
  hotels: HotelLean[],
  zones: Map<string, string>,
  checkIn: string,
): Set<string> {
  const cityIds = [...new Set(hotels.map((h) => h.cityId))];
  return new Set(
    cityIds.filter((cityId) => checkIn >= todayIn(zones.get(cityId) as string)),
  );
}

/**
 * The lowest price per night of `rooms` different free rooms whose occupancies together cover `guests`,
 * or null when no such set exists. Every chosen room needs a guest, so there can be no more rooms than
 * guests. Exact: cheapest[c][g] is the lowest price of c rooms holding g guests (g capped at `guests`),
 * at most free rooms x MAX_SEARCH_ROOMS x MAX_SEARCH_GUESTS steps.
 */
export function cheapestFit(
  free: FreeRoom[],
  rooms: number,
  guests: number,
): number | null {
  // Defence in depth (HTL-12): the DTO and checkStay already cap both values, but this function
  // sizes its table from them, so it refuses anything that is not a whole number within the search
  // limits itself. That bounds the allocation and keeps every index numeric.
  if (
    typeof rooms !== 'number' ||
    typeof guests !== 'number' ||
    !Number.isSafeInteger(rooms) ||
    !Number.isSafeInteger(guests) ||
    rooms < 1 ||
    rooms > MAX_SEARCH_ROOMS ||
    guests > MAX_SEARCH_GUESTS
  ) {
    return null;
  }
  if (free.length < rooms || guests < rooms) return null;
  const cheapest = Array.from({ length: rooms + 1 }, () =>
    new Array<number>(guests + 1).fill(Infinity),
  );
  cheapest[0][0] = 0;
  for (const room of free) {
    // Counting down, so each room is used at most once.
    for (let c = rooms; c >= 1; c--) {
      for (let g = 0; g <= guests; g++) {
        const before = cheapest[c - 1][g];
        if (before === Infinity) continue;
        const held = Math.min(guests, g + room.maxOccupancy);
        cheapest[c][held] = Math.min(
          cheapest[c][held],
          before + room.priceMinor,
        );
      }
    }
  }
  const price = cheapest[rooms][guests];
  return price === Infinity ? null : price;
}

/**
 * HTL-12 "price of the cheapest qualifying room" per night, or null when the hotel has none. A
 * qualifying room is an active room of the hotel that is free (no Confirmed reservation, unexpired
 * hold or blocked range) for every night of the stay (`free` already holds exactly those rooms), in a
 * hotel that can satisfy the whole request (see cheapestFit). For rooms=1 the room must also hold all
 * the guests; for rooms>1 any free room of such a hotel counts.
 */
export function cheapestQualifyingRoom(
  free: FreeRoom[],
  rooms: number,
  guests: number,
): number | null {
  if (cheapestFit(free, rooms, guests) === null) return null;
  let cheapest: number | null = null;
  for (const room of free) {
    if (rooms === 1 && room.maxOccupancy < guests) continue;
    if (cheapest === null || room.priceMinor < cheapest) {
      cheapest = room.priceMinor;
    }
  }
  return cheapest;
}

function placeOf(query: { cityId?: string; countryCode?: string }) {
  const { cityId, countryCode } = query;
  if ((cityId === undefined) === (countryCode === undefined)) {
    const field = cityId === undefined ? 'cityId' : 'countryCode';
    throw new ValidationFailedException([
      {
        field,
        message: 'Send exactly one of cityId or countryCode',
      },
    ]);
  }
  return cityId !== undefined ? { cityId } : { countryCode };
}

/**
 * The HTL-11 stay rules, checked here as well as in the query DTO, so callers of the HOTELS_SEARCH
 * contract (ITN-25), which skip the DTO, get the same 400s: real dates, checkOut after checkIn and at
 * most MAX_DETAILS_STAY_NIGHTS nights later, whole guests and rooms within their limits, and no more
 * rooms than guests. Returns the nights of the stay.
 */
function checkStay(query: HotelSearchQuery): string[] {
  const bad = (field: string, message: string) =>
    new ValidationFailedException([{ field, message }]);
  for (const field of ['checkIn', 'checkOut'] as const) {
    if (!isCalendarDate(query[field])) {
      throw bad(field, `${field} must be a real date in YYYY-MM-DD format`);
    }
  }
  const nights = parseIsoDate(query.checkOut).diff(
    parseIsoDate(query.checkIn),
    'days',
  ).days;
  if (nights < 1 || nights > MAX_DETAILS_STAY_NIGHTS) {
    throw bad(
      'checkOut',
      `checkOut must be after checkIn, at most ${MAX_DETAILS_STAY_NIGHTS} nights later`,
    );
  }
  const whole = (n: unknown, max: number) =>
    typeof n === 'number' && Number.isSafeInteger(n) && n >= 1 && n <= max;
  if (!whole(query.guests, MAX_SEARCH_GUESTS)) {
    throw bad(
      'guests',
      `guests must be a whole number from 1 to ${MAX_SEARCH_GUESTS}`,
    );
  }
  if (!whole(query.rooms, MAX_SEARCH_ROOMS)) {
    throw bad(
      'rooms',
      `rooms must be a whole number from 1 to ${MAX_SEARCH_ROOMS}`,
    );
  }
  if (query.rooms > query.guests) {
    throw bad(
      'rooms',
      'rooms cannot be more than guests: every room needs at least one guest',
    );
  }
  return eachNight(query.checkIn, query.checkOut);
}

function isCalendarDate(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  try {
    parseIsoDate(value);
    return true;
  } catch {
    return false;
  }
}

function pastCheckIn(): ValidationFailedException {
  return new ValidationFailedException([
    {
      field: 'checkIn',
      message: 'checkIn cannot be before today at the hotel',
    },
  ]);
}

/**
 * The HTL-12 filter rules, checked here as well as in the query DTO so HOTELS_SEARCH callers get the
 * same 400s: whole non-negative prices, min not above max, minRating 1-5 with up to one decimal, and
 * a known sort key.
 */
function checkFilters(query: HotelSearchQuery) {
  const bad = (field: string, message: string) =>
    new ValidationFailedException([{ field, message }]);
  const { minPriceMinor, maxPriceMinor, minRating, sort } = query;
  for (const [field, value] of [
    ['minPriceMinor', minPriceMinor],
    ['maxPriceMinor', maxPriceMinor],
  ] as const) {
    if (value !== undefined && !isMinorUnits(value)) {
      throw bad(field, minorUnitsMessage(field));
    }
  }
  // min > max is an error, not an empty result.
  if (
    minPriceMinor !== undefined &&
    maxPriceMinor !== undefined &&
    minPriceMinor > maxPriceMinor
  ) {
    throw bad(
      'maxPriceMinor',
      `maxPriceMinor (${maxPriceMinor}) must be greater than or equal to minPriceMinor (${minPriceMinor})`,
    );
  }
  if (minRating !== undefined && !isRating(minRating)) {
    throw bad('minRating', RATING_MESSAGE);
  }
  if (
    sort !== undefined &&
    !(HOTEL_SORTS as readonly string[]).includes(sort)
  ) {
    throw bad('sort', `sort must be one of: ${HOTEL_SORTS.join(', ')}`);
  }
  return { minPriceMinor, maxPriceMinor, minRating };
}
