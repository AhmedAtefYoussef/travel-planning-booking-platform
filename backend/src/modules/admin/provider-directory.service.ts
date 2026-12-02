import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, type PipelineStage, Types } from 'mongoose';
import { ProviderType } from '../../common/auth/auth.types';
import {
  PAGE_SIZE,
  skipFor,
  toPage,
  type Page,
} from '../../common/pagination/pagination';
import { Airline } from '../flights';
import { Hotel, HOTELS_COLLECTION } from '../hotels';
import type {
  ProviderListItemDto,
  ProviderListQueryDto,
} from './dto/provider-directory.dto';

/** One row of either collection, projected to the shape both share. */
interface ProviderRow {
  _id: Types.ObjectId;
  type: ProviderType;
  name: string;
  code: string | null;
  cityId: string | null;
  isActive: boolean;
}

interface Facet {
  items: ProviderRow[];
  total: { n: number }[];
}

/** `nameKey` only exists to sort without regard to case; it is dropped before the page is returned. */
const AIRLINE_ROW: Record<string, unknown> = {
  type: { $literal: ProviderType.Airline },
  name: 1,
  code: 1,
  cityId: { $literal: null },
  isActive: 1,
  nameKey: { $toLower: '$name' },
};

const HOTEL_ROW: Record<string, unknown> = {
  type: { $literal: ProviderType.Hotel },
  name: 1,
  code: { $literal: null },
  cityId: 1,
  isActive: 1,
  nameKey: { $toLower: '$name' },
};

/**
 * ACC-15, ACC-13: the admin's read-only list of airlines and hotels, the source of the providers page
 * (deactivate and reactivate) and of the provider picker when an admin creates a moderator. It lives in
 * the admin module because both screens are admin screens and nothing here is a rule of the flights or
 * hotels modules: it reads their read models through the models their public index.ts exports
 * (Airline, Hotel), as bookings does for its admin list, so no new contract token is needed and
 * AIRLINE_STATUS / HOTEL_STATUS keep to the one-provider reads and the conditional write they own. Both
 * collections are read in one aggregation ($unionWith), so the sort and the paging are exact across
 * them. Nothing here writes.
 */
@Injectable()
export class ProviderDirectoryService {
  constructor(
    @InjectModel(Airline.name) private readonly airlines: Model<Airline>,
    @InjectModel(Hotel.name) private readonly hotels: Model<Hotel>,
  ) {}

  async list(query: ProviderListQueryDto): Promise<Page<ProviderListItemDto>> {
    const rowsOf = (
      shape: Record<string, unknown>,
      match: Record<string, unknown>,
    ): PipelineStage[] => [{ $match: match }, { $project: shape }];
    const airlineRows = rowsOf(AIRLINE_ROW, matchFor(query, true));
    const hotelRows = rowsOf(HOTEL_ROW, matchFor(query, false));
    const page: PipelineStage[] = [
      { $sort: { nameKey: 1, name: 1, _id: 1 } },
      {
        $facet: {
          items: [
            { $skip: skipFor(query.page) },
            { $limit: PAGE_SIZE },
            { $project: { nameKey: 0 } },
          ],
          total: [{ $count: 'n' }],
        },
      },
    ];
    const pipeline: PipelineStage[] =
      query.type === undefined
        ? [
            ...airlineRows,
            {
              $unionWith: { coll: HOTELS_COLLECTION, pipeline: hotelRows },
            } as PipelineStage,
            ...page,
          ]
        : [...(query.type === 'airline' ? airlineRows : hotelRows), ...page];
    // Hotels only: run on hotels; otherwise start from airlines (and union the hotels in).
    const [result] =
      query.type === 'hotel'
        ? await this.hotels.aggregate<Facet>(pipeline).exec()
        : await this.airlines.aggregate<Facet>(pipeline).exec();
    return toPage(
      (result?.items ?? []).map(toDto),
      result?.total[0]?.n ?? 0,
      query.page,
    );
  }
}

/** The filters of one collection; `q` is a literal, case-insensitive substring of the name (or the airline code). */
function matchFor(
  query: ProviderListQueryDto,
  airline: boolean,
): Record<string, unknown> {
  const match: Record<string, unknown> = {};
  if (query.status) match.isActive = query.status === 'ACTIVE';
  const q = query.q?.trim();
  if (q) {
    const contains = { $regex: escapeRegex(q), $options: 'i' };
    match.$or = airline
      ? [{ name: contains }, { code: contains }]
      : [{ name: contains }];
  }
  return match;
}

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function toDto(row: ProviderRow): ProviderListItemDto {
  return {
    id: row._id.toHexString(),
    type: row.type,
    name: row.name,
    code: row.code ?? null,
    cityId: row.cityId ?? null,
    isActive: row.isActive,
  };
}
