import { Role } from '@app/common';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type UserStatus = 'active' | 'disabled';

/** JSON output: `id` instead of `_id`, never the password hash. */
const toJSON = {
  versionKey: false,
  transform: (_doc: unknown, ret: any) => {
    ret.id = String(ret._id);
    delete ret._id;
    delete ret.passwordHash;
    return ret;
  },
};

@Schema({ collection: 'users', timestamps: true, toJSON })
export class User {
  @Prop({ required: true, unique: true, lowercase: true, trim: true })
  email: string;

  @Prop({ required: true })
  passwordHash: string;

  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ required: true, enum: Object.values(Role), default: Role.CUSTOMER, index: true })
  role: Role;

  @Prop({ required: true, enum: ['active', 'disabled'], default: 'active' })
  status: UserStatus;
}
export type UserDocument = HydratedDocument<User>;
export const UserSchema = SchemaFactory.createForClass(User);

/** One row per issued refresh token. Only the SHA-256 hash is stored; Mongo deletes expired rows (TTL index). */
@Schema({ collection: 'refresh_tokens', timestamps: { createdAt: true, updatedAt: false } })
export class RefreshToken {
  @Prop({ required: true, index: true })
  userId: string;

  @Prop({ required: true, unique: true })
  tokenHash: string;

  @Prop({ required: true, expires: 0 })
  expiresAt: Date;

  @Prop({ type: Date, default: null })
  revokedAt: Date | null;

  /** True when revoked by a refresh (replaced by a newer token), as opposed to logout / password change / disable. */
  @Prop({ default: false })
  rotated: boolean;
}
export const RefreshTokenSchema = SchemaFactory.createForClass(RefreshToken);
