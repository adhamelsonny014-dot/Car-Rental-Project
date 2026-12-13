/**
 * HTTP-level tests with a real Nest app on a random port, including a real Server-Sent Events connection.
 * Only MongoDB is replaced (mock models), so these run without a database.
 */
import { createApp, InternalSecretGuard } from '@app/common';
import { INestApplication, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { getModelToken } from '@nestjs/mongoose';
import { BookingClient, PaymentsClient } from './loyalty/clients';
import { FeedService } from './loyalty/feed.service';
import { InternalLoyaltyController, LoyaltyController } from './loyalty/loyalty.controller';
import { LoyaltyService } from './loyalty/loyalty.service';
import { Alert, LoyaltyAccount } from './loyalty/schemas';

const ME = '6750f0c2a1b2c3d4e5f6000a';
const OTHER = '6750f0c2a1b2c3d4e5f6000b';
const BK = '6750f0c2a1b2c3d4e5f61388'; // stub total = 0x1388 = 5000 EGP -> 500 points
const accounts: any = { findOne: jest.fn(), findOneAndUpdate: jest.fn(), updateOne: jest.fn() };
const alerts: any = { create: jest.fn(), countDocuments: jest.fn(), find: jest.fn(), findOneAndUpdate: jest.fn() };

@Module({
  controllers: [LoyaltyController, InternalLoyaltyController],
  providers: [
    LoyaltyService, FeedService, BookingClient, PaymentsClient,
    { provide: getModelToken(LoyaltyAccount.name), useValue: accounts },
    { provide: getModelToken(Alert.name), useValue: alerts },
    { provide: APP_GUARD, useClass: InternalSecretGuard },
  ],
})
class TestModule {}

/** Reads an SSE response and lets a test wait for "the next event of type X". */
async function openFeed(base: string, userId: string, role = 'customer') {
  const ctl = new AbortController();
  const res = await fetch(`${base}/loyalty/feed`, { headers: { 'x-internal-secret': 'test-secret', 'x-user-id': userId, 'x-user-role': role }, signal: ctl.signal });
  const reader = res.body?.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  const events: { event: string; data: any }[] = [];
  const pump = (async () => {
    try {
      while (reader) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let i;
        while ((i = buffer.indexOf('\n\n')) >= 0) {
          const block = buffer.slice(0, i);
          buffer = buffer.slice(i + 2);
          const event = /^event: (.*)$/m.exec(block)?.[1] ?? 'message';
          const data = /^data: (.*)$/m.exec(block)?.[1];
          events.push({ event, data: data ? JSON.parse(data) : undefined });
        }
      }
    } catch { /* aborted */ }
  })();
  const waitFor = async (type: string, timeoutMs = 2000) => {
    const start = Date.now();
    for (;;) {
      const hit = events.find((e) => e.event === type);
      if (hit) return hit;
      if (Date.now() - start > timeoutMs) throw new Error(`no ${type} event; got ${JSON.stringify(events)}`);
      await new Promise((r) => setTimeout(r, 10));
    }
  };
  return { res, events, waitFor, close: () => { ctl.abort(); return pump; } };
}

