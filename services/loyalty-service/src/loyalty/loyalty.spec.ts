import { firstValueFrom, take, toArray } from 'rxjs';
import { BookingClient, BookingSummary, PaymentsClient } from './clients';
import { FeedEvent, FeedService } from './feed.service';
import { LoyaltyService } from './loyalty.service';
import { nextTier, pointsFor, tierFor } from './tiers';

const ME = '6750f0c2a1b2c3d4e5f6000a';
const BK = '6750f0c2a1b2c3d4e5f60b01';

describe('points and tiers (team contract)', () => {
  it('points = floor(total / 10)', () => {
    expect(pointsFor(3600)).toBe(360);
    expect(pointsFor(1999)).toBe(199);
    expect(pointsFor(9)).toBe(0);
    expect(pointsFor(0)).toBe(0);
  });

  it('bronze 0+, silver 500+, gold 1500+ (boundaries)', () => {
    expect(tierFor(0)).toBe('bronze');
    expect(tierFor(499)).toBe('bronze');
    expect(tierFor(500)).toBe('silver');
    expect(tierFor(1499)).toBe('silver');
    expect(tierFor(1500)).toBe('gold');
    expect(tierFor(99999)).toBe('gold');
  });

  it('how far to the next tier (null for gold)', () => {
    expect(nextTier(120)).toEqual({ tier: 'silver', pointsNeeded: 380 });
    expect(nextTier(500)).toEqual({ tier: 'gold', pointsNeeded: 1000 });
    expect(nextTier(1500)).toBeNull();
  });
});

