import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';
import { SCHEMA_OPTIONS } from '../../../common/contracts';

export const PASSWORD_RESETS_COLLECTION = 'password_resets';

/**
 * password_resets (ACC-07): the one pending reset link of an account. Only the SHA-256 of the token is
 * stored, so a database read never yields a usable link. A newer request overwrites the row (the
 * unique userId), which invalidates the older link; using a link stamps usedAt (single use).
 */
@Schema({ ...SCHEMA_OPTIONS, collection: PASSWORD_RESETS_COLLECTION })
export class PasswordReset {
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

export type PasswordResetDocument = HydratedDocument<PasswordReset>;
export const PasswordResetSchema = SchemaFactory.createForClass(PasswordReset);

// MongoDB removes a link a day after it expired; the service checks expiresAt itself.
PasswordResetSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 24 * 60 * 60 },
);
