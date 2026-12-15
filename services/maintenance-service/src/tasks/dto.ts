import { PaginationQueryDto } from '@app/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray, IsBoolean, IsDateString, IsIn, IsInt, IsMongoId, IsNotEmpty, IsNumber, IsOptional, IsString, Min,
  ValidateNested,
} from 'class-validator';
import { TASK_STATUSES, TASK_TYPES, TaskStatus, TaskType } from './task-status';

export class ChecklistItemDto {
  @ApiProperty({ example: 'Check engine oil level' })
  @IsString()
  @IsNotEmpty()
  item!: string;

  @ApiProperty({ example: true })
  @IsBoolean()
  ok!: boolean;
}

export class CreateTaskDto {
  @ApiProperty({ example: '65f1a2b3c4d5e6f7a8b9c0d1' })
  @IsMongoId()
  vehicleId!: string;

  @ApiProperty({ enum: TASK_TYPES })
  @IsIn(TASK_TYPES)
  type!: TaskType;

  @ApiProperty({ example: '2026-12-16T10:00:00.000Z' })
  @IsDateString()
  scheduledFor!: string;

  @ApiPropertyOptional({ type: [ChecklistItemDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ChecklistItemDto)
  checklist?: ChecklistItemDto[];

  @ApiPropertyOptional({ example: 'Routine 10,000 km service' })
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({ example: 25400 })
  @IsOptional()
  @IsInt()
  @Min(0)
  odometerKm?: number;
}

export class UpdateTaskDto {
  @ApiPropertyOptional({ enum: TASK_TYPES })
  @IsOptional()
  @IsIn(TASK_TYPES)
  type?: TaskType;

  @ApiPropertyOptional({ example: '2026-12-17T10:00:00.000Z' })
  @IsOptional()
  @IsDateString()
  scheduledFor?: string;

  @ApiPropertyOptional({ type: [ChecklistItemDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ChecklistItemDto)
  checklist?: ChecklistItemDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  odometerKm?: number;
}

export class CompleteTaskDto {
  @ApiPropertyOptional({ type: [ChecklistItemDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ChecklistItemDto)
  checklist?: ChecklistItemDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  odometerKm?: number;
}

export class ListTasksQuery extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  vehicleId?: string;

  @ApiPropertyOptional({ enum: TASK_STATUSES })
  @IsOptional()
  @IsIn(TASK_STATUSES)
  status?: TaskStatus;
}

export class AutoInspectionDto {
  @ApiProperty()
  @IsMongoId()
  vehicleId!: string;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  odometerKm!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}