describe('LoyaltyService.tripCompleted', () => {
  let accounts: any, alerts: any, bookings: { get: jest.Mock }, payments: { forBooking: jest.Mock }, feed: FeedService, service: LoyaltyService, pushed: { userId: string; type: string; data: any }[];

  const booking = (over: Partial<BookingSummary> = {}): BookingSummary => ({
    id: BK, customerId: ME, vehicleId: 'v', branchId: 'b', startDate: '', endDate: '', status: 'completed', total: 3600, extras: [], ...over,
  });
  /** What Mongo returns after the atomic update: the account with the new total. */
  const account = (points: number, tier = 'bronze') => ({ _id: 'acc1', customerId: ME, points, tier, history: [{ bookingId: BK, points: 360 }] });

  beforeEach(() => {
    accounts = { findOne: jest.fn().mockResolvedValue(null), findOneAndUpdate: jest.fn().mockResolvedValue(account(360)), updateOne: jest.fn() };
    alerts = { create: jest.fn(async (a) => ({ _id: 'al1', ...a })), countDocuments: jest.fn(), find: jest.fn(), findOneAndUpdate: jest.fn() };
    bookings = { get: jest.fn().mockResolvedValue(booking()) };
    payments = { forBooking: jest.fn().mockResolvedValue([{ id: 'p1', type: 'deposit', amount: 3600, status: 'captured' }]) };
    feed = new FeedService();
    pushed = [];
    jest.spyOn(feed, 'push').mockImplementation((userId, type, data) => void pushed.push({ userId, type, data }));
    service = new LoyaltyService(accounts, alerts, bookings as unknown as BookingClient, payments as unknown as PaymentsClient, feed);
  });

  it('awards floor(total/10) points in one atomic update that only matches while the booking is NOT in the history', async () => {
    await expect(service.tripCompleted({ bookingId: BK, customerId: ME })).resolves.toEqual({ pointsAwarded: 360, tier: 'bronze' });
    const [filter, update, opts] = accounts.findOneAndUpdate.mock.calls[0];
    expect(filter).toEqual({ customerId: ME, 'history.bookingId': { $ne: BK } });
    expect(update.$inc).toEqual({ points: 360 });
    expect(update.$push.history).toMatchObject({ type: 'trip', points: 360, bookingId: BK });
    expect(opts).toMatchObject({ upsert: true, new: true });
  });

  it('pushes points.earned { points, total, bookingId } and an alert, but no tier.upgraded inside the same tier', async () => {
    await service.tripCompleted({ bookingId: BK, customerId: ME });
    expect(pushed.map((p) => p.type)).toEqual(['points.earned', 'alert']);
    expect(pushed[0]).toEqual({ userId: ME, type: 'points.earned', data: { points: 360, total: 360, bookingId: BK } });
    expect(pushed[1].data).toMatchObject({ title: 'You earned 360 points' });
    expect(alerts.create).toHaveBeenCalledWith(expect.objectContaining({ userId: ME, type: 'points.earned' }));
    expect(accounts.updateOne).not.toHaveBeenCalled();
  });

  it('crossing 500 points: tier becomes silver, tier.upgraded { from, to } is pushed, and the stored tier is updated', async () => {
    accounts.findOneAndUpdate.mockResolvedValue({ ...account(540), history: [{ bookingId: BK, points: 360 }] }); // 180 before + 360
    await expect(service.tripCompleted({ bookingId: BK, customerId: ME })).resolves.toEqual({ pointsAwarded: 360, tier: 'silver' });
    expect(pushed.map((p) => p.type)).toEqual(['points.earned', 'alert', 'tier.upgraded', 'alert']);
    expect(pushed[2].data).toEqual({ from: 'bronze', to: 'silver' });
    expect(pushed[3].data).toMatchObject({ title: 'Welcome to silver!' });
    expect(accounts.updateOne).toHaveBeenCalledWith({ _id: 'acc1', tier: 'bronze' }, { $set: { tier: 'silver' } });
    expect(alerts.create).toHaveBeenCalledTimes(2); // points alert + tier alert
  });

  it('can jump two tiers at once (bronze -> gold)', async () => {
    bookings.get.mockResolvedValue(booking({ total: 20000 }));
    accounts.findOneAndUpdate.mockResolvedValue({ ...account(2100), history: [{ bookingId: BK, points: 2000 }] });
    await expect(service.tripCompleted({ bookingId: BK, customerId: ME })).resolves.toEqual({ pointsAwarded: 2000, tier: 'gold' });
    expect(pushed[2].data).toEqual({ from: 'bronze', to: 'gold' });
  });

  it('is idempotent: a booking already in the history gives the same answer and changes nothing', async () => {
    accounts.findOne.mockResolvedValue(account(540, 'silver'));
    await expect(service.tripCompleted({ bookingId: BK, customerId: ME })).resolves.toEqual({ pointsAwarded: 360, tier: 'silver' });
    expect(bookings.get).not.toHaveBeenCalled();
    expect(accounts.findOneAndUpdate).not.toHaveBeenCalled();
    expect(pushed).toHaveLength(0);
  });

  it('two simultaneous calls: the loser hits the unique index and returns the winner\'s result without a second award', async () => {
    accounts.findOne.mockResolvedValueOnce(null).mockResolvedValueOnce(account(360));
    accounts.findOneAndUpdate.mockRejectedValue({ code: 11000 });
    await expect(service.tripCompleted({ bookingId: BK, customerId: ME })).resolves.toEqual({ pointsAwarded: 360, tier: 'bronze' });
    expect(pushed).toHaveLength(0);
  });

  it.each(['pending', 'confirmed', 'ready', 'active', 'cancelled'] as const)('no points for a %s booking (409 BOOKING_NOT_COMPLETED)', async (status) => {
    bookings.get.mockResolvedValue(booking({ status }));
    await expect(service.tripCompleted({ bookingId: BK, customerId: ME })).rejects.toMatchObject({ status: 409, response: { code: 'BOOKING_NOT_COMPLETED' } });
    expect(accounts.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it.each(['pending', 'failed', 'refunded'])('no points when the only payment is %s (409 PAYMENT_NOT_CAPTURED)', async (status) => {
    payments.forBooking.mockResolvedValue([{ id: 'p1', type: 'deposit', amount: 3600, status }]);
    await expect(service.tripCompleted({ bookingId: BK, customerId: ME })).rejects.toMatchObject({ status: 409, response: { code: 'PAYMENT_NOT_CAPTURED' } });
    expect(accounts.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('no points when there is no payment at all', async () => {
    payments.forBooking.mockResolvedValue([]);
    await expect(service.tripCompleted({ bookingId: BK, customerId: ME })).rejects.toMatchObject({ response: { code: 'PAYMENT_NOT_CAPTURED' } });
  });

  it('a captured payment is enough even if another one of the booking failed', async () => {
    payments.forBooking.mockResolvedValue([{ id: 'p1', type: 'deposit', amount: 1, status: 'failed' }, { id: 'p2', type: 'deposit', amount: 3600, status: 'captured' }]);
    await expect(service.tripCompleted({ bookingId: BK, customerId: ME })).resolves.toMatchObject({ pointsAwarded: 360 });
  });

  it("refuses another customer's booking (409 CUSTOMER_MISMATCH)", async () => {
    bookings.get.mockResolvedValue(booking({ customerId: 'someone-else' }));
    await expect(service.tripCompleted({ bookingId: BK, customerId: ME })).rejects.toMatchObject({ response: { code: 'CUSTOMER_MISMATCH' } });
  });

  it('a trip under 10 EGP is recorded (so it is never awarded twice) but announces nothing', async () => {
    bookings.get.mockResolvedValue(booking({ total: 9 }));
    accounts.findOneAndUpdate.mockResolvedValue({ ...account(0), history: [{ bookingId: BK, points: 0 }] });
    await expect(service.tripCompleted({ bookingId: BK, customerId: ME })).resolves.toEqual({ pointsAwarded: 0, tier: 'bronze' });
    expect(pushed).toHaveLength(0);
  });

  it('a failing alert never undoes the saved points', async () => {
    alerts.create.mockRejectedValue(new Error('db down'));
    await expect(service.tripCompleted({ bookingId: BK, customerId: ME })).resolves.toEqual({ pointsAwarded: 360, tier: 'bronze' });
  });
});

describe('LoyaltyService reads and alerts', () => {
  it('a customer without an account has 0 points, bronze and needs 500 for silver (a read creates nothing)', async () => {
    const accounts: any = { findOne: jest.fn().mockResolvedValue(null) };
    const alerts: any = { countDocuments: jest.fn().mockResolvedValue(2) };
    const s = new LoyaltyService(accounts, alerts, {} as any, {} as any, new FeedService());
    await expect(s.me(ME)).resolves.toEqual({ customerId: ME, points: 0, tier: 'bronze', nextTier: { tier: 'silver', pointsNeeded: 500 }, history: [], unreadAlerts: 2 });
  });

  it('history is newest first', async () => {
    const accounts: any = { findOne: jest.fn().mockResolvedValue({ points: 30, history: [{ bookingId: 'a', points: 10 }, { bookingId: 'b', points: 20 }] }) };
    const alerts: any = { countDocuments: jest.fn().mockResolvedValue(0) };
    const me = await new LoyaltyService(accounts, alerts, {} as any, {} as any, new FeedService()).me(ME);
    expect(me.history.map((h) => h.bookingId)).toEqual(['b', 'a']);
  });

  it("marking someone else's alert as read is 404 (the query includes the owner)", async () => {
    const alerts: any = { findOneAndUpdate: jest.fn().mockResolvedValue(null) };
    const s = new LoyaltyService({} as any, alerts, {} as any, {} as any, new FeedService());
    await expect(s.markRead(ME, 'al1')).rejects.toMatchObject({ status: 404, response: { code: 'ALERT_NOT_FOUND' } });
    expect(alerts.findOneAndUpdate).toHaveBeenCalledWith({ _id: 'al1', userId: ME }, { read: true }, { new: true });
  });

  it('notify saves the alert and pushes it live to that user', async () => {
    const alerts: any = { create: jest.fn(async (a) => ({ _id: 'al9', ...a })) };
    const feed = new FeedService();
    const push = jest.spyOn(feed, 'push');
    await new LoyaltyService({} as any, alerts, {} as any, {} as any, feed).notifyFromTeammate({ userId: ME, type: 't', title: 'Hi', message: 'there' });
    expect(push).toHaveBeenCalledWith(ME, 'alert', { id: 'al9', type: 't', title: 'Hi', message: 'there' });
  });
});

describe('FeedService (SSE)', () => {
  it('starts with connected, then only delivers the events of its own user', async () => {
    const feed = new FeedService();
    const got = firstValueFrom(feed.stream('u1', 60_000).pipe(take(3), toArray()));
    feed.push('u2', 'points.earned', { points: 1 }); // someone else: must not arrive
    feed.push('u1', 'points.earned', { points: 5, total: 5, bookingId: 'b' });
    feed.push('u1', 'alert', { title: 'T', message: 'M' });
    const events = await got;
    expect(events.map((e: FeedEvent) => e.type)).toEqual(['connected', 'points.earned', 'alert']);
    expect(events[1].data).toEqual({ points: 5, total: 5, bookingId: 'b' });
  });

  it('sends a heartbeat on its own so the gateway never sees 60 s of silence', async () => {
    const feed = new FeedService();
    const events = await firstValueFrom(feed.stream('u1', 20).pipe(take(3), toArray()));
    expect(events.map((e: FeedEvent) => e.type)).toEqual(['connected', 'heartbeat', 'heartbeat']);
  });
});

describe('BookingClient / PaymentsClient stubs (until Member 2 / 3 are ready)', () => {
  beforeEach(() => { delete process.env.BOOKING_SERVICE_URL; delete process.env.PAYMENTS_SERVICE_URL; delete process.env.BOOKING_STUB; delete process.env.PAYMENTS_STUB; });

  it('booking stub: completed, in the contract shape, total = last 4 hex digits of the id', async () => {
    const b = await new BookingClient().get('6750f0c2a1b2c3d4e5f61388', ME);
    expect(b).toMatchObject({ customerId: ME, status: 'completed', total: 5000 });
    expect(Object.keys(b).sort()).toEqual(['branchId', 'customerId', 'endDate', 'extras', 'id', 'startDate', 'status', 'total', 'vehicleId']);
    expect((await new BookingClient().get('6750f0c2a1b2c3d4e5f60000', ME)).total).toBe(100);
  });

  it('payments stub: one captured payment in the contract shape', async () => {
    const [p] = await new PaymentsClient().forBooking(BK, 3600);
    expect(Object.keys(p).sort()).toEqual(['amount', 'id', 'status', 'type']);
    expect(p).toMatchObject({ status: 'captured', amount: 3600 });
  });
});
