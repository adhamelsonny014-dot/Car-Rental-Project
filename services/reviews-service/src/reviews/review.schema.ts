import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { toJSON } from '../common/to-json';

/**
 * One review per finished trip. Ids of the car, branch, customer and booking are plain strings:
 * those records live in other services' databases, so they cannot be Mongo references.
 */
@Schema({ collection: 'reviews', timestamps: { createdAt: true, updatedAt: false }, toJSON })
export class Review {
  /** The unique index is what really guarantees "one review per trip", even for two simultaneous requests. */
  @Prop({ required: true, unique: true }) bookingId: string;
  @Prop({ required: true, index: true }) customerId: string;
  @Prop({ required: true }) vehicleId: string;
  @Prop({ required: true }) branchId: string;
  @Prop({ required: true, min: 1, max: 5 }) carRating: number;
  @Prop({ required: true, min: 1, max: 5 }) branchRating: number;
  @Prop({ default: '', trim: true, maxlength: 1000 }) comment: string;
  createdAt: Date;
}
export type ReviewDocument = HydratedDocument<Review>;
export const ReviewSchema = SchemaFactory.createForClass(Review);
// The public lists (newest first) and the rating averages always filter by car or branch.
ReviewSchema.index({ vehicleId: 1, createdAt: -1 });
ReviewSchema.index({ branchId: 1, createdAt: -1 });
