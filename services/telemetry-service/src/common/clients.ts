import { internalRequest } from '@app/common';
import { Injectable } from '@nestjs/common';

export interface FleetVehicleSummary {
  id: string;
  make: string;
  model: string;
  category: string;
  branchId: string;
  dailyRate: number;
  status: string;
}

export interface LastDoneMaintenance {
  vehicleId: string;
  lastOdometerKm: number;
  lastCompletedAt: string | null;
}

/**
 * Client for Member 1's Fleet Service (/internal/vehicles).
 */
@Injectable()
export class FleetClient {
  private readonly baseUrl = process.env.FLEET_SERVICE_URL ?? 'http://localhost:3002';

  getVehicle(id: string): Promise<FleetVehicleSummary> {
    return internalRequest<FleetVehicleSummary>('GET', `${this.baseUrl}/internal/vehicles/${id}`);
  }
}

/**
 * Client for Member 4's Maintenance Service (/internal/maintenance).
 */
@Injectable()
export class MaintenanceClient {
  private readonly baseUrl = process.env.MAINTENANCE_SERVICE_URL ?? 'http://localhost:3008';

  getLastDone(vehicleId: string): Promise<LastDoneMaintenance> {
    return internalRequest<LastDoneMaintenance>('GET', `${this.baseUrl}/internal/maintenance/vehicles/${vehicleId}/last-done`);
  }

  autoScheduleInspection(body: { vehicleId: string; odometerKm: number; notes?: string }) {
    return internalRequest<{ created: boolean; task: unknown }>('POST', `${this.baseUrl}/internal/maintenance/auto-inspection`, {
      body,
    });
  }
}
