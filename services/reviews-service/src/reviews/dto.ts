import { PaginationQueryDto } from '@app/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsInt, IsMongoId, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

/** DTO (NestJS building block): body of POST /reviews, validated by the global ValidationPipe. */
export class CreateReviewDto {
  @ApiProperty({ example: '6750f0c2a1b2c3d4e5f60718', description: 'a completed booking of the logged-in customer' }) @IsMongoId()
  bookingId: string;

  @ApiProperty({ example: 5, minimum: 1, maximum: 5 }) @IsInt() @Min(1) @Max(5)
  carRating: number;

  @ApiProperty({ example: 4, minimum: 1, maximum: 5 }) @IsInt() @Min(1) @Max(5)
  branchRating: number;

  @ApiPropertyOptional({ example: 'Clean car, fast pickup.' })
  @IsOptional() @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value)) @IsString() @MaxLength(1000)
  comment?: string;
}

/** ?page=&limit= for the public review lists of one car / branch. */
export class ReviewListQuery extends PaginationQueryDto {}
