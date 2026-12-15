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

/**
 * Client for Member 1's Fleet Service (/internal/vehicles).
 */
@Injectable()
export class FleetClient {
  private readonly baseUrl = process.env.FLEET_SERVICE_URL ?? 'http://localhost:3002';

  getVehicle(id: string): Promise<FleetVehicleSummary> {
    return internalRequest<FleetVehicleSummary>('GET', `${this.baseUrl}/internal/vehicles/${id}`);
  }

  setVehicleStatus(id: string, status: 'maintenance' | 'available', reason?: string): Promise<FleetVehicleSummary> {
    return internalRequest<FleetVehicleSummary>('PATCH', `${this.baseUrl}/internal/vehicles/${id}/status`, {
      body: { status, ...(reason ? { reason } : {}) },
    });
  }
}
