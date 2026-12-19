import { CurrentUser, CurrentUserData, Role } from '@app/common';
import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ParseObjectIdPipe } from '@nestjs/mongoose';
import { ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { Roles, RolesGuard } from '../common/roles.guard';
import { AttachDto, QuoteQuery, UpdateAddonDto } from './dto';
import { InsuranceService } from './insurance.service';

/**
 * Controller (NestJS building block). Through the gateway: /api/insurance/...
 * GETs are public at the gateway (the ISR/SSR pages need them with no user); writes need a login.
 * Pipe (building block): ParseObjectIdPipe turns a bad booking id into 400.
 */
@ApiTags('insurance')
@ApiSecurity('internal')
@UseGuards(RolesGuard)
@Controller('insurance')
export class InsuranceController {
  constructor(private readonly insurance: InsuranceService) {}

  @Get('addons')
  @ApiOperation({ summary: 'The add-on catalog with prices per day (public)' })
  addons() {
    return this.insurance.listAddons();
  }

  @Get('quote')
  @ApiOperation({ summary: 'Price of add-ons for a number of days (public): ?codes=CDW,GPS&days=3' })
  quote(@Query() q: QuoteQuery) {
    return this.insurance.quote(q);
  }

  @Post('attach')
  @ApiSecurity('user-id') @ApiSecurity('user-role')
  @ApiOperation({ summary: 'Add add-ons to my booking (pending | confirmed | ready): recorded on the booking and charged' })
  attach(@Body() dto: AttachDto, @CurrentUser() user: CurrentUserData) {
    return this.insurance.attach(dto, user);
  }

  @Get('bookings/:bookingId')
  @ApiSecurity('user-id') @ApiSecurity('user-role')
  @ApiOperation({ summary: 'Add-ons bought for a booking (its customer or staff; login required)' })
  attachments(@Param('bookingId', ParseObjectIdPipe) bookingId: string, @CurrentUser() user: CurrentUserData) {
    return this.insurance.attachmentsOf(bookingId, user);
  }

  @Patch('addons/:code')
  @Roles(Role.STAFF, Role.ADMIN)
  @ApiSecurity('user-id') @ApiSecurity('user-role')
  @ApiOperation({ summary: 'Change an add-on price or text (staff/admin)' })
  update(@Param('code') code: string, @Body() dto: UpdateAddonDto) {
    return this.insurance.updateAddon(code, dto);
  }
}
