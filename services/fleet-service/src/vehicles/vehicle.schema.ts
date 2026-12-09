import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { toJSON } from '../common/to-json';
import { CATEGORIES, Category, VEHICLE_STATUSES, VehicleStatus } from './vehicle-status';

@Schema({ collection: 'vehicles', timestamps: true, toJSON })
export class Vehicle {
  @Prop({ required: true, trim: true }) make: string;
  @Prop({ required: true, trim: true }) model: string;
  @Prop({ required: true }) year: number;
  @Prop({ required: true, enum: CATEGORIES }) category: Category;

  /** Licence plate, stored upper-case so "abc 123" and "ABC 123" are the same car. */
  @Prop({ required: true, unique: true, uppercase: true, trim: true }) plate: string;

  @Prop({ required: true }) seats: number;
  @Prop({ required: true, enum: ['automatic', 'manual'] }) transmission: 'automatic' | 'manual';
  @Prop({ required: true, enum: ['petrol', 'diesel', 'hybrid', 'electric'] }) fuel: 'petrol' | 'diesel' | 'hybrid' | 'electric';

  /** Whole Egyptian pounds per day. */
  @Prop({ required: true, min: 1 }) dailyRate: number;

  /** Id of a branch in branches-service (another database, so a string, not a Mongo reference). */
  @Prop({ required: true }) branchId: string;

  @Prop({ required: true, enum: VEHICLE_STATUSES, default: 'available' }) status: VehicleStatus;

  /** Why the status last changed, e.g. "booking 66f..." or "oil change" (optional, from the caller). */
  @Prop() statusReason?: string;

  @Prop({ type: [String], default: [] }) imageUrls: string[];
}
export type VehicleDocument = HydratedDocument<Vehicle>;
export const VehicleSchema = SchemaFactory.createForClass(Vehicle);
// The catalog and the waitlist always filter by these.
VehicleSchema.index({ branchId: 1, category: 1, status: 1 });
