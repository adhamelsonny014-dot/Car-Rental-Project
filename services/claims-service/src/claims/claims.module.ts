import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Claim, ClaimSchema } from './claim.schema';
import { ClaimsController } from './claims.controller';
import { ClaimsService } from './claims.service';
import { BookingClient, PaymentsClient } from './clients';

/** Module (NestJS building block): the claim schema, service, teammate clients and controller. */
@Module({
  imports: [MongooseModule.forFeature([{ name: Claim.name, schema: ClaimSchema }])],
  controllers: [ClaimsController],
  providers: [ClaimsService, BookingClient, PaymentsClient],
})
export class ClaimsModule {}
