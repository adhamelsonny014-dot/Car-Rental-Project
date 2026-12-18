import { IsIn, IsInt, IsISO8601, IsMongoId, IsNotEmpty, IsString, MaxLength, Min } from 'class-validator';

export const WEBHOOK_TYPES = ['deposit.captured', 'charge.captured', 'payment.failed', 'refund.settled'] as const;
export type WebhookType = (typeof WEBHOOK_TYPES)[number];

/** Body the provider sends: { id, type, paymentId, amount, at } */
export class ProviderEventDto {
  @IsString() @IsNotEmpty() @MaxLength(100) id: string;
  @IsIn(WEBHOOK_TYPES) type: WebhookType;
  @IsMongoId() paymentId: string;
  @IsInt() @Min(0) amount: number;
  @IsISO8601() at: string;
}
