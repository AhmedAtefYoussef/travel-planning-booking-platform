import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';
import { SCHEMA_OPTIONS } from '../../../common/contracts';
import { FavouriteType } from '../favourite-type';

export const FAVOURITES_COLLECTION = 'favourites';

/**
 * favourites (BON-02). A user's saved hotel or public itinerary. The unique {userId, type, targetId}
 * index makes saving the same target twice a no-op, even for two simultaneous requests.
 */
@Schema({ ...SCHEMA_OPTIONS, collection: FAVOURITES_COLLECTION })
export class Favourite {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User', required: true })
  userId!: Types.ObjectId;

  @Prop({
    type: String,
    enum: Object.values(FavouriteType),
    required: true,
  })
  type!: FavouriteType;

  /** The hotel or itinerary id (which collection depends on `type`). */
  @Prop({ type: MongooseSchema.Types.ObjectId, required: true })
  targetId!: Types.ObjectId;

  createdAt!: Date;
  updatedAt!: Date;
}

export type FavouriteDocument = HydratedDocument<Favourite>;
export const FavouriteSchema = SchemaFactory.createForClass(Favourite);
FavouriteSchema.index({ userId: 1, type: 1, targetId: 1 }, { unique: true });
/** The newest-first list of one user. */
FavouriteSchema.index({ userId: 1, createdAt: -1 });
