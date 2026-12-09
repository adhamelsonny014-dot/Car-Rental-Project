import { ConflictException } from '@nestjs/common';
import { canTransition, statusesThatCanBecome } from './vehicle-status';
import { VehiclesService } from './vehicles.service';
import { WaitlistService } from './waitlist.service';

describe('vehicle status rules', () => {
  it('allows exactly the contract transitions', () => {
    expect(canTransition('available', 'reserved')).toBe(true);
    expect(canTransition('reserved', 'rented')).toBe(true);
    expect(canTransition('rented', 'available')).toBe(true);
    expect(canTransition('maintenance', 'available')).toBe(true);
    expect(canTransition('out_of_service', 'available')).toBe(true);
    expect(canTransition('available', 'rented')).toBe(false); // must be reserved first
    expect(canTransition('reserved', 'reserved')).toBe(false); // no double booking
    expect(canTransition('rented', 'out_of_service')).toBe(false);
    expect(canTransition('out_of_service', 'reserved')).toBe(false);
  });

  it('lists every status that may become reserved (only available)', () => {
    expect(statusesThatCanBecome('reserved')).toEqual(['available']);
    expect(statusesThatCanBecome('available').sort()).toEqual(['maintenance', 'out_of_service', 'rented', 'reserved']);
  });
});

describe('VehiclesService rules', () => {
  const branch = { id: 'b1', name: 'Cairo Downtown', city: 'Cairo', capacity: 2 };
  let model: any, branches: any, reviews: any, waitlist: WaitlistService<any>, service: VehiclesService;

  beforeEach(() => {
    model = { countDocuments: jest.fn(), create: jest.fn(), findOneAndUpdate: jest.fn(), findById: jest.fn(), findOneAndDelete: jest.fn() };
    branches = { get: jest.fn().mockResolvedValue(branch) };
    reviews = { summary: jest.fn() };
    waitlist = new WaitlistService();
    service = new VehiclesService(model, branches, reviews, waitlist);
  });

  it('refuses a car when the branch is full', async () => {
    model.countDocuments.mockResolvedValue(2);
    await expect(service.create({ branchId: 'b1' } as any)).rejects.toMatchObject({ response: { code: 'BRANCH_FULL' } });
    expect(model.create).not.toHaveBeenCalled();
  });

  it('adds a car when there is room and wakes the waitlist', async () => {
    model.countDocuments.mockResolvedValue(1);
    const car = { status: 'available', category: 'suv', branchId: 'b1' };
    model.create.mockResolvedValue(car);
    const notify = jest.spyOn(waitlist, 'notifyAvailable');
    await expect(service.create({ branchId: 'b1' } as any)).resolves.toBe(car);
    expect(notify).toHaveBeenCalledWith(car);
  });

  it('refuses a status change the rules forbid (409 with the current status)', async () => {
    model.findOneAndUpdate.mockResolvedValue(null);
    model.findById.mockResolvedValue({ status: 'rented' });
    const err = await service.setStatus('v1', 'reserved').catch((e) => e);
    expect(err).toBeInstanceOf(ConflictException);
    expect(err.getResponse().message).toBe('A rented car cannot become reserved');
    // the update itself only matches cars allowed to become reserved (atomic, no double booking)
    expect(model.findOneAndUpdate.mock.calls[0][0]).toEqual({ _id: 'v1', status: { $in: ['available'] } });
  });

  it('will not delete a reserved or rented car', async () => {
    model.findOneAndDelete.mockResolvedValue(null);
    model.findById.mockResolvedValue({ status: 'reserved' });
    await expect(service.remove('v1')).rejects.toMatchObject({ response: { code: 'VEHICLE_IN_USE' } });
  });
});

describe('waitlist long poll', () => {
  const suvAtB1 = (v: any) => v.category === 'suv' && v.branchId === 'b1';

  it('answers at once when a car is already free', async () => {
    const w = new WaitlistService<any>();
    await expect(w.wait(suvAtB1, async () => ({ id: 'now' }))).resolves.toEqual({ id: 'now' });
    expect(w.waiting).toBe(0);
  });

  it('answers when a matching car becomes available, ignoring others', async () => {
    const w = new WaitlistService<any>();
    const pending = w.wait(suvAtB1, async () => null);
    await Promise.resolve();
    w.notifyAvailable({ id: 'x', category: 'van', branchId: 'b1' }); // wrong category: still waiting
    expect(w.waiting).toBe(1);
    w.notifyAvailable({ id: 'y', category: 'suv', branchId: 'b1' });
    await expect(pending).resolves.toMatchObject({ id: 'y' });
    expect(w.waiting).toBe(0);
  });

  it('gives up after the hold time with null', async () => {
    const w = new WaitlistService<any>();
    w.holdMs = 30;
    await expect(w.wait(suvAtB1, async () => null)).resolves.toBeNull();
    expect(w.waiting).toBe(0);
  });

  it('never misses a car freed while the database is being checked', async () => {
    const w = new WaitlistService<any>();
    const pending = w.wait(suvAtB1, async () => {
      w.notifyAvailable({ id: 'race', category: 'suv', branchId: 'b1' }); // freed mid-check
      return null;
    });
    await expect(pending).resolves.toMatchObject({ id: 'race' });
  });
});
