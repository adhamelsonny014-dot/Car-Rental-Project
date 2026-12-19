export interface ProviderEvent {
  id: string;
  type: 'deposit.captured' | 'charge.captured' | 'payment.failed' | 'refund.settled';
  paymentId: string;
  amount: number;
}

interface PaymentState {
  id: string;
  type: 'rental' | 'charge';
  status: 'pending' | 'captured' | 'failed' | 'refunded';
  amount: number;
  reason?: string;
  fulfilledAt?: Date;
  refundRequestedAt?: Date;
}

/**
 * What the simulated provider should report next for a payment, or null if nothing is owed.
 * Event ids depend only on the payment, so re-sending an event after a restart is always safe.
 * A charge whose reason contains "fail" is declined: that is how to test payment.failed.
 */
export function plannedEvent(p: PaymentState): ProviderEvent | null {
  const base = { paymentId: p.id, amount: p.amount };
  const captured: ProviderEvent = { ...base, id: `${p.id}:capture`, type: p.type === 'rental' ? 'deposit.captured' : 'charge.captured' };

  if (p.status === 'pending') {
    const declined = p.type === 'charge' && /fail/i.test(p.reason ?? '');
    return declined ? { ...base, id: `${p.id}:failed`, type: 'payment.failed' } : captured;
  }
  if (p.status === 'captured' && !p.fulfilledAt) return captured; // the invoice / booking step did not finish
  if (p.status === 'captured' && p.refundRequestedAt) return { ...base, id: `${p.id}:refund`, type: 'refund.settled' };
  return null;
}
