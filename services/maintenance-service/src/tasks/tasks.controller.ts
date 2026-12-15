import { Role } from '@app/common';
import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ParseObjectIdPipe } from '@nestjs/mongoose';
import { ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { Roles, RolesGuard } from '../common/roles.guard';
import { AutoInspectionDto, CompleteTaskDto, CreateTaskDto, ListTasksQuery, UpdateTaskDto } from './dto';
import { TasksService } from './tasks.service';

/**
 * Controller (NestJS building block). Through the gateway: /api/maintenance/...
 * Pipe (NestJS building block): ParseObjectIdPipe rejects invalid MongoDB ObjectIds with 400.
 */
@ApiTags('maintenance')
@ApiSecurity('internal')
@UseGuards(RolesGuard)
@Controller('maintenance')
export class MaintenanceController {
  constructor(private readonly tasks: TasksService) {}

  @Get('public/stats')
  @ApiOperation({ summary: 'Public fleet maintenance statistics (used by ISR /fleet-health)' })
  publicStats() {
    return this.tasks.publicStats();
  }

  @Get('public/vehicles/:vehicleId/history')
  @ApiOperation({ summary: 'Public vehicle service history (used by SSR /service-history/[vehicleId])' })
  publicVehicleHistory(@Param('vehicleId', ParseObjectIdPipe) vehicleId: string) {
    return this.tasks.publicVehicleHistory(vehicleId);
  }

  @Post('tasks')
  @Roles(Role.STAFF, Role.ADMIN)
  @ApiSecurity('user-id')
  @ApiSecurity('user-role')
  @ApiOperation({ summary: 'Schedule a maintenance task (staff/admin)' })
  create(@Body() dto: CreateTaskDto) {
    return this.tasks.create(dto);
  }

  @Get('tasks')
  @Roles(Role.STAFF, Role.ADMIN)
  @ApiSecurity('user-id')
  @ApiSecurity('user-role')
  @ApiOperation({ summary: 'List maintenance tasks (staff/admin): ?vehicleId=&status=&page=&limit=' })
  list(@Query() q: ListTasksQuery) {
    return this.tasks.list(q);
  }

  @Patch('tasks/:id')
  @Roles(Role.STAFF, Role.ADMIN)
  @ApiSecurity('user-id')
  @ApiSecurity('user-role')
  @ApiOperation({ summary: 'Update a scheduled or in-progress maintenance task (staff/admin)' })
  update(@Param('id', ParseObjectIdPipe) id: string, @Body() dto: UpdateTaskDto) {
    return this.tasks.update(id, dto);
  }

  @Patch('tasks/:id/start')
  @Roles(Role.STAFF, Role.ADMIN)
  @ApiSecurity('user-id')
  @ApiSecurity('user-role')
  @ApiOperation({ summary: 'Start a task and set vehicle status to maintenance in Fleet (staff/admin)' })
  start(@Param('id', ParseObjectIdPipe) id: string) {
    return this.tasks.start(id);
  }

  @Patch('tasks/:id/complete')
  @Roles(Role.STAFF, Role.ADMIN)
  @ApiSecurity('user-id')
  @ApiSecurity('user-role')
  @ApiOperation({ summary: 'Complete a task and set vehicle status back to available in Fleet (staff/admin)' })
  complete(@Param('id', ParseObjectIdPipe) id: string, @Body() dto: CompleteTaskDto) {
    return this.tasks.complete(id, dto);
  }
}

/** Service-to-service only (not exposed by the gateway). Called by Telemetry Service (Member 4). */
@ApiTags('internal')
@ApiSecurity('internal')
@Controller('internal/maintenance')
export class InternalMaintenanceController {
  constructor(private readonly tasks: TasksService) {}

  @Get('vehicles/:vehicleId/last-done')
  @ApiOperation({ summary: 'Last completed task odometer for a vehicle' })
  lastDone(@Param('vehicleId', ParseObjectIdPipe) vehicleId: string) {
    return this.tasks.getLastDone(vehicleId);
  }

  @Post('auto-inspection')
  @ApiOperation({ summary: 'Idempotently create an automatic inspection task when 10,000 km threshold is crossed' })
  autoInspection(@Body() dto: AutoInspectionDto) {
    return this.tasks.autoScheduleInspection(dto);
  }
}
