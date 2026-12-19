import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ParseLimitPipe } from '../common/parse-limit.pipe';
import { RolesGuard, Roles } from '../common/roles.guard';
import { BookingClient, BookingSummary, NotificationsClient } from './clients';
import { ReviewsService, round2 } from './reviews.service';

const ME = '6750f0c2a1b2c3d4e5f6000a';
const BOOKING_ID = '6750f0c2a1b2c3d4e5f60b01';
const booking = (over: Partial<BookingSummary> = {}): BookingSummary => ({
  id: BOOKING_ID, customerId: ME, vehicleId: 'veh1', branchId: 'br1', startDate: '2026-01-01', endDate: '2026-01-03',
  status: 'completed', total: 3000, extras: [], ...over,
});
const dto = { bookingId: BOOKING_ID, carRating: 5, branchRating: 4, comment: 'great' };

describe('ReviewsService.create rules', () => {
  let model: any, bookings: { get: jest.Mock }, notifications: { send: jest.Mock }, service: ReviewsService;

  beforeEach(() => {
    model = { exists: jest.fn().mockResolvedValue(null), create: jest.fn(async (d) => ({ id: 'r1', ...d })), aggregate: jest.fn(), find: jest.fn(), countDocuments: jest.fn(), findByIdAndDelete: jest.fn() };
    bookings = { get: jest.fn().mockResolvedValue(booking()) };
    notifications = { send: jest.fn() };
    service = new ReviewsService(model, bookings as unknown as BookingClient, notifications as any);
  });

  it('saves the review with the car and branch of the BOOKING (not from the request) and thanks the customer', async () => {
    const r: any = await service.create(ME, dto);
    expect(model.create).toHaveBeenCalledWith({ bookingId: BOOKING_ID, customerId: ME, vehicleId: 'veh1', branchId: 'br1', carRating: 5, branchRating: 4, comment: 'great' });
    expect(r.vehicleId).toBe('veh1');
    expect(notifications.send).toHaveBeenCalledWith(ME, 'review.thanks', expect.any(String), expect.any(String));
  });

  it("refuses someone else's booking (403 NOT_YOUR_BOOKING)", async () => {
    bookings.get.mockResolvedValue(booking({ customerId: 'someone-else' }));
    await expect(service.create(ME, dto)).rejects.toMatchObject({ status: 403, response: { code: 'NOT_YOUR_BOOKING' } });
    expect(model.create).not.toHaveBeenCalled();
  });

  it.each(['pending', 'confirmed', 'ready', 'active', 'cancelled'] as const)('refuses a %s booking (409 BOOKING_NOT_COMPLETED)', async (status) => {
    bookings.get.mockResolvedValue(booking({ status }));
    await expect(service.create(ME, dto)).rejects.toMatchObject({ status: 409, response: { code: 'BOOKING_NOT_COMPLETED' } });
    expect(model.create).not.toHaveBeenCalled();
  });

  it('refuses a second review for the same trip (409 ALREADY_REVIEWED)', async () => {
    model.exists.mockResolvedValue({ _id: 'x' });
    await expect(service.create(ME, dto)).rejects.toMatchObject({ status: 409, response: { code: 'ALREADY_REVIEWED' } });
    expect(model.create).not.toHaveBeenCalled();
  });

  it('turns the unique-index error of two simultaneous requests into the same 409', async () => {
    model.create.mockRejectedValue({ code: 11000 });
    await expect(service.create(ME, dto)).rejects.toMatchObject({ status: 409, response: { code: 'ALREADY_REVIEWED' } });
    expect(notifications.send).not.toHaveBeenCalled();
  });
});

