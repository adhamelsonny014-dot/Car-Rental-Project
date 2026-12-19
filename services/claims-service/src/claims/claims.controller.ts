import { CurrentUser, CurrentUserData, Role } from '@app/common';
import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ParseObjectIdPipe } from '@nestjs/mongoose';
import { ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { Roles, RolesGuard } from '../common/roles.guard';
import { ClaimsService } from './claims.service';
import { CreateClaimDto, CreateFineDto, DecisionDto, ListClaimsQuery } from './dto';

/**
 * Controller (NestJS building block). Through the gateway: /api/claims/... (every route needs a login).
 * Customers report damage and follow their claims; staff file fines, review and decide (RolesGuard).
 * Pipe (building block): ParseObjectIdPipe turns a bad :id into 400 instead of a database error.
 */
@ApiTags('claims')
@ApiSecurity('internal') @ApiSecurity('user-id') @ApiSecurity('user-role')
@UseGuards(RolesGuard)
@Controller('claims')
export class ClaimsController {
  constructor(private readonly claims: ClaimsService) {}

  @Post()
  @ApiOperation({ summary: 'Report damage on my booking (ready, active or completed): status submitted' })
  create(@Body() dto: CreateClaimDto, @CurrentUser() user: CurrentUserData) {
    return this.claims.create(dto, user);
  }

  @Post('fines')
  @Roles(Role.STAFF, Role.ADMIN)
  @ApiOperation({ summary: 'File a traffic ticket for a booking (staff/admin)' })
  createFine(@Body() dto: CreateFineDto, @CurrentUser() user: CurrentUserData) {
    return this.claims.createFine(dto, user);
  }

  @Get()
  @ApiOperation({ summary: 'My claims (staff/admin: all): ?status=&type=&bookingId=&page=&limit=' })
  list(@Query() q: ListClaimsQuery, @CurrentUser() user: CurrentUserData) {
    return this.claims.list(q, user);
  }

  @Get(':id')
  @ApiOperation({ summary: 'One claim with its history (its customer or staff)' })
  get(@Param('id', ParseObjectIdPipe) id: string, @CurrentUser() user: CurrentUserData) {
    return this.claims.get(id, user);
  }

  @Get(':id/status')
  @ApiOperation({ summary: 'Short polling: tiny { status, updatedAt }, called every 10 s until approved, rejected or charged' })
  status(@Param('id', ParseObjectIdPipe) id: string, @CurrentUser() user: CurrentUserData) {
    return this.claims.status(id, user);
  }

  @Patch(':id/review')
  @Roles(Role.STAFF, Role.ADMIN)
  @ApiOperation({ summary: 'Start reviewing: submitted -> under_review (staff/admin)' })
  review(@Param('id', ParseObjectIdPipe) id: string, @CurrentUser() user: CurrentUserData) {
    return this.claims.review(id, user);
  }

  @Patch(':id/decision')
  @Roles(Role.STAFF, Role.ADMIN)
  @ApiOperation({ summary: '{ decision: approved | rejected, amount, note }: approved is charged through Payments, then charged' })
  decide(@Param('id', ParseObjectIdPipe) id: string, @Body() dto: DecisionDto, @CurrentUser() user: CurrentUserData) {
    return this.claims.decide(id, dto, user);
  }

  @Patch(':id/charge')
  @Roles(Role.STAFF, Role.ADMIN)
  @ApiOperation({ summary: 'Retry the charge of an approved claim (staff/admin), if Payments was down at approval' })
  retryCharge(@Param('id', ParseObjectIdPipe) id: string, @CurrentUser() user: CurrentUserData) {
    return this.claims.retryCharge(id, user);
  }
}
