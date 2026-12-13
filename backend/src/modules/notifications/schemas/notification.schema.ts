import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';
import { NotificationType, SCHEMA_OPTIONS } from '../../../common/contracts';

export const NOTIFICATIONS_COLLECTION = 'notifications';
export const TITLE_MAX = 120;
export const BODY_MAX = 1000;
/** A frontend route such as /bookings/flights/<id>; "//host" would leave the app, so it is refused. */
export const LINK_PATTERN = /^\/(?!\/)/;

/** GEN-01-B: where the email copy of a notification is. */
export enum EmailStatus {
  Pending = 'PENDING',
  Sent = 'SENT',
  /** Gave up after the last attempt; lastError says why. */
  Failed = 'FAILED',
  /** Nothing to send to (the account or its email is gone). */
  Skipped = 'SKIPPED',
}

/**
 * GEN-01-B outbox entry, written with the notification in the producer's transaction, so an email is
 * only ever sent for a change that committed. Notifications written while SMTP was off have none.
 */
@Schema({ _id: false })
export class NotificationEmail {
  @Prop({ type: String, enum: Object.values(EmailStatus), required: true })
  status!: EmailStatus;

  /** Send attempts so far, counted when one is claimed. */
  @Prop({ type: Number, required: true, default: 0, min: 0 })
  attempts!: number;

  /** Not before this time: the retry backoff, or the lease of the attempt in progress. */
  @Prop({ type: Date, required: true })
  nextAttemptAt!: Date;

  @Prop({ type: Date, default: null })
  sentAt!: Date | null;

  /** Short reason of the last failure (no credentials, no message body). */
  @Prop({ type: String, default: null, maxlength: 300 })
  lastError!: string | null;
}
export const NotificationEmailSchema =
  SchemaFactory.createForClass(NotificationEmail);

/**
 * notifications (GEN-01): one in-app message to one user, written by other modules through
 * NOTIFICATIONS_SERVICE inside their own transaction. readAt is null until the user reads it.
 */
@Schema({ ...SCHEMA_OPTIONS, collection: NOTIFICATIONS_COLLECTION })
export class Notification {
  @Prop({ type: MongooseSchema.Types.ObjectId, required: true })
  userId!: Types.ObjectId;

  @Prop({
    type: String,
    enum: Object.values(NotificationType),
    required: true,
  })
  type!: NotificationType;

  @Prop({ type: String, required: true, trim: true, maxlength: TITLE_MAX })
  title!: string;

  @Prop({ type: String, required: true, trim: true, maxlength: BODY_MAX })
  body!: string;

  @Prop({ type: String, match: LINK_PATTERN })
  link?: string;

  @Prop({ type: Date, default: null })
  readAt!: Date | null;

  @Prop({ type: NotificationEmailSchema, default: undefined })
  email?: NotificationEmail;

  createdAt!: Date;
  updatedAt!: Date;
}

export type NotificationDocument = HydratedDocument<Notification>;
export const NotificationSchema = SchemaFactory.createForClass(Notification);

// Serves the unread count, read-all and the unread=true list for one user.
NotificationSchema.index({ userId: 1, readAt: 1, createdAt: -1 });
// Serves the list's sort (createdAt, then _id as the tie-break) without an in-memory sort.
NotificationSchema.index({ userId: 1, createdAt: -1, _id: -1 });
// GEN-01-B: the email job's queue; only pending entries are indexed, so sent ones cost nothing.
NotificationSchema.index(
  { 'email.nextAttemptAt': 1 },
  { partialFilterExpression: { 'email.status': EmailStatus.Pending } },
);
