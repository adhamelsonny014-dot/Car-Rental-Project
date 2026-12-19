import { IsIn, IsInt, IsMongoId, IsNotEmpty, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class CreateInvoiceDto {
  @IsMongoId() paymentId: string;
  @IsString() @IsNotEmpty() @MaxLength(64) bookingId: string;
  @IsString() @IsNotEmpty() @MaxLength(64) customerId: string;
  @IsIn(['rental', 'charge']) type: 'rental' | 'charge';
  @IsOptional() @IsString() @MaxLength(200) reason?: string;
  /** What the customer paid, VAT included, whole EGP. */
  @IsInt() @Min(1) amount: number;
}

export class MarkRefundedDto {
  @IsMongoId() paymentId: string;
}

