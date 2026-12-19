import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { BookingQueryDto, CreateChargeDto, CreateDepositDto, RefundDto } from './dto';
import { PaymentsService } from './payments.service';

/** Service-to-service only: the gateway never forwards /internal. Contracts are in docs/CS425_Work_Order.pdf. */
@ApiTags('internal')
@Controller('internal/payments')
export class InternalPaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  /** Member 2 (Booking), when a booking is created. */
  @Post('deposits')
  deposit(@Body() dto: CreateDepositDto) {
    return this.payments.createDeposit(dto);
  }

  /** Member 5 (Insurance, Claims): add-ons, fines, deductibles. */
  @Post('charges')
  charge(@Body() dto: CreateChargeDto) {
    return this.payments.createCharge(dto);
  }

  /** Member 2 (Booking), when a confirmed booking is cancelled. */
  @Post('refunds')
  refund(@Body() dto: RefundDto) {
    return this.payments.refund(dto.bookingId);
  }

  /** Member 6 (Loyalty). */
  @Get()
  byBooking(@Query() q: BookingQueryDto) {
    return this.payments.listByBooking(q.bookingId);
  }
}
