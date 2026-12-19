import { PaginationQueryDto } from '@app/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize, IsArray, IsIn, IsInt, IsMongoId, IsOptional, IsString, IsUrl, Matches, Max, MaxLength, Min, MinLength,
} from 'class-validator';
import { CLAIM_STATUSES, CLAIM_TYPES, ClaimStatus, ClaimType } from './rules';

/** DTO (NestJS building block): POST /claims, a customer's accident report. */
export class CreateClaimDto {
  @ApiProperty({ example: '6750f0c2a1b2c3d4e5f60718' }) @IsMongoId()
  bookingId: string;

  @ApiProperty({ example: 'Scratched the rear bumper while parking in Zamalek.' }) @IsString() @MinLength(10) @MaxLength(2000)
  description: string;

  @ApiPropertyOptional({ type: [String], example: ['https://example.com/bumper.jpg'] })
  @IsOptional() @IsArray() @ArrayMaxSize(10) @IsUrl({ protocols: ['http', 'https'] }, { each: true })
  photoUrls?: string[];
}

/** POST /claims/fines (staff): a traffic ticket received for a booking. */
export class CreateFineDto {
  @ApiProperty({ example: '6750f0c2a1b2c3d4e5f60718' }) @IsMongoId()
  bookingId: string;

  @ApiProperty({ example: 'speeding', description: 'short code, becomes the payment reason fine:<reason>' })
  @Matches(/^[a-z0-9_-]{2,30}$/, { message: 'reason must be 2-30 lower-case letters, digits, _ or -' })
  reason: string;

  @ApiProperty({ example: 1500, description: 'whole EGP' }) @IsInt() @Min(1) @Max(1_000_000)
  amount: number;

  @ApiProperty({ example: '92 km/h in a 60 zone, Ring Road, 2026-12-02 14:10' }) @IsString() @MinLength(5) @MaxLength(2000)
  description: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional() @IsArray() @ArrayMaxSize(10) @IsUrl({ protocols: ['http', 'https'] }, { each: true })
  photoUrls?: string[];
}

/** PATCH /claims/:id/decision { decision: approved | rejected, amount, note }. */
export class DecisionDto {
  @ApiProperty({ enum: ['approved', 'rejected'] }) @IsIn(['approved', 'rejected'])
  decision: 'approved' | 'rejected';

  @ApiPropertyOptional({ example: 4500, description: 'whole EGP; required to approve a damage claim (the assessed damage), optional for a fine' })
  @IsOptional() @IsInt() @Min(0) @Max(1_000_000)
  amount?: number;

  @ApiPropertyOptional({ example: 'Photos match the report.' }) @IsOptional() @IsString() @MaxLength(1000)
  note?: string;
}

export class ListClaimsQuery extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: CLAIM_STATUSES }) @IsOptional() @IsIn(CLAIM_STATUSES)
  status?: ClaimStatus;

  @ApiPropertyOptional({ enum: CLAIM_TYPES }) @IsOptional() @IsIn(CLAIM_TYPES)
  type?: ClaimType;

  @ApiPropertyOptional() @IsOptional() @IsMongoId()
  bookingId?: string;
}