describe('loyalty-service over HTTP', () => {
  let app: INestApplication, base: string;
  const call = (method: string, path: string, opts: { role?: string; user?: string; body?: unknown; secret?: boolean } = {}) =>
    fetch(base + path, {
      method,
      headers: {
        'content-type': 'application/json',
        ...(opts.secret === false ? {} : { 'x-internal-secret': 'test-secret' }),
        ...(opts.role ? { 'x-user-id': opts.user ?? ME, 'x-user-role': opts.role } : {}),
      },
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    }).then(async (r) => ({ status: r.status, body: await r.json() as any }));

  beforeAll(async () => {
    process.env.INTERNAL_SECRET = 'test-secret';
    delete process.env.BOOKING_SERVICE_URL; // stubs
    delete process.env.PAYMENTS_SERVICE_URL;
    app = await createApp(TestModule, 'test');
    app.useLogger(false);
    await app.listen(0, '127.0.0.1');
    base = await app.getUrl();
  });
  afterAll(() => app.close());
  beforeEach(() => {
    jest.clearAllMocks();
    accounts.findOne.mockResolvedValue(null);
    alerts.create.mockImplementation(async (a: any) => ({ _id: 'al1', ...a }));
  });

  it('GET /loyalty/feed is a real event stream: connected first, only the user\'s own events, nothing wrapped in { success }', async () => {
    const mine = await openFeed(base, ME);
    const theirs = await openFeed(base, OTHER);
    expect(mine.res.status).toBe(200);
    expect(mine.res.headers.get('content-type')).toMatch(/text\/event-stream/);
    await mine.waitFor('connected');

    accounts.findOneAndUpdate.mockResolvedValue({ _id: 'acc', customerId: ME, points: 500, tier: 'bronze', history: [{ bookingId: BK, points: 500 }] });
    const t0 = Date.now();
    const r = await call('POST', '/internal/loyalty/trip-completed', { body: { bookingId: BK, customerId: ME } });
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ success: true, data: { pointsAwarded: 500, tier: 'silver' } });

    const earned = await mine.waitFor('points.earned');
    expect(earned.data).toEqual({ points: 500, total: 500, bookingId: BK });
    expect((await mine.waitFor('tier.upgraded')).data).toEqual({ from: 'bronze', to: 'silver' });
    expect((await mine.waitFor('alert')).data).toMatchObject({ title: 'You earned 500 points' });
    expect(Date.now() - t0).toBeLessThan(1000); // "instantly"

    expect(theirs.events.map((e) => e.event)).toEqual(['connected']); // the other customer saw nothing
    await Promise.all([mine.close(), theirs.close()]);
  });

  it('GET /loyalty/feed: staff 403, guest 401, no internal secret 403', async () => {
    expect((await call('GET', '/loyalty/feed', { role: 'staff' })).status).toBe(403);
    expect((await call('GET', '/loyalty/feed')).status).toBe(401);
    expect((await call('GET', '/loyalty/feed', { role: 'customer', secret: false })).status).toBe(403);
  });

  it('POST /internal/notifications saves the alert and pushes it to the open feed', async () => {
    const feed = await openFeed(base, ME);
    await feed.waitFor('connected');
    const r = await call('POST', '/internal/notifications', { body: { userId: ME, type: 'review.thanks', title: 'Thanks', message: 'for your review' } });
    expect(r.status).toBe(201);
    expect((await feed.waitFor('alert')).data).toEqual({ id: 'al1', type: 'review.thanks', title: 'Thanks', message: 'for your review' });
    await feed.close();
  });

  it('POST /internal/loyalty/trip-completed: validates the body, needs the internal secret', async () => {
    expect((await call('POST', '/internal/loyalty/trip-completed', { body: { bookingId: 'x', customerId: ME } })).status).toBe(400);
    expect((await call('POST', '/internal/loyalty/trip-completed', { body: { bookingId: BK } })).status).toBe(400);
    expect((await call('POST', '/internal/loyalty/trip-completed', { body: { bookingId: BK, customerId: ME, total: 99999 } })).status).toBe(400); // cannot send your own total
    expect((await call('POST', '/internal/loyalty/trip-completed', { body: { bookingId: BK, customerId: ME }, secret: false })).status).toBe(403);
    expect(accounts.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('trip-completed twice for one booking returns the same answer and awards once', async () => {
    const entry = { bookingId: BK, points: 500 };
    accounts.findOne.mockResolvedValue({ points: 500, history: [entry] });
    const r = await call('POST', '/internal/loyalty/trip-completed', { body: { bookingId: BK, customerId: ME } });
    expect(r.body.data).toEqual({ pointsAwarded: 500, tier: 'silver' });
    expect(accounts.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('GET /loyalty/me: customer only, points + tier + progress', async () => {
    accounts.findOne.mockResolvedValue({ points: 120, history: [{ type: 'trip', bookingId: BK, points: 120, at: new Date() }] });
    alerts.countDocuments.mockResolvedValue(1);
    const r = await call('GET', '/loyalty/me', { role: 'customer' });
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({ customerId: ME, points: 120, tier: 'bronze', nextTier: { tier: 'silver', pointsNeeded: 380 }, unreadAlerts: 1 });
    expect((await call('GET', '/loyalty/me')).status).toBe(401);
    expect((await call('GET', '/loyalty/me', { role: 'admin' })).status).toBe(403);
  });

  it('GET /loyalty/me/alerts is paginated; PATCH .../read: bad id 400, not mine 404, mine 200', async () => {
    alerts.find.mockReturnValue({ sort: () => ({ skip: () => ({ limit: async () => [{ id: 'a1' }] }) }) });
    alerts.countDocuments.mockResolvedValue(1);
    const list = await call('GET', '/loyalty/me/alerts?unread=true', { role: 'customer' });
    expect(list.body.meta).toMatchObject({ page: 1, total: 1 });
    expect(alerts.countDocuments).toHaveBeenCalledWith({ userId: ME, read: false });

    expect((await call('PATCH', '/loyalty/me/alerts/nope/read', { role: 'customer' })).status).toBe(400);
    alerts.findOneAndUpdate.mockResolvedValue(null);
    expect((await call('PATCH', `/loyalty/me/alerts/${BK}/read`, { role: 'customer' })).status).toBe(404);
    alerts.findOneAndUpdate.mockResolvedValue({ id: BK, read: true });
    const ok = await call('PATCH', `/loyalty/me/alerts/${BK}/read`, { role: 'customer' });
    expect(ok.status).toBe(200);
    expect(ok.body.data.read).toBe(true);
  });
});