describe('ReviewsService ratings', () => {
  let model: any, service: ReviewsService;
  beforeEach(() => {
    model = { aggregate: jest.fn() };
    service = new ReviewsService(model, {} as any, {} as any);
  });

  it('summary rounds the average to 2 decimals', async () => {
    model.aggregate.mockResolvedValue([{ _id: null, average: 14 / 3, count: 3 }]);
    await expect(service.summary('veh1')).resolves.toEqual({ vehicleId: 'veh1', average: 4.67, count: 3 });
    expect(model.aggregate.mock.calls[0][0][0]).toEqual({ $match: { vehicleId: 'veh1' } });
  });

  it('a car without reviews is { average: 0, count: 0 }, not an error (Fleet shows "No reviews yet")', async () => {
    model.aggregate.mockResolvedValue([]);
    await expect(service.summary('veh9')).resolves.toEqual({ vehicleId: 'veh9', average: 0, count: 0 });
  });

  it('top: highest average first, the count breaks ties, honours limit and minReviews', async () => {
    model.aggregate
      .mockResolvedValueOnce([{ _id: 'v1', average: 4.5, count: 10 }])
      .mockResolvedValueOnce([{ _id: 'b1', average: 4, count: 3 }]);
    const res = await service.top(3, 2);
    expect(res).toEqual({ vehicles: [{ vehicleId: 'v1', average: 4.5, count: 10 }], branches: [{ branchId: 'b1', average: 4, count: 3 }] });
    const pipeline = model.aggregate.mock.calls[0][0];
    expect(pipeline).toContainEqual({ $match: { count: { $gte: 2 } } });
    expect(pipeline).toContainEqual({ $sort: { average: -1, count: -1, _id: 1 } });
    expect(pipeline).toContainEqual({ $limit: 3 });
  });

  it('removing an unknown review is 404', async () => {
    model.findByIdAndDelete = jest.fn().mockResolvedValue(null);
    await expect(service.remove('nope')).rejects.toMatchObject({ status: 404, response: { code: 'REVIEW_NOT_FOUND' } });
  });

  it('round2', () => {
    expect(round2(4.666)).toBe(4.67);
    expect(round2(5)).toBe(5);
  });
});

describe('RolesGuard', () => {
  class Dummy { @Roles('admin' as any) adminOnly() {} open() {} }
  const ctx = (handler: Function, role?: string) =>
    ({ getHandler: () => handler, getClass: () => Dummy, switchToHttp: () => ({ getRequest: () => ({ headers: role ? { 'x-user-role': role } : {} }) }) }) as unknown as ExecutionContext;
  const guard = new RolesGuard(new Reflector());

  it('lets the right role in, refuses the others (403) and guests (401), ignores routes without @Roles', () => {
    expect(guard.canActivate(ctx(Dummy.prototype.adminOnly, 'admin'))).toBe(true);
    expect(() => guard.canActivate(ctx(Dummy.prototype.adminOnly, 'customer'))).toThrow('Only admin can do this');
    expect(() => guard.canActivate(ctx(Dummy.prototype.adminOnly))).toThrow('Login required');
    expect(guard.canActivate(ctx(Dummy.prototype.open))).toBe(true);
  });
});

describe('ParseLimitPipe', () => {
  const pipe = new ParseLimitPipe(5, 20);
  it('defaults, accepts 1..max, rejects the rest with 400', () => {
    expect(pipe.transform(undefined)).toBe(5);
    expect(pipe.transform('7')).toBe(7);
    for (const bad of ['0', '21', 'abc', '2.5', '-1']) expect(() => pipe.transform(bad)).toThrow('limit must be');
  });
});

describe('BookingClient stub', () => {
  it('without BOOKING_SERVICE_URL it answers in the contract shape, owned by the caller', async () => {
    delete process.env.BOOKING_SERVICE_URL;
    delete process.env.BOOKING_STUB;
    const b = await new BookingClient().get(BOOKING_ID, ME);
    expect(b).toMatchObject({ id: BOOKING_ID, customerId: ME, status: 'completed' });
    expect(Object.keys(b).sort()).toEqual(['branchId', 'customerId', 'endDate', 'extras', 'id', 'startDate', 'status', 'total', 'vehicleId']);
  });
});

describe('NotificationsClient', () => {
  it('is fire-and-forget: an unreachable loyalty-service never throws or rejects (a review must still be saved)', async () => {
    process.env.LOYALTY_SERVICE_URL = 'http://127.0.0.1:1';
    const client = new NotificationsClient();
    expect(client.send('u1', 'review.thanks', 't', 'm')).toBeUndefined();
    await new Promise((r) => setTimeout(r, 100)); // no unhandled rejection
    delete process.env.LOYALTY_SERVICE_URL;
  });
});
