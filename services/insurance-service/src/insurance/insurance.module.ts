import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { BookingClient, PaymentsClient } from './clients';
import { InsuranceController } from './insurance.controller';
import { InsuranceService } from './insurance.service';
import { Addon, AddonSchema, Attachment, AttachmentSchema } from './schemas';

/** Module (NestJS building block): add-on catalog, attachments, the teammate clients and the controller. */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Addon.name, schema: AddonSchema },
      { name: Attachment.name, schema: AttachmentSchema },
    ]),
  ],
  controllers: [InsuranceController],
  providers: [InsuranceService, BookingClient, PaymentsClient],
})
export class InsuranceModule {}
