import { Paginated } from '@app/common';
import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { FleetClient, FleetVehicleSummary, MaintenanceClient } from '../common/clients';
import { HistoryQueryDto, RecordReadingDto } from './dto';
import {
  TelemetryReading, TelemetryReadingDocument, VehicleLatestTelemetry, VehicleLatestTelemetryDocument,
} from './reading.schema';
import { TelemetryGateway } from './telemetry.gateway';

export const INSPECTION_INTERVAL_KM = 10_000;

export interface VehicleTelemetrySummary {
  id: string;
  vehicleId: string;
  lat: number;
  lng: number;
  speedKmh: number;
  fuelPct: number;
  odometerKm: number;
  at: Date;
  vehicle: FleetVehicleSummary | null;
}

@Injectable()
export class TelemetryService {
  private readonly log = new Logger(TelemetryService.name);

  constructor(
    @InjectModel(TelemetryReading.name) private readonly readings: Model<TelemetryReadingDocument>,
    @InjectModel(VehicleLatestTelemetry.name) private readonly latest: Model<VehicleLatestTelemetryDocument>,
    private readonly fleet: FleetClient,
    private readonly maintenance: MaintenanceClient,
    private readonly gateway: TelemetryGateway,
  ) {}

  async recordReading(dto: RecordReadingDto) {
    const at = dto.at ? new Date(dto.at) : new Date();
    const reading = await this.readings.create({
      vehicleId: dto.vehicleId,
      lat: dto.lat,
      lng: dto.lng,
      speedKmh: dto.speedKmh,
      fuelPct: dto.fuelPct,
      odometerKm: dto.odometerKm,
      at,
    });

    await this.latest.findOneAndUpdate(
      { vehicleId: dto.vehicleId },
      {
        $set: {
          lat: dto.lat,
          lng: dto.lng,
          speedKmh: dto.speedKmh,
          fuelPct: dto.fuelPct,
          odometerKm: dto.odometerKm,
          at,
        },
      },
      { upsert: true, new: true },
    );

    this.gateway.broadcastPosition({
      vehicleId: dto.vehicleId,
      lat: dto.lat,
      lng: dto.lng,
      speedKmh: dto.speedKmh,
      fuelPct: dto.fuelPct,
      odometerKm: dto.odometerKm,
      at: at.toISOString(),
    });

    let inspectionTriggered = false;
    try {
      const { lastOdometerKm } = await this.maintenance.getLastDone(dto.vehicleId);
      if (dto.odometerKm - lastOdometerKm >= INSPECTION_INTERVAL_KM) {
        const res = await this.maintenance.autoScheduleInspection({
          vehicleId: dto.vehicleId,
          odometerKm: dto.odometerKm,
          notes: `Odometer ${Math.round(dto.odometerKm)} km exceeded ${INSPECTION_INTERVAL_KM} km since last service (${lastOdometerKm} km)`,
        });
        inspectionTriggered = res.created;
      }
    } catch (err: any) {
      this.log.warn(`Maintenance threshold check skipped for ${dto.vehicleId}: ${err?.message ?? err}`);
    }

    return { reading, inspectionTriggered };
  }

  async listVehicles(): Promise<VehicleTelemetrySummary[]> {
    const docs = await this.latest.find().sort({ at: -1 });
    return Promise.all(
      docs.map(async (doc) => {
        let vehicle: FleetVehicleSummary | null = null;
        try {
          vehicle = await this.fleet.getVehicle(doc.vehicleId);
        } catch {
          // Fleet may be offline or vehicle removed; still return live telemetry coordinates.
        }
        return {
          ...(doc.toJSON() as unknown as Omit<VehicleTelemetrySummary, 'vehicle'>),
          vehicle,
        };
      }),
    );
  }

  async vehicleHistory(vehicleId: string, q: HistoryQueryDto) {
    const filter = { vehicleId };
    const [items, total] = await Promise.all([
      this.readings
        .find(filter)
        .sort({ at: -1 })
        .skip((q.page - 1) * q.limit)
        .limit(q.limit),
      this.readings.countDocuments(filter),
    ]);
    return Paginated.of(items, total, q);
  }
}
