import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { toJSON } from '../common/to-json';
import { ADDON_CODES, AddonCode, AddonType } from './rules';

/** insurance_db.addons: the catalog (CDW, SCDW, CHILD_SEAT, GPS, EXTRA_DRIVER). */
@Schema({ collection: 'addons', timestamps: true, toJSON })
export class Addon {
  @Prop({ required: true, unique: true, enum: ADDON_CODES }) code: AddonCode;
  @Prop({ required: true, trim: true }) name: string;
  @Prop({ required: true, enum: ['insurance', 'extra'] }) type: AddonType;
  /** Whole EGP per day. */
  @Prop({ required: true, min: 0 }) pricePerDay: number;
  @Prop({ default: '' }) description: string;
}
export type AddonDocument = HydratedDocument<Addon>;
export const AddonSchema = SchemaFactory.createForClass(Addon);

/** insurance_db.attachments: one add-on bought for one booking (price fixed at the time of purchase). */
@Schema({ collection: 'attachments', timestamps: { createdAt: true, updatedAt: false }, toJSON })
export class Attachment {
  @Prop({ required: true }) bookingId: string;
  @Prop({ required: true }) customerId: string;
  @Prop({ required: true, enum: ADDON_CODES }) code: AddonCode;
  @Prop({ required: true, min: 1 }) days: number;
  /** Whole EGP: pricePerDay x days. */
  @Prop({ required: true, min: 0 }) total: number;
  /** Id of the charge in payments-service (Member 3). */
  @Prop() chargeId?: string;
}
export type AttachmentDocument = HydratedDocument<Attachment>;
export const AttachmentSchema = SchemaFactory.createForClass(Attachment);
// The same add-on can't be bought twice for one booking; the unique index makes that race-free.
AttachmentSchema.index({ bookingId: 1, code: 1 }, { unique: true });
AttachmentSchema.index({ customerId: 1, createdAt: -1 });
