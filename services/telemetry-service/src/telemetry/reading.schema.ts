import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { toJSON } from '../common/to-json';

@Schema({ timestamps: false, toJSON })
export class TelemetryReading {
  @Prop({ required: true, index: true })
  vehicleId!: string;

  @Prop({ required: true })
  lat!: number;

  @Prop({ required: true })
  lng!: number;

  @Prop({ required: true, min: 0 })
  speedKmh!: number;

  @Prop({ required: true, min: 0, max: 100 })
  fuelPct!: number;

  @Prop({ required: true, min: 0 })
  odometerKm!: number;

  @Prop({ required: true, default: () => new Date(), index: true })
  at!: Date;
}

export type TelemetryReadingDocument = HydratedDocument<TelemetryReading>;
export const TelemetryReadingSchema = SchemaFactory.createForClass(TelemetryReading);
TelemetryReadingSchema.index({ vehicleId: 1, at: -1 });

@Schema({ timestamps: false, toJSON })
export class VehicleLatestTelemetry {
  @Prop({ required: true, unique: true })
  vehicleId!: string;

  @Prop({ required: true })
  lat!: number;

  @Prop({ required: true })
  lng!: number;

  @Prop({ required: true, min: 0 })
  speedKmh!: number;

  @Prop({ required: true, min: 0, max: 100 })
  fuelPct!: number;

  @Prop({ required: true, min: 0 })
  odometerKm!: number;

  @Prop({ required: true })
  at!: Date;
}

export type VehicleLatestTelemetryDocument = HydratedDocument<VehicleLatestTelemetry>;
export const VehicleLatestTelemetrySchema = SchemaFactory.createForClass(VehicleLatestTelemetry);
