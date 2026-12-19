import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { FleetClient, MaintenanceClient } from '../common/clients';
import {
  TelemetryReading, TelemetryReadingSchema, VehicleLatestTelemetry, VehicleLatestTelemetrySchema,
} from './reading.schema';
import { InternalTelemetryController, TelemetryController } from './telemetry.controller';
import { TelemetryGateway } from './telemetry.gateway';
import { TelemetryService } from './telemetry.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: TelemetryReading.name, schema: TelemetryReadingSchema },
      { name: VehicleLatestTelemetry.name, schema: VehicleLatestTelemetrySchema },
    ]),
  ],
  controllers: [TelemetryController, InternalTelemetryController],
  providers: [TelemetryService, TelemetryGateway, FleetClient, MaintenanceClient],
})
export class TelemetryModule {}
