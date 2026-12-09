import { Role } from '@app/common';
import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ParseObjectIdPipe } from '@nestjs/mongoose';
import { ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { Roles, RolesGuard } from '../common/roles.guard';
import { CreateVehicleDto, ListVehiclesQuery, MoveBranchDto, SetStatusDto, UpdateVehicleDto, WaitlistQuery } from './dto';
import { VehiclesService } from './vehicles.service';

/**
 * Controller (NestJS building block). Through the gateway: /api/vehicles/...
 * GETs are public (Next.js builds the car pages from them); writes are staff/admin only (RolesGuard).
 * Pipe (building block): ParseObjectIdPipe turns a bad :id into 400 instead of a database error.
 */
@ApiTags('vehicles')
@ApiSecurity('internal')
@UseGuards(RolesGuard)
@Controller('vehicles')
export class VehiclesController {
  constructor(private readonly vehicles: VehiclesService) {}

  @Get()
  @ApiOperation({ summary: 'List cars (public): ?category=&branchId=&status=&page=&limit=' })
  list(@Query() q: ListVehiclesQuery) {
    return this.vehicles.list(q);
  }

  // Declared before :id so "waitlist" isn't read as an id.
  @Get('waitlist')
  @ApiOperation({ summary: 'Long poll (public): answers at once if a car is free, else waits up to 25 s. ?category=&branchId=' })
  waitlist(@Query() q: WaitlistQuery) {
    return this.vehicles.waitForCar(q);
  }

  @Get(':id')
  @ApiOperation({ summary: 'One car with its rating from Reviews (public)' })
  get(@Param('id', ParseObjectIdPipe) id: string) {
    return this.vehicles.details(id);
  }

  @Post()
  @Roles(Role.STAFF, Role.ADMIN)
  @ApiSecurity('user-id') @ApiSecurity('user-role')
  @ApiOperation({ summary: 'Add a car to a branch (staff/admin; 409 if the branch is full)' })
  create(@Body() dto: CreateVehicleDto) {
    return this.vehicles.create(dto);
  }

  @Patch(':id')
  @Roles(Role.STAFF, Role.ADMIN)
  @ApiSecurity('user-id') @ApiSecurity('user-role')
  @ApiOperation({ summary: 'Edit a car or change its status (staff/admin; status follows the rules)' })
  update(@Param('id', ParseObjectIdPipe) id: string, @Body() dto: UpdateVehicleDto) {
    return this.vehicles.update(id, dto);
  }

  @Patch(':id/branch')
  @Roles(Role.STAFF, Role.ADMIN)
  @ApiSecurity('user-id') @ApiSecurity('user-role')
  @ApiOperation({ summary: 'Move a car to another branch (staff/admin; checks capacity)' })
  move(@Param('id', ParseObjectIdPipe) id: string, @Body() dto: MoveBranchDto) {
    return this.vehicles.moveBranch(id, dto.branchId);
  }

  @Delete(':id')
  @HttpCode(200)
  @Roles(Role.STAFF, Role.ADMIN)
  @ApiSecurity('user-id') @ApiSecurity('user-role')
  @ApiOperation({ summary: 'Delete a car (staff/admin; 409 if reserved or rented)' })
  remove(@Param('id', ParseObjectIdPipe) id: string) {
    return this.vehicles.remove(id);
  }
}

/** Service-to-service only (the gateway never forwards /internal). Used by Booking (Member 2) and Maintenance (Member 4). */
@ApiTags('internal')
@ApiSecurity('internal')
@Controller('internal/vehicles')
export class InternalVehiclesController {
  constructor(private readonly vehicles: VehiclesService) {}

  @Get(':id')
  @ApiOperation({ summary: '{ id, make, model, category, branchId, dailyRate, status }' })
  get(@Param('id', ParseObjectIdPipe) id: string) {
    return this.vehicles.summary(id);
  }

  @Patch(':id/status')
  @ApiOperation({ summary: '{ status, reason? } -> the car (409 if the change is not allowed)' })
  setStatus(@Param('id', ParseObjectIdPipe) id: string, @Body() dto: SetStatusDto) {
    return this.vehicles.setStatus(id, dto.status, dto.reason);
  }
}
