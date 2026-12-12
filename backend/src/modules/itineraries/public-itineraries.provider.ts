import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import type {
  PublicItineraries,
  PublicItinerarySummary,
} from '../../common/contracts/services.contract';
import { paginate } from '../../common/pagination/pagination';
import { Itinerary, ItineraryVisibility } from './schemas/itinerary.schema';

type SummaryRow = {
  _id: Types.ObjectId;
  title: string;
  countries: string[];
  startDate: string;
  days?: unknown[];
};

/**
 * PUBLIC_ITINERARIES (common/contracts): an author's public itineraries for the blog's author page
 * (BLG-12). Only PUBLIC ones an admin has not hidden (ITN-20, GEN-10), newest update first.
 */
@Injectable()
export class PublicItinerariesProvider implements PublicItineraries {
  constructor(
    @InjectModel(Itinerary.name) private readonly itineraries: Model<Itinerary>,
  ) {}

  async publicOfOwner(
    itineraryId: string,
    ownerId: string,
  ): Promise<{ id: string; title: string } | null> {
    if (
      !Types.ObjectId.isValid(itineraryId) ||
      !Types.ObjectId.isValid(ownerId)
    )
      return null;
    const found = await this.itineraries
      .findOne(
        {
          _id: new Types.ObjectId(itineraryId),
          ownerId: new Types.ObjectId(ownerId),
          visibility: ItineraryVisibility.Public,
          isHidden: { $ne: true },
        },
        { title: 1 },
      )
      .lean<{ _id: Types.ObjectId; title: string }>()
      .exec();
    return found ? { id: found._id.toHexString(), title: found.title } : null;
  }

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
}
