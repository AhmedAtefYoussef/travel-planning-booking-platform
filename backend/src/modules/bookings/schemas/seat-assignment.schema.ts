import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';
import { SCHEMA_OPTIONS } from '../../../common/contracts';

export const SEAT_ASSIGNMENTS_COLLECTION = 'flight_seat_assignments';

/**
 * flight_seat_assignments (FLT-28): one seat of one passenger on one flight. Two unique indexes make
 * the choice concurrency-safe without a transaction: a seat of a flight cabin can belong to one
 * assignment, and a passenger has one seat per flight. A seat held by a booking that is no longer
 * active (expired, cancelled) is purged lazily by the seat service before it is offered again.
 */
@Schema({ ...SCHEMA_OPTIONS, collection: SEAT_ASSIGNMENTS_COLLECTION })
export class SeatAssignment {
  @Prop({ type: MongooseSchema.Types.ObjectId, required: true, index: true })
  bookingId!: Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.ObjectId, required: true })
  flightId!: Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.ObjectId, required: true })
  cabinId!: Types.ObjectId;

  /** Index of the passenger in the booking. */
  @Prop({ type: Number, required: true, min: 0 })
  passengerIndex!: number;

  /** Seat label such as "12C" (upper case). */
  @Prop({ type: String, required: true, match: /^[0-9]{1,4}[A-F]$/ })
  seat!: string;

  createdAt!: Date;
  updatedAt!: Date;
}

export type SeatAssignmentDocument = HydratedDocument<SeatAssignment>;
export const SeatAssignmentSchema =
  SchemaFactory.createForClass(SeatAssignment);

SeatAssignmentSchema.index(
  { flightId: 1, cabinId: 1, seat: 1 },
  { unique: true },
);
SeatAssignmentSchema.index(
  { bookingId: 1, flightId: 1, passengerIndex: 1 },
  { unique: true },
);
