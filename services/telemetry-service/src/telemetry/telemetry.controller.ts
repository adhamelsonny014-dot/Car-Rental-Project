import { Role } from '@app/common';
import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ParseObjectIdPipe } from '@nestjs/mongoose';
import { ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { Roles, RolesGuard } from '../common/roles.guard';
import { HistoryQueryDto, RecordReadingDto } from './dto';
import { TelemetryService, VehicleTelemetrySummary } from './telemetry.service';

/**
 * Controller (NestJS building block). Through the gateway: /api/telemetry/...
 * Pipe (NestJS building block): ParseObjectIdPipe validates :id.
 */
@ApiTags('telemetry')
@ApiSecurity('internal')
@ApiSecurity('user-id')
@ApiSecurity('user-role')
@UseGuards(RolesGuard)
@Roles(Role.STAFF, Role.ADMIN)
@Controller('telemetry')
export class TelemetryController {
  constructor(private readonly telemetry: TelemetryService) {}

  @Get('vehicles')
  @ApiOperation({ summary: 'Latest GPS & telemetry reading of every vehicle (staff/admin)' })
  listVehicles(): Promise<VehicleTelemetrySummary[]> {
    return this.telemetry.listVehicles();
  }

  @Get('vehicles/:id/history')
  @ApiOperation({ summary: 'Paginated telemetry history for a vehicle (staff/admin)' })
  history(@Param('id', ParseObjectIdPipe) id: string, @Query() q: HistoryQueryDto) {
    return this.telemetry.vehicleHistory(id, q);
  }
}

/** Service-to-service & simulator ingestion endpoint (not exposed through the gateway). */
@ApiTags('internal')
@ApiSecurity('internal')
@Controller('internal/telemetry')
export class InternalTelemetryController {
  constructor(private readonly telemetry: TelemetryService) {}

  @Post('readings')
  @ApiOperation({ summary: 'Ingest a telemetry GPS reading, broadcast via WebSocket, and check 10,000 km inspection rule' })
  record(@Body() dto: RecordReadingDto) {
    return this.telemetry.recordReading(dto);
  }
}
