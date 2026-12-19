import { plannedEvent } from './planned-event';

const base = { id: 'p1', type: 'rental' as const, status: 'pending' as const, amount: 900 };

describe('plannedEvent', () => {
  it('captures a pending rental', () =>
    expect(plannedEvent(base)).toEqual({ id: 'p1:capture', type: 'deposit.captured', paymentId: 'p1', amount: 900 }));
  it('captures a pending charge', () => expect(plannedEvent({ ...base, type: 'charge' })?.type).toBe('charge.captured'));
  it('declines a charge whose reason says fail', () =>
    expect(plannedEvent({ ...base, type: 'charge', reason: 'Simulate FAIL' })?.type).toBe('payment.failed'));
  it('never declines a rental', () => expect(plannedEvent({ ...base, reason: 'fail' })?.type).toBe('deposit.captured'));
  it('repeats the capture while the invoice step is unfinished', () =>
    expect(plannedEvent({ ...base, status: 'captured' })?.id).toBe('p1:capture'));
  it('settles a requested refund once fulfilled', () =>
    expect(plannedEvent({ ...base, status: 'captured', fulfilledAt: new Date(), refundRequestedAt: new Date() })?.type).toBe('refund.settled'));
  it('has nothing to say about finished payments', () => {
    expect(plannedEvent({ ...base, status: 'captured', fulfilledAt: new Date() })).toBeNull();
    expect(plannedEvent({ ...base, status: 'failed' })).toBeNull();
    expect(plannedEvent({ ...base, status: 'refunded' })).toBeNull();
  });
});
