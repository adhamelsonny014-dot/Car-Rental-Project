import { ConflictException, NotFoundException } from '@nestjs/common';
import { canTransitionTask } from './task-status';
import { TasksService } from './tasks.service';

describe('TasksService', () => {
  const makeModel = () => {
    const store: any[] = [];
    const wrap = (doc: any) => ({
      ...doc,
      save: jest.fn(async function (this: any) {
        return this;
      }),
    });
    return {
      create: jest.fn(async (data) => {
        const doc = wrap({ id: 'task-1', ...data });
        store.push(doc);
        return doc;
      }),
      findById: jest.fn(async (id: string) => store.find((d) => d.id === id) ?? null),
      findOne: jest.fn(async (query: any) => {
        if (query?.vehicleId && query?.status?.$in) {
          return store.find((d) => d.vehicleId === query.vehicleId && query.status.$in.includes(d.status)) ?? null;
        }
        return null;
      }),
      store,
    };
  };

  it('allows only scheduled -> in_progress -> done transitions', () => {
    expect(canTransitionTask('scheduled', 'in_progress')).toBe(true);
    expect(canTransitionTask('scheduled', 'done')).toBe(false);
    expect(canTransitionTask('in_progress', 'done')).toBe(true);
    expect(canTransitionTask('done', 'in_progress')).toBe(false);
  });

  it('starts a scheduled task and sets vehicle to maintenance in Fleet', async () => {
    const model = makeModel();
    const fleet = { setVehicleStatus: jest.fn(async () => ({})) } as any;
    const svc = new TasksService(model as any, fleet);

    await svc.create({ vehicleId: '65f1a2b3c4d5e6f7a8b9c0d1', type: 'oil', scheduledFor: '2026-12-20T10:00:00Z' });
    const started = await svc.start('task-1');

    expect(started.status).toBe('in_progress');
    expect(fleet.setVehicleStatus).toHaveBeenCalledWith(
      '65f1a2b3c4d5e6f7a8b9c0d1',
      'maintenance',
      expect.stringContaining('started'),
    );
  });

  it('completes an in_progress task and sets vehicle back to available in Fleet', async () => {
    const model = makeModel();
    const fleet = { setVehicleStatus: jest.fn(async () => ({})) } as any;
    const svc = new TasksService(model as any, fleet);

    await svc.create({ vehicleId: '65f1a2b3c4d5e6f7a8b9c0d1', type: 'tires', scheduledFor: '2026-12-20T10:00:00Z' });
    await svc.start('task-1');
    const done = await svc.complete('task-1', { notes: 'All good', odometerKm: 30000 });

    expect(done.status).toBe('done');
    expect(done.completedAt).toBeInstanceOf(Date);
    expect(fleet.setVehicleStatus).toHaveBeenLastCalledWith(
      '65f1a2b3c4d5e6f7a8b9c0d1',
      'available',
      expect.stringContaining('completed'),
    );
  });

  it('throws ConflictException when completing a scheduled task directly', async () => {
    const model = makeModel();
    const fleet = { setVehicleStatus: jest.fn() } as any;
    const svc = new TasksService(model as any, fleet);

    await svc.create({ vehicleId: '65f1a2b3c4d5e6f7a8b9c0d1', type: 'repair', scheduledFor: '2026-12-20T10:00:00Z' });
    await expect(svc.complete('task-1')).rejects.toThrow(ConflictException);
  });

  it('throws NotFoundException for unknown task id', async () => {
    const model = makeModel();
    const fleet = { setVehicleStatus: jest.fn() } as any;
    const svc = new TasksService(model as any, fleet);

    await expect(svc.start('missing')).rejects.toThrow(NotFoundException);
  });

  it('autoScheduleInspection is idempotent when an open inspection task exists', async () => {
    const model = makeModel();
    const fleet = { setVehicleStatus: jest.fn(async () => ({})) } as any;
    const svc = new TasksService(model as any, fleet);

    const first = await svc.autoScheduleInspection({ vehicleId: '65f1a2b3c4d5e6f7a8b9c0d1', odometerKm: 10500 });
    const second = await svc.autoScheduleInspection({ vehicleId: '65f1a2b3c4d5e6f7a8b9c0d1', odometerKm: 10550 });

    expect(first.created).toBe(true);
    expect(first.task.status).toBe('in_progress');
    expect(second.created).toBe(false);
    expect(fleet.setVehicleStatus).toHaveBeenCalledTimes(1);
  });
});
