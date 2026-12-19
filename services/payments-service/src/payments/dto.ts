import { IsInt, IsNotEmpty, IsString, MaxLength, Min } from 'class-validator';

export class CreateDepositDto {
  @IsString() @IsNotEmpty() @MaxLength(64) bookingId: string;
  @IsString() @IsNotEmpty() @MaxLength(64) customerId: string;
  /** Whole EGP: the booking total. */
  @IsInt() @Min(1) amount: number;
}

export class CreateChargeDto extends CreateDepositDto {
  @IsString() @IsNotEmpty() @MaxLength(200) reason: string;
}

export class RefundDto {
  @IsString() @IsNotEmpty() @MaxLength(64) bookingId: string;
}

export class BookingQueryDto {
  @IsString() @IsNotEmpty() @MaxLength(64) bookingId: string;
}
