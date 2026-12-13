import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';
import { SCHEMA_OPTIONS } from '../../../common/contracts';

export const FAVOURITES_COLLECTION = 'favourites';

/** What a registered user can save (BON-02): hotels (HTL-11) and public itineraries (ITN-21). */
export enum FavouriteType {
  Hotel = 'HOTEL',
  Itinerary = 'ITINERARY',
}

/**
 * favourites (BON-02): one saved hotel or public itinerary of one user. Saving the same item twice
 * keeps a single row (unique index). The item itself is not copied: the list reads it live, so a
 * hotel that is deactivated or an itinerary made private shows as no longer available.
 */
@Schema({ ...SCHEMA_OPTIONS, collection: FAVOURITES_COLLECTION })
export class Favourite {
  @Prop({ type: MongooseSchema.Types.ObjectId, required: true })
  userId!: Types.ObjectId;

  @Prop({ type: String, enum: Object.values(FavouriteType), required: true })
  type!: FavouriteType;

  @Prop({ type: MongooseSchema.Types.ObjectId, required: true })
  targetId!: Types.ObjectId;

  createdAt!: Date;
  updatedAt!: Date;
}

export type FavouriteDocument = HydratedDocument<Favourite>;
export const FavouriteSchema = SchemaFactory.createForClass(Favourite);

// One row per user and item; also serves "is this saved?" lookups.
FavouriteSchema.index({ userId: 1, type: 1, targetId: 1 }, { unique: true });
// Serves the list, newest first, with or without the type filter.
FavouriteSchema.index({ userId: 1, createdAt: -1, _id: -1 });
FavouriteSchema.index({ userId: 1, type: 1, createdAt: -1, _id: -1 });
