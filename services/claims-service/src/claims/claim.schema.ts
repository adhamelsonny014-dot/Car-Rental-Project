import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { toJSON } from '../common/to-json';
import { CLAIM_STATUSES, CLAIM_TYPES, ClaimStatus, ClaimType } from './rules';

@Schema({ _id: false })
export class HistoryEntry {
  @Prop({ required: true, enum: CLAIM_STATUSES }) status: ClaimStatus;
  @Prop({ required: true, default: () => new Date() }) at: Date;
  /** Who made the change (customer for submitted, the adjuster afterwards). */
  @Prop() by?: string;
  @Prop() note?: string;
}
const HistoryEntrySchema = SchemaFactory.createForClass(HistoryEntry);

/** claims_db.claims: an accident report (damage) or a traffic ticket (traffic_fine) for one booking. */
@Schema({ collection: 'claims', timestamps: true, toJSON })
export class Claim {
  @Prop({ required: true }) bookingId: string;
  @Prop({ required: true }) customerId: string;
  @Prop({ required: true }) vehicleId: string;
  @Prop({ required: true, enum: CLAIM_TYPES }) type: ClaimType;
  @Prop({ required: true, trim: true }) description: string;
  @Prop({ type: [String], default: [] }) photoUrls: string[];

  /** Whole EGP: the assessed damage, or the fine. 0 until staff decide (fines: set when filed). */
  @Prop({ required: true, min: 0, default: 0 }) amount: number;
  /** Whole EGP: the most the customer pays for damage (from the cover on the booking). 0 for fines. */
  @Prop({ required: true, min: 0, default: 0 }) deductible: number;
  /** Fines only, e.g. "speeding": becomes the payment reason "fine:speeding". */
  @Prop() fineReason?: string;

  @Prop({ required: true, enum: CLAIM_STATUSES, default: 'submitted' }) status: ClaimStatus;
  /** The staff member who reviews it. */
  @Prop() adjusterId?: string;
  @Prop() decisionNote?: string;
  /** Set when charged: what Payments (Member 3) was asked for and its payment id. */
  @Prop() chargedAmount?: number;
  @Prop() chargeId?: string;
  /** True only while a charge request to Payments is running (prevents a double charge). */
  @Prop() charging?: boolean;

  @Prop({ type: [HistoryEntrySchema], default: [] }) history: HistoryEntry[];

  /** Set by timestamps: true; the poller shows it. */
  updatedAt?: Date;
  createdAt?: Date;
}
export type ClaimDocument = HydratedDocument<Claim>;
export const ClaimSchema = SchemaFactory.createForClass(Claim);
ClaimSchema.index({ customerId: 1, createdAt: -1 });
ClaimSchema.index({ status: 1, createdAt: -1 });
