import { PaginationQueryDto } from '@app/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsMongoId, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

/** DTO (NestJS building block). Internal contract: POST /internal/loyalty/trip-completed { bookingId, customerId }. */
export class TripCompletedDto {
  @ApiProperty({ example: '6750f0c2a1b2c3d4e5f60b01' }) @IsMongoId()
  bookingId: string;

  @ApiProperty({ example: '6750f0c2a1b2c3d4e5f6000a' }) @IsMongoId()
  customerId: string;
}

/** Internal contract: POST /internal/notifications { userId, type, title, message }. */
export class NotificationDto {
  @ApiProperty({ example: '6750f0c2a1b2c3d4e5f6000a' }) @IsMongoId()
  userId: string;

  @ApiProperty({ example: 'review.thanks' }) @IsString() @MinLength(1) @MaxLength(60)
  type: string;

  @ApiProperty({ example: 'Thanks for your review' }) @IsString() @MinLength(1) @MaxLength(120)
  title: string;

  @ApiProperty({ example: 'Your feedback helps other renters.' }) @IsString() @MinLength(1) @MaxLength(500)
  message: string;
}

/** GET /loyalty/me/alerts?unread=true&page=&limit= */
export class AlertsQuery extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'only alerts not read yet' })
  @IsOptional() @Transform(({ value }) => value === true || value === 'true') @IsBoolean()
  unread?: boolean;
}
