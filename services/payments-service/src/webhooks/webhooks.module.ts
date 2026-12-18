import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ClientsModule } from '../clients/clients.module';
import { PaymentsModule } from '../payments/payments.module';
import { WebhookEvent, WebhookEventSchema } from './webhook-event.schema';
import { WebhooksController } from './webhooks.controller';
import { WebhooksService } from './webhooks.service';

@Module({
  imports: [PaymentsModule, ClientsModule, MongooseModule.forFeature([{ name: WebhookEvent.name, schema: WebhookEventSchema }])],
  controllers: [WebhooksController],
  providers: [WebhooksService],
})
export class WebhooksModule {}
