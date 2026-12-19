import { CurrentUserData, internalRequest } from '@app/common';
import { Injectable } from '@nestjs/common';
import { randomBytes } from 'crypto';

/** Member 2 contract: GET /internal/bookings/:id. */
export interface BookingSummary {
  id: string;
  customerId: string;
  vehicleId: string;
  branchId: string;
  startDate: string;
  endDate: string;
  status: 'pending' | 'confirmed' | 'ready' | 'active' | 'completed' | 'cancelled';
  total: number;
  extras: { code: string; name: string; total: number }[];
}

/** Member 3 contract: POST /internal/payments/charges -> { id, status: 'pending' }. */
export interface ChargeResult { id: string; status: string }

/**
 * STUB_TEAMMATES=true: until Members 2 and 3 have deployed, these clients answer with sample data in exactly the
 * contract's shape (a 3-day "ready" booking owned by the caller), so this service can be built and demoed alone.
 * Remove the variable and the real calls are used; nothing else changes.
 */
export const stubbing = () => process.env.STUB_TEAMMATES === 'true';
const fakeId = () => randomBytes(12).toString('hex');

export function sampleBooking(id: string, customerId: string): BookingSummary {
  const start = new Date();
  start.setUTCHours(10, 0, 0, 0);
  const end = new Date(start.getTime() + 3 * 86_400_000);
  return {
    id, customerId, vehicleId: '6750f0c2a1b2c3d4e5f60001', branchId: '6750f0c2a1b2c3d4e5f60002',
    startDate: start.toISOString(), endDate: end.toISOString(), status: 'ready', total: 4200, extras: [],
  };
}

/** Teammate call to Member 2 (Booking). */
@Injectable()
export class BookingClient {
  private readonly base = process.env.BOOKING_SERVICE_URL ?? 'http://localhost:3004';
  /** Stub memory: extras added while stubbing, so a second attach sees the first. */
  private readonly stubExtras = new Map<string, BookingSummary['extras']>();

  async get(id: string, caller: CurrentUserData): Promise<BookingSummary> {
    if (stubbing()) return { ...sampleBooking(id, caller.userId), extras: this.stubExtras.get(id) ?? [] };
    return internalRequest<BookingSummary>('GET', `${this.base}/internal/bookings/${id}`);
  }

  async addExtra(id: string, extra: { code: string; name: string; total: number }) {
    if (stubbing()) {
      this.stubExtras.set(id, [...(this.stubExtras.get(id) ?? []), extra]);
      return null;
    }
    return internalRequest('POST', `${this.base}/internal/bookings/${id}/extras`, { body: extra });
  }
}

/** Teammate call to Member 3 (Payments). */
@Injectable()
export class PaymentsClient {
  private readonly base = process.env.PAYMENTS_SERVICE_URL ?? 'http://localhost:3006';

  async charge(body: { bookingId: string; customerId: string; amount: number; reason: string }): Promise<ChargeResult> {
    if (stubbing()) return { id: fakeId(), status: 'pending' };
    return internalRequest<ChargeResult>('POST', `${this.base}/internal/payments/charges`, { body });
  }
}
