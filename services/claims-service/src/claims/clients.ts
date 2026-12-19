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
 * contract's shape, so claims can be built and demoed alone. Remove the variable and the real calls are used.
 * The stub booking belongs to the caller when a customer asks, and to a sample customer when staff file a fine.
 */
const stubbing = () => process.env.STUB_TEAMMATES === 'true';
const fakeId = () => randomBytes(12).toString('hex');
const SAMPLE_CUSTOMER = '6750f0c2a1b2c3d4e5f60003';

/** Teammate call to Member 2 (Booking): owner, vehicle, status and cover (extras) of the booking. */
@Injectable()
export class BookingClient {
  private readonly base = process.env.BOOKING_SERVICE_URL ?? 'http://localhost:3004';

  async get(id: string, caller: CurrentUserData): Promise<BookingSummary> {
    if (stubbing()) {
      const start = new Date(Date.now() - 86_400_000);
      return {
        id, customerId: caller.role === 'customer' ? caller.userId : SAMPLE_CUSTOMER,
        vehicleId: '6750f0c2a1b2c3d4e5f60001', branchId: '6750f0c2a1b2c3d4e5f60002',
        startDate: start.toISOString(), endDate: new Date(start.getTime() + 3 * 86_400_000).toISOString(),
        status: 'active', total: 4200, extras: [{ code: 'CDW', name: 'Collision Damage Waiver', total: 450 }],
      };
    }
    return internalRequest<BookingSummary>('GET', `${this.base}/internal/bookings/${id}`);
  }
}

/** Teammate call to Member 3 (Payments): approved fines and damage deductibles. */
@Injectable()
export class PaymentsClient {
  private readonly base = process.env.PAYMENTS_SERVICE_URL ?? 'http://localhost:3006';

  async charge(body: { bookingId: string; customerId: string; amount: number; reason: string }): Promise<ChargeResult> {
    if (stubbing()) return { id: fakeId(), status: 'pending' };
    return internalRequest<ChargeResult>('POST', `${this.base}/internal/payments/charges`, { body });
  }
}
