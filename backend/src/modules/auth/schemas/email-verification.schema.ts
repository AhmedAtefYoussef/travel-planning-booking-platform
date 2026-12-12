import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';
import { SCHEMA_OPTIONS } from '../../../common/contracts';

export const EMAIL_VERIFICATIONS_COLLECTION = 'email_verifications';

/**
 * email_verifications (ACC-02): the one pending verification link of an account. Like ACC-07 resets,
 * only the SHA-256 of the token is stored and a newer link overwrites the row (unique userId), which
 * cancels the older one. Using a link stamps usedAt (single use).
 */
@Schema({ ...SCHEMA_OPTIONS, collection: EMAIL_VERIFICATIONS_COLLECTION })
export class EmailVerification {
  @Prop({ type: MongooseSchema.Types.ObjectId, required: true, unique: true })
  userId!: Types.ObjectId;

  @Prop({
    type: String,
    required: true,
    unique: true,
    match: /^[a-f0-9]{64}$/,
  })
  tokenHash!: string;

  @Prop({ type: Date, required: true })
  expiresAt!: Date;

  @Prop({ type: Date, default: null })
  usedAt!: Date | null;

  createdAt!: Date;
  updatedAt!: Date;
}

export type EmailVerificationDocument = HydratedDocument<EmailVerification>;
export const EmailVerificationSchema =
  SchemaFactory.createForClass(EmailVerification);

// MongoDB removes a link a day after it expired; the service checks expiresAt itself.
EmailVerificationSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 24 * 60 * 60 },
);
