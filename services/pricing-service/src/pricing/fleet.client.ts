import { internalRequest } from '@app/common';
import { HttpException, Injectable, NotFoundException } from '@nestjs/common';

export interface VehicleSummary {
  id: string;
  make: string;
  model: string;
  category: string;
  branchId: string;
  dailyRate: number;
  status: string;
}

// Client for reading vehicle details and daily rates from Member 1's fleet-service.
@Injectable()
export class FleetClient {
  private readonly base = process.env.FLEET_SERVICE_URL ?? 'http://localhost:3002';

  async getVehicle(vehicleId: string): Promise<VehicleSummary> {
    try {
      return await internalRequest<VehicleSummary>('GET', `${this.base}/internal/vehicles/${vehicleId}`);
    } catch (e) {
      if (e instanceof HttpException && e.getStatus() === 404) {
        throw new NotFoundException({ code: 'VEHICLE_NOT_FOUND', message: 'Vehicle not found' });
      }
      throw e;
    }
  }
}
