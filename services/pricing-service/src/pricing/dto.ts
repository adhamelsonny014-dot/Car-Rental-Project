import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { IsBoolean, IsDateString, IsInt, IsMongoId, IsNumber, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

// Query parameters for the public GET /pricing/quote endpoint.
export class PublicQuoteQuery {
  @ApiProperty({ example: '6750f0c2a1b2c3d4e5f60718' })
  @IsMongoId()
  vehicleId: string;

  @ApiProperty({ example: '2026-06-01' })
  @IsDateString()
  from: string;

  @ApiProperty({ example: '2026-06-05' })
  @IsDateString()
  to: string;

  @ApiPropertyOptional({ example: 'SUMMER10' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  coupon?: string;
}

// Request body for internal POST /internal/pricing/quote called by booking-service.
export class InternalQuoteDto {
  @ApiProperty({ example: 1200 })
  @IsInt()
  @Min(1)
  dailyRate: number;

  @ApiProperty({ example: 'compact' })
  @IsString()
  @MinLength(1)
  category: string;

  @ApiProperty({ example: '2026-06-01' })
  @IsDateString()
  startDate: string;

  @ApiProperty({ example: '2026-06-05' })
  @IsDateString()
  endDate: string;

  @ApiPropertyOptional({ example: 'SUMMER10' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  couponCode?: string;
}

// Body for creating a seasonal pricing rule.
export class CreateSeasonDto {
  @ApiProperty({ example: 'Summer Peak' })
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  name: string;

  @ApiProperty({ example: '2026-06-01' })
  @IsDateString()
  from: string;

  @ApiProperty({ example: '2026-08-31' })
  @IsDateString()
  to: string;

  @ApiProperty({ example: 1.25 })
  @IsNumber()
  @Min(0.1)
  @Max(10)
  multiplier: number;
}

// Body for updating an existing season.
export class UpdateSeasonDto extends PartialType(CreateSeasonDto) {}

// Body for creating a discount coupon.
export class CreateCouponDto {
  @ApiProperty({ example: 'WELCOME10' })
  @IsString()
  @MinLength(2)
  @MaxLength(32)
  code: string;

  @ApiPropertyOptional({ example: 10 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(90)
  percentOff?: number;

  @ApiPropertyOptional({ example: 200 })
  @IsOptional()
  @IsInt()
  @Min(1)
  amountOff?: number;

  @ApiProperty({ example: '2026-01-01' })
  @IsDateString()
  validFrom: string;

  @ApiProperty({ example: '2026-12-31' })
  @IsDateString()
  validTo: string;

  @ApiProperty({ example: 100 })
  @IsInt()
  @Min(1)
  maxUses: number;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

// Body for updating a coupon.
export class UpdateCouponDto extends PartialType(CreateCouponDto) {}
