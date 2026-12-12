import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { FleetClient } from './fleet.client';
import { InternalPricingController, PricingController } from './pricing.controller';
import { Coupon, CouponSchema, PricingSetting, PricingSettingSchema, Season, SeasonSchema } from './pricing.schemas';
import { PricingService } from './pricing.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Season.name, schema: SeasonSchema },
      { name: Coupon.name, schema: CouponSchema },
      { name: PricingSetting.name, schema: PricingSettingSchema },
    ]),
  ],
  controllers: [PricingController, InternalPricingController],
  providers: [PricingService, FleetClient],
})
export class PricingModule {}
