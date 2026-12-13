import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { toJSON } from '../common/to-json';
import { TIERS, Tier } from './tiers';

/** One line of an account's history. `bookingId` is what makes an award happen only once per trip. */
@Schema({ _id: false })
export class HistoryEntry {
  @Prop({ required: true, enum: ['trip'] }) type: 'trip';
  @Prop({ required: true, min: 0 }) points: number;
  @Prop({ required: true }) bookingId: string;
  @Prop({ required: true }) at: Date;
}
const HistoryEntrySchema = SchemaFactory.createForClass(HistoryEntry);

/** customerId is the auth-service user id (another database, so a plain string). */
@Schema({ collection: 'accounts', timestamps: true, toJSON })
export class LoyaltyAccount {
  @Prop({ required: true, unique: true }) customerId: string;
  @Prop({ required: true, default: 0, min: 0 }) points: number;
  @Prop({ required: true, enum: TIERS, default: 'bronze' }) tier: Tier;
  @Prop({ type: [HistoryEntrySchema], default: [] }) history: HistoryEntry[];
}
export type LoyaltyAccountDocument = HydratedDocument<LoyaltyAccount>;
export const LoyaltyAccountSchema = SchemaFactory.createForClass(LoyaltyAccount);

/** A message for one user, shown in the dashboard and pushed live through the SSE feed. */
@Schema({ collection: 'alerts', timestamps: { createdAt: true, updatedAt: false }, toJSON })
export class Alert {
  @Prop({ required: true }) userId: string;
  @Prop({ required: true, trim: true, maxlength: 60 }) type: string;
  @Prop({ required: true, trim: true, maxlength: 120 }) title: string;
  @Prop({ required: true, trim: true, maxlength: 500 }) message: string;
  @Prop({ required: true, default: false }) read: boolean;
  createdAt: Date;
}
export type AlertDocument = HydratedDocument<Alert>;
export const AlertSchema = SchemaFactory.createForClass(Alert);
// "my alerts, newest first" and "how many unread"
AlertSchema.index({ userId: 1, createdAt: -1 });
