import { PaginationQueryDto } from '@app/common';
import { ApiProperty, ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import {
  ArrayMaxSize, IsArray, IsIn, IsInt, IsMongoId, IsOptional, IsString, IsUrl, Matches, Max, MaxLength, Min, MinLength,
} from 'class-validator';
import { CATEGORIES, Category, VEHICLE_STATUSES, VehicleStatus } from './vehicle-status';

/** DTO (NestJS building block): body of POST /vehicles, validated by the global ValidationPipe. */
export class CreateVehicleDto {
  @ApiProperty({ example: 'Toyota' }) @IsString() @MinLength(1) @MaxLength(40)
  make: string;

  @ApiProperty({ example: 'Corolla' }) @IsString() @MinLength(1) @MaxLength(40)
  model: string;

  @ApiProperty({ example: 2023 }) @IsInt() @Min(1990) @Max(new Date().getFullYear() + 1)
  year: number;

  @ApiProperty({ enum: CATEGORIES }) @IsIn(CATEGORIES)
  category: Category;

  @ApiProperty({ example: 'ABC 1234' }) @IsString() @Matches(/^[A-Za-z0-9\u0600-\u06FF -]{2,15}$/, { message: 'plate must be 2-15 letters, digits, spaces or dashes' })
  plate: string;

  @ApiProperty({ example: 5 }) @IsInt() @Min(1) @Max(20)
  seats: number;

  @ApiProperty({ enum: ['automatic', 'manual'] }) @IsIn(['automatic', 'manual'])
  transmission: 'automatic' | 'manual';

  @ApiProperty({ enum: ['petrol', 'diesel', 'hybrid', 'electric'] }) @IsIn(['petrol', 'diesel', 'hybrid', 'electric'])
  fuel: 'petrol' | 'diesel' | 'hybrid' | 'electric';

  @ApiProperty({ example: 1200, description: 'EGP per day, whole pounds' }) @IsInt() @Min(1) @Max(1_000_000)
  dailyRate: number;

  @ApiProperty({ example: '6750f0c2a1b2c3d4e5f60718' }) @IsMongoId()
  branchId: string;

  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @ArrayMaxSize(10) @IsUrl({ protocols: ['http', 'https'] }, { each: true })
  imageUrls?: string[];
}

/** PATCH /vehicles/:id: any field except the branch (use PATCH /vehicles/:id/branch, which checks capacity). */
export class UpdateVehicleDto extends PartialType(OmitType(CreateVehicleDto, ['branchId'] as const)) {
  @ApiPropertyOptional({ enum: VEHICLE_STATUSES, description: 'must follow the status rules, e.g. maintenance -> available' })
  @IsOptional() @IsIn(VEHICLE_STATUSES)
  status?: VehicleStatus;

  @ApiPropertyOptional({ example: 'brakes replaced' }) @IsOptional() @IsString() @MaxLength(200)
  statusReason?: string;
}

export class MoveBranchDto {
  @ApiProperty({ example: '6750f0c2a1b2c3d4e5f60718' }) @IsMongoId()
  branchId: string;
}

/** Internal contract: PATCH /internal/vehicles/:id/status { status, reason? }. */
export class SetStatusDto {
  @ApiProperty({ enum: VEHICLE_STATUSES }) @IsIn(VEHICLE_STATUSES)
  status: VehicleStatus;

  @ApiPropertyOptional({ example: 'booking 6750f0c2a1b2c3d4e5f60718' }) @IsOptional() @IsString() @MaxLength(200)
  reason?: string;
}

export class ListVehiclesQuery extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: CATEGORIES }) @IsOptional() @IsIn(CATEGORIES)
  category?: Category;

  @ApiPropertyOptional() @IsOptional() @IsMongoId()
  branchId?: string;

  @ApiPropertyOptional({ enum: VEHICLE_STATUSES }) @IsOptional() @IsIn(VEHICLE_STATUSES)
  status?: VehicleStatus;
}

export class WaitlistQuery {
  @ApiProperty({ enum: CATEGORIES }) @IsIn(CATEGORIES)
  category: Category;

  @ApiPropertyOptional({ description: 'leave out to wait at any branch' }) @IsOptional() @IsMongoId()
  branchId?: string;
}
