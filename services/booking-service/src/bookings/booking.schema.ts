import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { toJSON } from '../common/to-json';
import { BOOKING_STATUSES, BookingStatus } from './booking-status';

@Schema({ _id: false })
export class BookingQuote {
  @Prop({ required: true }) days: number;
  @Prop({ required: true }) subtotal: number;
  @Prop({ required: true }) discount: number;
  @Prop({ required: true }) total: number;
}

@Schema({ _id: false })
export class BookingExtra {
  @Prop({ required: true }) code: string;
  @Prop({ required: true }) name: string;
  @Prop({ required: true }) total: number;
}

@Schema({ _id: false })
export class StatusHistoryEntry {
  @Prop({ required: true, enum: BOOKING_STATUSES }) status: BookingStatus;
  @Prop({ required: true }) at: Date;
  @Prop() message?: string;
}

// Main booking document stored in booking_db.
@Schema({ collection: 'bookings', timestamps: true, toJSON })
export class Booking {
  @Prop({ required: true, index: true })
  customerId: string;

  @Prop({ required: true, index: true })
  vehicleId: string;

  @Prop({ required: true })
  branchId: string;

  @Prop({ required: true })
  startDate: Date;

  @Prop({ required: true })
  endDate: Date;

  @Prop({ required: true, enum: BOOKING_STATUSES, default: 'pending' })
  status: BookingStatus;

  @Prop({ type: BookingQuote, required: true })
  quote: BookingQuote;

  @Prop({ type: [BookingExtra], default: [] })
  extras: BookingExtra[];

  // Total in whole EGP (quote.total + sum of extras).
  @Prop({ required: true, min: 0 })
  total: number;

  @Prop()
  couponCode?: string;

  @Prop({ type: [StatusHistoryEntry], default: [] })
  statusHistory: StatusHistoryEntry[];
}

export type BookingDocument = HydratedDocument<Booking>;
export const BookingSchema = SchemaFactory.createForClass(Booking);
BookingSchema.index({ customerId: 1, createdAt: -1 });
