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

/**
 * Teammate call to Member 2 (Booking): GET /internal/bookings/:id -> the booking.
 *
 * Until Member 2's endpoint exists, a stub answers in exactly the same shape (a completed trip owned by the caller),
 * so switching to the real service changes nothing else. The stub is used only when BOOKING_SERVICE_URL is NOT set
 * (or BOOKING_STUB=true); once BOOKING_SERVICE_URL is set (Render) the real service is called. Never rely on the stub in production.
 */
@Injectable()
export class BookingClient {
  private readonly log = new Logger('BookingClient');
  private readonly base = process.env.BOOKING_SERVICE_URL ?? 'http://localhost:3004';
  private readonly stub = process.env.BOOKING_STUB ? process.env.BOOKING_STUB === 'true' : !process.env.BOOKING_SERVICE_URL;

  constructor() {
    if (this.stub) this.log.warn('BOOKING_SERVICE_URL is not set: using the sample booking stub (every booking looks completed)');
  }

  async get(id: string, callerId: string): Promise<BookingSummary> {
    if (this.stub) return this.sample(id, callerId);
    try {
      return await internalRequest<BookingSummary>('GET', `${this.base}/internal/bookings/${id}`);
    } catch (e) {
      if (e instanceof HttpException && e.getStatus() === 404) {
        throw new NotFoundException({ code: 'BOOKING_NOT_FOUND', message: 'Booking not found' });
      }
      throw e; // 503 if booking-service is down: better to refuse than to accept a review for an unknown trip
    }
  }

  /** Same shape as the contract. The booking belongs to the caller so the review flow can be tried end to end. */
  private sample(id: string, callerId: string): BookingSummary {
    return {
      id,
      customerId: callerId,
      vehicleId: process.env.STUB_VEHICLE_ID ?? '6750f0c2a1b2c3d4e5f60001',
      branchId: process.env.STUB_BRANCH_ID ?? '6750f0c2a1b2c3d4e5f60002',
      startDate: '2026-01-10',
      endDate: '2026-01-13',
      status: 'completed',
      total: 3600,
      extras: [],
    };
  }
}

/** Optional teammate-style call to my own Loyalty service: POST /internal/notifications (fire-and-forget). */
@Injectable()
export class NotificationsClient {
  private readonly log = new Logger('NotificationsClient');
  private readonly base = process.env.LOYALTY_SERVICE_URL ?? 'http://localhost:3013';

  /** Never throws and is not awaited by callers: a missing notification must not break a review. */
  send(userId: string, type: string, title: string, message: string) {
    internalRequest('POST', `${this.base}/internal/notifications`, { body: { userId, type, title, message }, timeoutMs: 2000 }).catch((e) =>
      this.log.warn(`notification not sent: ${e?.message ?? e}`),
    );
  }
}
