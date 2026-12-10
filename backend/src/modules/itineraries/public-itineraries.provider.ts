import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import type {
  AttachedItinerarySummary,
  PublicItineraries,
  PublicItinerarySummary,
} from '../../common/contracts/services.contract';
import { VISIBLE_CONTENT_FILTER } from '../../common/contracts';
import { paginate } from '../../common/pagination/pagination';
import { Itinerary, ItineraryVisibility } from './schemas/itinerary.schema';

type SummaryRow = {
  _id: Types.ObjectId;
  title: string;
  countries: string[];
  startDate: string;
  days?: unknown[];
};

type CardRow = {
  _id: Types.ObjectId;
  title: string;
  countries: string[];
  days?: unknown[];
};

const toCard = (row: CardRow): AttachedItinerarySummary => ({
  id: row._id.toHexString(),
  title: row.title,
  dayCount: row.days?.length ?? 0,
  countries: row.countries,
});

/**
 * PUBLIC_ITINERARIES (common/contracts): an author's public itineraries for the blog's author page
 * (BLG-12). Only PUBLIC ones an admin has not hidden (ITN-20, GEN-10), newest update first. BLG-13: the
 * cards of itineraries attached to posts. The owner of an attached itinerary is the post's author, and
 * a post is only public while its author is active, so a reader never needs a separate owner check.
 */
@Injectable()
export class PublicItinerariesProvider implements PublicItineraries {
  constructor(
    @InjectModel(Itinerary.name) private readonly itineraries: Model<Itinerary>,
  ) {}

  async ofAuthor(
    authorId: string,
    page: number,
  ): Promise<{ items: PublicItinerarySummary[]; total: number }> {
    if (!Types.ObjectId.isValid(authorId)) return { items: [], total: 0 };
    const filter = {
      ownerId: new Types.ObjectId(authorId),
      visibility: ItineraryVisibility.Public,
      isHidden: { $ne: true },
    };
    const { items: rows, total } = await paginate<Itinerary, SummaryRow>(
      this.itineraries,
      filter,
      page,
      {
        sort: { updatedAt: -1 },
        projection: { title: 1, countries: 1, startDate: 1, days: 1 },
      },
    );
    return {
      items: rows.map((r) => ({
        id: r._id.toHexString(),
        title: r.title,
        countries: r.countries,
        startDate: r.startDate,
        days: r.days?.length ?? 0,
      })),
      total,
    };
  }

  async findOwned(
    ownerId: string,
    itineraryId: string,
  ): Promise<AttachedItinerarySummary | null> {
    if (
      !Types.ObjectId.isValid(ownerId) ||
      !Types.ObjectId.isValid(itineraryId)
    )
      return null;
    const row = await this.itineraries
      .findOne(
        {
          _id: new Types.ObjectId(itineraryId),
          ownerId: new Types.ObjectId(ownerId),
        },
        { title: 1, countries: 1, days: 1 },
      )
      .lean<CardRow>()
      .exec();
    return row ? toCard(row) : null;
  }

  async attachments(
    ids: string[],
    options: { publicOnly: boolean },
  ): Promise<Map<string, AttachedItinerarySummary>> {
    const valid = [...new Set(ids)].filter((id) => Types.ObjectId.isValid(id));
    if (valid.length === 0) return new Map();
    const rows = await this.itineraries
      .find(
        {
          _id: { $in: valid.map((id) => new Types.ObjectId(id)) },
          ...(options.publicOnly
            ? {
                visibility: ItineraryVisibility.Public,
                ...VISIBLE_CONTENT_FILTER,
              }
            : {}),
        },
        { title: 1, countries: 1, days: 1 },
      )
      .lean<CardRow[]>()
      .exec();
    return new Map(rows.map((row) => [row._id.toHexString(), toCard(row)]));
  }
}
