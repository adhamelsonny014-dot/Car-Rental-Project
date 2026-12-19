import { PaginationQueryDto } from '@app/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsIn, IsInt, IsMongoId, IsOptional, IsString, MaxLength, Min, MinLength } from 'class-validator';
import { BOOKING_STATUSES, BookingStatus } from './booking-status';

// Body for POST /bookings when a customer creates a new reservation.
export class CreateBookingDto {
  @ApiProperty({ example: '6750f0c2a1b2c3d4e5f60718' })
  @IsMongoId()
  vehicleId: string;

  @ApiProperty({ example: '2026-06-01' })
  @IsDateString()
  startDate: string;

  @ApiProperty({ example: '2026-06-05' })
  @IsDateString()
  endDate: string;

  @ApiPropertyOptional({ example: 'WELCOME10' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  couponCode?: string;
}

// Body for staff/admin PATCH /bookings/:id/status transitions.
export class StaffUpdateStatusDto {
  @ApiProperty({ enum: ['ready', 'active', 'completed'] })
  @IsIn(['ready', 'active', 'completed'])
  status: 'ready' | 'active' | 'completed';
}

// Body for internal PATCH /internal/bookings/:id/status called by Payments (Member 3).
export class InternalConfirmDto {
  @ApiProperty({ enum: ['confirmed'] })
  @IsIn(['confirmed'])
  status: 'confirmed';
}

// Body for internal POST /internal/bookings/:id/extras called by Insurance (Member 5).
export class AddExtraDto {
  @ApiProperty({ example: 'CDW' })
  @IsString()
  @MinLength(1)
  @MaxLength(32)
  code: string;

  @ApiProperty({ example: 'Collision Damage Waiver' })
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name: string;

  @ApiProperty({ example: 450 })
  @IsInt()
  @Min(0)
  total: number;
}

// Query parameters for GET /bookings list filtering and pagination.
export class ListBookingsQuery extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: BOOKING_STATUSES })
  @IsOptional()
  @IsIn(BOOKING_STATUSES)
  status?: BookingStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  customerId?: string;
}
