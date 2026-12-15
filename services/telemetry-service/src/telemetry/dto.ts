import { PaginationQueryDto } from '@app/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsMongoId, IsNumber, IsOptional, Max, Min } from 'class-validator';

export class RecordReadingDto {
  @ApiProperty({ example: '65f1a2b3c4d5e6f7a8b9c0d1' })
  @IsMongoId()
  vehicleId!: string;

  @ApiProperty({ example: 30.0444 })
  @IsNumber()
  @Min(-90)
  @Max(90)
  lat!: number;

  @ApiProperty({ example: 31.2357 })
  @IsNumber()
  @Min(-180)
  @Max(180)
  lng!: number;

  @ApiProperty({ example: 54 })
  @IsNumber()
  @Min(0)
  speedKmh!: number;

  @ApiProperty({ example: 78 })
  @IsNumber()
  @Min(0)
  @Max(100)
  fuelPct!: number;

  @ApiProperty({ example: 42150 })
  @IsNumber()
  @Min(0)
  odometerKm!: number;

  @ApiPropertyOptional({ example: '2026-12-15T18:30:00.000Z' })
  @IsOptional()
  @IsDateString()
  at?: string;
}

export class HistoryQueryDto extends PaginationQueryDto {}
