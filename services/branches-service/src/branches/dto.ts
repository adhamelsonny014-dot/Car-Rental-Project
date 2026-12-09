import { PaginationQueryDto } from '@app/common';
import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsNumber, IsOptional, IsString, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';

export class GeoPointDto {
  @ApiProperty({ example: 30.0444 }) @IsNumber() @Min(-90) @Max(90)
  lat: number;

  @ApiProperty({ example: 31.2357 }) @IsNumber() @Min(-180) @Max(180)
  lng: number;
}

/** DTO (NestJS building block): the body of POST /branches, validated by the global ValidationPipe. */
export class CreateBranchDto {
  @ApiProperty({ example: 'Cairo Downtown' }) @IsString() @MinLength(2) @MaxLength(80)
  name: string;

  @ApiProperty({ example: 'Cairo' }) @IsString() @MinLength(2) @MaxLength(60)
  city: string;

  @ApiProperty({ example: '12 Talaat Harb St.' }) @IsString() @MinLength(3) @MaxLength(200)
  address: string;

  @ApiProperty({ type: GeoPointDto }) @ValidateNested() @Type(() => GeoPointDto)
  location: GeoPointDto;

  @ApiProperty({ example: 20, description: 'max cars at this branch' }) @IsInt() @Min(1) @Max(10_000)
  capacity: number;

  @ApiProperty({ example: 'Daily 08:00-22:00' }) @IsString() @MinLength(3) @MaxLength(100)
  openingHours: string;
}

export class UpdateBranchDto extends PartialType(CreateBranchDto) {}

export class ListBranchesQuery extends PaginationQueryDto {
  @ApiPropertyOptional({ example: 'Cairo' }) @IsOptional() @IsString() @MaxLength(60)
  city?: string;
}
