import { internalRequest } from '@app/common';
import { HttpException, Injectable, Logger, NotFoundException } from '@nestjs/common';

/** Member 2 contract: GET /internal/bookings/:id */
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

/** Member 3 contract: GET /internal/payments?bookingId= */
export interface PaymentSummary {
  id: string;
  type: string;
  amount: number;
  status: 'pending' | 'captured' | 'failed' | 'refunded';
}

const useStub = (stubFlag: string | undefined, url: string | undefined) => (stubFlag ? stubFlag === 'true' : !url);

/**
 * Teammate call to Member 2 (Booking): GET /internal/bookings/:id -> the booking (status and total decide the points).
 *
 * Until Member 2's endpoint exists a stub answers in exactly the same shape, so switching to the real service changes
 * nothing else. The stub is used only when BOOKING_SERVICE_URL is NOT set (or BOOKING_STUB=true). Sample rule, so every
 * case can be tried without Booking: the trip total is the LAST 4 HEX DIGITS of the booking id as a number
 * (…1388 = 5000 EGP = 500 points; …0064 = 100 EGP = 10 points), at least 100 EGP.
 */
@Injectable()
export class BookingClient {
  private readonly log = new Logger('BookingClient');
  private readonly base = process.env.BOOKING_SERVICE_URL ?? 'http://localhost:3004';
  private readonly stub = useStub(process.env.BOOKING_STUB, process.env.BOOKING_SERVICE_URL);

  constructor() {
    if (this.stub) this.log.warn('BOOKING_SERVICE_URL is not set: using the sample booking stub');
  }

  async get(id: string, customerId: string): Promise<BookingSummary> {
    if (this.stub) return this.sample(id, customerId);
    try {
      return await internalRequest<BookingSummary>('GET', `${this.base}/internal/bookings/${id}`);
    } catch (e) {
      if (e instanceof HttpException && e.getStatus() === 404) {
        throw new NotFoundException({ code: 'BOOKING_NOT_FOUND', message: 'Booking not found' });
      }
      throw e;
    }
  }

  private sample(id: string, customerId: string): BookingSummary {
    const total = Math.max(100, parseInt(id.slice(-4), 16) || 0);
    return {
      id, customerId, vehicleId: '6750f0c2a1b2c3d4e5f60001', branchId: '6750f0c2a1b2c3d4e5f60002',
      startDate: '2026-01-10', endDate: '2026-01-13', status: 'completed', total, extras: [],
    };
  }
}

/**
 * Teammate call to Member 3 (Payments): GET /internal/payments?bookingId= -> [ { id, type, amount, status } ].
 * Points are only awarded when one of them is `captured`. Stub (same rule for when it is used): one captured payment of the booking total.
 */
@Injectable()
export class PaymentsClient {
  private readonly log = new Logger('PaymentsClient');
  private readonly base = process.env.PAYMENTS_SERVICE_URL ?? 'http://localhost:3006';
  private readonly stub = useStub(process.env.PAYMENTS_STUB, process.env.PAYMENTS_SERVICE_URL);

  constructor() {
    if (this.stub) this.log.warn('PAYMENTS_SERVICE_URL is not set: using the sample payments stub (always captured)');
  }

  async forBooking(bookingId: string, total: number): Promise<PaymentSummary[]> {
    if (this.stub) return [{ id: `stub-${bookingId}`, type: 'deposit', amount: total, status: 'captured' }];
    return internalRequest<PaymentSummary[]>('GET', `${this.base}/internal/payments?bookingId=${encodeURIComponent(bookingId)}`);
  }
}
