import { CurrentUser, CurrentUserData, Role } from '@app/common';
import { Body, Controller, Get, Param, Patch, Post, Query, Sse, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { ParseObjectIdPipe } from '../common/parse-object-id.pipe';
import { Roles, RolesGuard } from '../common/roles.guard';
import { BookingsService } from './bookings.service';
import { AddExtraDto, CreateBookingDto, InternalConfirmDto, ListBookingsQuery, StaffUpdateStatusDto } from './dto';

// Public-facing booking endpoints exposed through /api/bookings.
@ApiTags('bookings')
@ApiSecurity('internal')
@ApiSecurity('user-id')
@ApiSecurity('user-role')
@UseGuards(RolesGuard)
@Controller('bookings')
export class BookingsController {
  constructor(private readonly bookings: BookingsService) {}

  @Post()
  @ApiOperation({ summary: 'Create a booking for an available car' })
  create(@CurrentUser() user: CurrentUserData, @Body() dto: CreateBookingDto) {
    return this.bookings.create(user, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List my bookings (staff/admin see all)' })
  list(@CurrentUser() user: CurrentUserData, @Query() q: ListBookingsQuery) {
    return this.bookings.list(user, q);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a single booking by id' })
  get(@CurrentUser() user: CurrentUserData, @Param('id', ParseObjectIdPipe) id: string) {
    return this.bookings.getOne(id, user);
  }

  @Patch(':id/cancel')
  @ApiOperation({ summary: 'Cancel a pending, confirmed, or ready booking' })
  cancel(@CurrentUser() user: CurrentUserData, @Param('id', ParseObjectIdPipe) id: string) {
    return this.bookings.cancel(id, user);
  }

  @Patch(':id/status')
  @Roles(Role.STAFF, Role.ADMIN)
  @ApiOperation({ summary: 'Advance booking status: ready -> active -> completed (staff/admin)' })
  setStatus(@Param('id', ParseObjectIdPipe) id: string, @Body() dto: StaffUpdateStatusDto) {
    return this.bookings.staffSetStatus(id, dto.status);
  }

  @Sse(':id/events')
  @ApiOperation({ summary: 'Live SSE status tracker stream for a booking' })
  events(@CurrentUser() user: CurrentUserData, @Param('id', ParseObjectIdPipe) id: string) {
    return this.bookings.subscribeEvents(id, user);
  }
}

// Service-to-service endpoints under /internal/bookings (never exposed by the gateway).
@ApiTags('internal')
@ApiSecurity('internal')
@Controller('internal/bookings')
export class InternalBookingsController {
  constructor(private readonly bookings: BookingsService) {}

  @Get(':id')
  @ApiOperation({ summary: 'Get booking summary for Insurance, Reviews, and Loyalty' })
  get(@Param('id', ParseObjectIdPipe) id: string) {
    return this.bookings.internalGet(id);
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Confirm a pending booking after payment capture (Payments)' })
  confirm(@Param('id', ParseObjectIdPipe) id: string, @Body() _dto: InternalConfirmDto) {
    return this.bookings.internalConfirm(id);
  }

  @Post(':id/extras')
  @ApiOperation({ summary: 'Attach an add-on extra and add to booking total (Insurance)' })
  addExtra(@Param('id', ParseObjectIdPipe) id: string, @Body() dto: AddExtraDto) {
    return this.bookings.internalAddExtra(id, dto);
  }
}
