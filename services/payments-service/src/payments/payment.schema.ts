import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export const PAYMENT_TYPES = ['rental', 'charge'] as const;
export type PaymentType = (typeof PAYMENT_TYPES)[number];
export const PAYMENT_STATUSES = ['pending', 'captured', 'failed', 'refunded'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

@Schema({ _id: false })
export class PaymentEvent {
  @Prop({ required: true }) type: string;
  @Prop({ required: true }) at: Date;
}
const PaymentEventSchema = SchemaFactory.createForClass(PaymentEvent);

@Schema({ timestamps: true })
export class Payment {
  @Prop({ required: true, index: true }) bookingId: string;
  @Prop({ required: true, index: true }) customerId: string;
  @Prop({ type: String, required: true, enum: PAYMENT_TYPES }) type: PaymentType;
  @Prop() reason?: string;
  /** Whole Egyptian pounds (EGP). */
  @Prop({ required: true, min: 1 }) amount: number;
  @Prop({ type: String, enum: PAYMENT_STATUSES, default: 'pending', index: true }) status: PaymentStatus;
  /** The payment provider's own reference for this payment. */
  @Prop({ required: true }) providerRef: string;
  @Prop({ type: [PaymentEventSchema], default: [] }) events: PaymentEvent[];
  /** Makes "rental payment for booking X" unique while it is pending or captured. Removed when the payment fails. */
  @Prop() idempotencyKey?: string;
  /** Set once the invoice exists and (for rentals) the booking is confirmed. */
  @Prop() fulfilledAt?: Date;
  @Prop() refundRequestedAt?: Date;
  @Prop() refundedAt?: Date;
}

export type PaymentDocument = HydratedDocument<Payment>;
export const PaymentSchema = SchemaFactory.createForClass(Payment);
PaymentSchema.index({ idempotencyKey: 1 }, { unique: true, sparse: true });
