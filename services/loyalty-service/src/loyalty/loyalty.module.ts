import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { BookingClient, PaymentsClient } from './clients';
import { FeedService } from './feed.service';
import { InternalLoyaltyController, LoyaltyController } from './loyalty.controller';
import { LoyaltyService } from './loyalty.service';
import { Alert, AlertSchema, LoyaltyAccount, LoyaltyAccountSchema } from './schemas';

/** Module (NestJS building block): schemas, service, live feed, teammate clients and the two controllers. */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: LoyaltyAccount.name, schema: LoyaltyAccountSchema },
      { name: Alert.name, schema: AlertSchema },
    ]),
  ],
  controllers: [LoyaltyController, InternalLoyaltyController],
  providers: [LoyaltyService, FeedService, BookingClient, PaymentsClient],
})
export class LoyaltyModule {}
