import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { toJSON } from '../common/to-json';

@Schema({ _id: false })
export class GeoPoint {
  @Prop({ required: true, min: -90, max: 90 }) lat: number;
  @Prop({ required: true, min: -180, max: 180 }) lng: number;
}

@Schema({ collection: 'branches', timestamps: true, toJSON })
export class Branch {
  @Prop({ required: true, trim: true, unique: true })
  name: string;

  @Prop({ required: true, trim: true, index: true })
  city: string;

  @Prop({ required: true, trim: true })
  address: string;

  @Prop({ type: GeoPoint, required: true })
  location: GeoPoint;

  /** Most cars this branch can hold; fleet-service checks it before assigning a car here. */
  @Prop({ required: true, min: 1 })
  capacity: number;

  /** Free text, e.g. "Daily 08:00-22:00". */
  @Prop({ required: true, trim: true })
  openingHours: string;
}
export type BranchDocument = HydratedDocument<Branch>;
export const BranchSchema = SchemaFactory.createForClass(Branch);
