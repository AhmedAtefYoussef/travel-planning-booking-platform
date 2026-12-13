import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';
import { BookingStatus, SCHEMA_OPTIONS } from '../../../common/contracts';
import { BOOKING_STATUS, MINOR_AMOUNT } from './booking-fields';
import { FlightSegment } from './flight-booking.schema';

export const FLIGHT_CHANGES_COLLECTION = 'flight_booking_changes';

/**
 * FLT-27: one change of a Confirmed flight booking (a new flight or date for one segment, same route,
 * cabin and airline). It is created together with the hold on the new seats and ends in one of:
 * CONFIRMED (swapped in), EXPIRED (never paid, new seats released) or, for a lower or equal fare,
 * CONFIRMED at once. The booking itself stays CONFIRMED on its old flight until the swap, so it can
 * never be left half changed.
 *
 * At most one change per booking (unique `bookingId`): with one change every refund maps to exactly one
 * slot and one PaymentIntent (refunds are unique per {bookingType, bookingId}, ADR-0003).
 */
@Schema({ ...SCHEMA_OPTIONS, collection: FLIGHT_CHANGES_COLLECTION })
export class FlightChange {
  @Prop({ type: MongooseSchema.Types.ObjectId, required: true })
  bookingId!: Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.ObjectId, required: true })
  userId!: Types.ObjectId;

  /** Which segment moves: 0 outbound, 1 return. */
  @Prop({ type: Number, required: true, min: 0, max: 1 })
  segmentIndex!: number;

  /** What the segment was, so the old seats can be given back and the swap can be checked. */
  @Prop({ type: MongooseSchema.Types.ObjectId, required: true })
  oldFlightId!: Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.ObjectId, required: true })
  oldCabinId!: Types.ObjectId;

  @Prop({ type: String, required: true })
  oldFlightNumber!: string;

  @Prop({ type: Number, required: true, min: 1 })
  seats!: number;

  /** The segment as it will be after the swap (the new flight, held now). */
  @Prop({ type: Object, required: true })
  newSegment!: FlightSegment;

  /** Signed: positive is paid through Stripe, negative is refunded, zero changes hands nothing. */
  @Prop({
    type: Number,
    required: true,
    validate: { validator: Number.isSafeInteger, message: 'whole minor units' },
  })
  differenceMinor!: number;

  @Prop(MINOR_AMOUNT)
  newTotalMinor!: number;

  @Prop({ type: String, required: true })
  currency!: string;

  @Prop(BOOKING_STATUS)
  status!: BookingStatus;

  /** The 10 minutes to pay a higher fare; for an immediate change it is the moment of the change. */
  @Prop({ type: Date, required: true })
  holdExpiresAt!: Date;

  @Prop({ type: MongooseSchema.Types.ObjectId })
  paymentId?: Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.ObjectId })
  refundId?: Types.ObjectId;

  @Prop({ type: Date })
  confirmedAt?: Date;

  /**
   * True while this change counts as the booking's one change: pending or confirmed. An expired attempt is
   * set to false in the same update, so a declined card does not use the change up.
   */
  @Prop({ type: Boolean, default: true })
  live!: boolean;
}

export type FlightChangeDocument = HydratedDocument<FlightChange>;
export const FlightChangeSchema = SchemaFactory.createForClass(FlightChange);
// One live change per booking (FLT-27); expired attempts stay as history and do not count.
FlightChangeSchema.index(
  { bookingId: 1 },
  {
    unique: true,
    name: 'one_live_change_per_booking',
    partialFilterExpression: { live: true },
  },
);
FlightChangeSchema.index({ status: 1, holdExpiresAt: 1 });
