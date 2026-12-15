import { TelemetryService } from './telemetry.service';

describe('TelemetryService', () => {
  const makeDeps = (lastOdometerKm = 0) => {
    const readingsModel = {
      create: jest.fn(async (data) => ({ id: 'r-1', ...data })),
    };
    const latestModel = {
      findOneAndUpdate: jest.fn(async (_q, u) => u.$set),
    };
    const fleet = { getVehicle: jest.fn() };
    const maintenance = {
      getLastDone: jest.fn(async () => ({ vehicleId: 'v-1', lastOdometerKm, lastCompletedAt: null })),
      autoScheduleInspection: jest.fn(async () => ({ created: true, task: { id: 't-1' } })),
    };
    const gateway = { broadcastPosition: jest.fn() };
    const svc = new TelemetryService(
      readingsModel as any,
      latestModel as any,
      fleet as any,
      maintenance as any,
      gateway as any,
    );
    return { svc, readingsModel, latestModel, maintenance, gateway };
  };

  it('records reading, updates latest, and broadcasts via WebSocket without triggering inspection below 10,000 km', async () => {
    const { svc, maintenance, gateway } = makeDeps(5000);
    const res = await svc.recordReading({
      vehicleId: '65f1a2b3c4d5e6f7a8b9c0d1',
      lat: 30.0444,
      lng: 31.2357,
      speedKmh: 60,
      fuelPct: 80,
      odometerKm: 12000,
    });

    expect(res.inspectionTriggered).toBe(false);
    expect(maintenance.autoScheduleInspection).not.toHaveBeenCalled();
    expect(gateway.broadcastPosition).toHaveBeenCalledWith(
      expect.objectContaining({ vehicleId: '65f1a2b3c4d5e6f7a8b9c0d1', lat: 30.0444, lng: 31.2357 }),
    );
  });

  it('triggers automatic inspection when odometer passes 10,000 km since last done task', async () => {
    const { svc, maintenance } = makeDeps(5000);
    const res = await svc.recordReading({
      vehicleId: '65f1a2b3c4d5e6f7a8b9c0d1',
      lat: 30.05,
      lng: 31.24,
      speedKmh: 72,
      fuelPct: 65,
      odometerKm: 15000,
    });

    expect(res.inspectionTriggered).toBe(true);
    expect(maintenance.autoScheduleInspection).toHaveBeenCalledWith(
      expect.objectContaining({ vehicleId: '65f1a2b3c4d5e6f7a8b9c0d1', odometerKm: 15000 }),
    );
  });
});
