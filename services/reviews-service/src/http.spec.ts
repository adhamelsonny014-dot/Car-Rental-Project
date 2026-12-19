/**
 * HTTP-level tests: the real controllers, guards, pipes, validation, error filter and response wrapper in a real Nest app
 * on a random port. Only MongoDB is replaced (a mock model), so these run without a database.
 */
import { createApp } from '@app/common';
import { INestApplication, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { getModelToken } from '@nestjs/mongoose';
import { InternalSecretGuard } from '@app/common';
import { BookingClient, NotificationsClient } from './reviews/clients';
import { Review } from './reviews/review.schema';
import { InternalReviewsController, ReviewsController } from './reviews/reviews.controller';
import { ReviewsService } from './reviews/reviews.service';

const ME = '6750f0c2a1b2c3d4e5f6000a';
const BK = '6750f0c2a1b2c3d4e5f60b01';
const VEH = '6750f0c2a1b2c3d4e5f60001';
const model: any = {
  exists: jest.fn(), create: jest.fn(), aggregate: jest.fn(), find: jest.fn(), countDocuments: jest.fn(), findByIdAndDelete: jest.fn(),
};

@Module({
  controllers: [ReviewsController, InternalReviewsController],
  providers: [
    ReviewsService, BookingClient,
    { provide: NotificationsClient, useValue: { send: jest.fn() } },
    { provide: getModelToken(Review.name), useValue: model },
    { provide: APP_GUARD, useClass: InternalSecretGuard },
  ],
})
class TestModule {}

describe('reviews-service over HTTP', () => {
  let app: INestApplication, base: string;
  const call = (method: string, path: string, opts: { role?: string; body?: unknown; secret?: boolean } = {}) =>
    fetch(base + path, {
      method,
      headers: {
        'content-type': 'application/json',
        ...(opts.secret === false ? {} : { 'x-internal-secret': 'test-secret' }),
        ...(opts.role ? { 'x-user-id': ME, 'x-user-role': opts.role } : {}),
      },
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    }).then(async (r) => ({ status: r.status, body: await r.json() as any }));

  beforeAll(async () => {
    process.env.INTERNAL_SECRET = 'test-secret';
    delete process.env.BOOKING_SERVICE_URL; // booking stub: completed trip owned by the caller
    app = await createApp(TestModule, 'test');
    app.useLogger(false);
    await app.listen(0, '127.0.0.1');
    base = await app.getUrl();
  });
  afterAll(() => app.close());
  beforeEach(() => {
    jest.clearAllMocks();
    model.exists.mockResolvedValue(null);
    model.create.mockImplementation(async (d: any) => ({ id: 'r1', ...d }));
  });

  const valid = { bookingId: BK, carRating: 5, branchRating: 4, comment: 'nice' };

  it('POST /reviews as a customer: 201 { success, data }', async () => {
    const r = await call('POST', '/reviews', { role: 'customer', body: valid });
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ success: true, data: { id: 'r1', bookingId: BK, customerId: ME, carRating: 5, branchRating: 4 } });
  });

  it.each([
    ['rating 6', { ...valid, carRating: 6 }],
    ['rating 0', { ...valid, branchRating: 0 }],
    ['rating 4.5', { ...valid, carRating: 4.5 }],
    ['bad booking id', { ...valid, bookingId: 'abc' }],
    ['missing rating', { bookingId: BK, branchRating: 3 }],
    ['unknown field (cannot choose the car yourself)', { ...valid, vehicleId: VEH }],
    ['comment too long', { ...valid, comment: 'x'.repeat(1001) }],
  ])('POST /reviews with %s: 400 VALIDATION_ERROR', async (_n, body) => {
    const r = await call('POST', '/reviews', { role: 'customer', body });
    expect(r.status).toBe(400);
    expect(r.body).toMatchObject({ success: false, error: { code: 'VALIDATION_ERROR' } });
    expect(model.create).not.toHaveBeenCalled();
  });

  it('POST /reviews: staff 403, guest 401, no internal secret 403', async () => {
    expect((await call('POST', '/reviews', { role: 'staff', body: valid })).status).toBe(403);
    expect((await call('POST', '/reviews', { body: valid })).status).toBe(401);
    expect((await call('POST', '/reviews', { role: 'customer', body: valid, secret: false })).status).toBe(403);
  });

  it('POST /reviews twice for the same trip: 409 ALREADY_REVIEWED', async () => {
    model.exists.mockResolvedValue({ _id: 'x' });
    const r = await call('POST', '/reviews', { role: 'customer', body: valid });
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('ALREADY_REVIEWED');
  });

  it('GET /reviews/vehicles/:id is public and carries the average', async () => {
    model.aggregate.mockResolvedValue([{ average: 4.5, count: 2 }]);
    model.find.mockReturnValue({ sort: () => ({ skip: () => ({ limit: async () => [{ id: 'r1', carRating: 5 }, { id: 'r2', carRating: 4 }] }) }) });
    const r = await call('GET', `/reviews/vehicles/${VEH}?limit=10`);
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({ vehicleId: VEH, average: 4.5, count: 2, page: 1, limit: 10, totalPages: 1 });
    expect(r.body.data.reviews).toHaveLength(2);
  });

  it('GET /reviews/vehicles/not-an-id: 400 (pipe), not a database error', async () => {
    expect((await call('GET', '/reviews/vehicles/not-an-id')).status).toBe(400);
  });

  it('GET /reviews/top is public, validates ?limit=', async () => {
    model.aggregate.mockResolvedValue([]);
    const ok = await call('GET', '/reviews/top?limit=3');
    expect(ok.status).toBe(200);
    expect(ok.body.data).toEqual({ vehicles: [], branches: [] });
    expect((await call('GET', '/reviews/top?limit=0')).status).toBe(400);
    expect((await call('GET', '/reviews/top?limit=99')).status).toBe(400);
  });

  it('GET /reviews/mine: customers only, paginated meta', async () => {
    model.find.mockReturnValue({ sort: () => ({ skip: () => ({ limit: async () => [{ id: 'r1' }] }) }) });
    model.countDocuments.mockResolvedValue(41);
    const r = await call('GET', '/reviews/mine?page=2&limit=20', { role: 'customer' });
    expect(r.status).toBe(200);
    expect(r.body.meta).toEqual({ page: 2, limit: 20, total: 41, totalPages: 3 });
    expect((await call('GET', '/reviews/mine')).status).toBe(401);
    expect((await call('GET', '/reviews/mine', { role: 'staff' })).status).toBe(403);
  });

  it('DELETE /reviews/:id: admin only', async () => {
    model.findByIdAndDelete.mockResolvedValue({ id: 'r1' });
    expect((await call('DELETE', `/reviews/${BK}`, { role: 'customer' })).status).toBe(403);
    expect((await call('DELETE', `/reviews/${BK}`, { role: 'staff' })).status).toBe(403);
    const ok = await call('DELETE', `/reviews/${BK}`, { role: 'admin' });
    expect(ok.status).toBe(200);
    model.findByIdAndDelete.mockResolvedValue(null);
    expect((await call('DELETE', `/reviews/${BK}`, { role: 'admin' })).status).toBe(404);
  });

  it('GET /internal/reviews/vehicles/:id/summary: the exact contract for Fleet', async () => {
    model.aggregate.mockResolvedValue([{ average: 14 / 3, count: 3 }]);
    const r = await call('GET', `/internal/reviews/vehicles/${VEH}/summary`);
    expect(r.body).toEqual({ success: true, data: { vehicleId: VEH, average: 4.67, count: 3 } });
    model.aggregate.mockResolvedValue([]);
    expect((await call('GET', `/internal/reviews/vehicles/${VEH}/summary`)).body.data).toEqual({ vehicleId: VEH, average: 0, count: 0 });
    expect((await call('GET', `/internal/reviews/vehicles/${VEH}/summary`, { secret: false })).status).toBe(403);
  });
});
