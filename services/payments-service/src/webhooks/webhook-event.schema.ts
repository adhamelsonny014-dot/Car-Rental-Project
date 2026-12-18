import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

/** One row per fully processed webhook event id. A second delivery of the same id is ignored. */
@Schema({ timestamps: true })
export class WebhookEvent {
  @Prop({ required: true, unique: true }) eventId: string;
  @Prop({ required: true }) type: string;
  @Prop({ required: true }) paymentId: string;
}
export const WebhookEventSchema = SchemaFactory.createForClass(WebhookEvent);
