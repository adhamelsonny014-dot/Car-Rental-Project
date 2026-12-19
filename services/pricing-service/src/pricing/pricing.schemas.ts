import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { toJSON } from '../common/to-json';

// Seasonal price multiplier applied when a rental day falls within [from, to].
@Schema({ collection: 'seasons', timestamps: true, toJSON })
export class Season {
  @Prop({ required: true, trim: true, unique: true })
  name: string;

  @Prop({ required: true })
  from: Date;

  @Prop({ required: true })
  to: Date;

  @Prop({ required: true, min: 0.1 })
  multiplier: number;
}
export type SeasonDocument = HydratedDocument<Season>;
export const SeasonSchema = SchemaFactory.createForClass(Season);

// Global pricing settings such as the weekend multiplier for Fri/Sat.
@Schema({ collection: 'pricing_settings', timestamps: true, toJSON })
export class PricingSetting {
  @Prop({ required: true, unique: true })
  key: string;

  @Prop({ required: true, min: 0.1 })
  value: number;
}
export type PricingSettingDocument = HydratedDocument<PricingSetting>;
export const PricingSettingSchema = SchemaFactory.createForClass(PricingSetting);

// Discount coupon supporting either percentage off or fixed EGP amount off.
@Schema({ collection: 'coupons', timestamps: true, toJSON })
export class Coupon {
  @Prop({ required: true, unique: true, uppercase: true, trim: true })
  code: string;

  @Prop({ min: 1, max: 90 })
  percentOff?: number;

  @Prop({ min: 1 })
  amountOff?: number;

  @Prop({ required: true })
  validFrom: Date;

  @Prop({ required: true })
  validTo: Date;

  @Prop({ required: true, min: 1 })
  maxUses: number;

  @Prop({ required: true, default: 0, min: 0 })
  used: number;

  @Prop({ required: true, default: true })
  active: boolean;
}
export type CouponDocument = HydratedDocument<Coupon>;
export const CouponSchema = SchemaFactory.createForClass(Coupon);
