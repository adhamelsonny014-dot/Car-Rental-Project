import { internalRequest } from '@app/common';
import { HttpException, Injectable, Logger } from '@nestjs/common';

/**
 * Teammate call (Member 2, Booking): PATCH /internal/bookings/:id/status { status: 'confirmed' }.
 * While Booking is not deployed, set BOOKING_STUB=true and this call does nothing. Switch it off before the final test.
 */
@Injectable()
export class BookingClient {
  private readonly log = new Logger('BookingClient');

  async confirm(bookingId: string): Promise<void> {
    if (process.env.BOOKING_STUB === 'true') {
      this.log.warn(`BOOKING_STUB is on: booking ${bookingId} was NOT confirmed`);
      return;
    }
    const base = process.env.BOOKING_SERVICE_URL ?? 'http://localhost:3004';
    try {
      await internalRequest('PATCH', `${base}/internal/bookings/${encodeURIComponent(bookingId)}/status`, {
        body: { status: 'confirmed' },
        timeoutMs: 30_000, // a free Render service can take a while to wake up
      });
    } catch (err) {
      // Booking only allows pending -> confirmed. 409 means it is already confirmed (or cancelled): nothing left to do.
      if (err instanceof HttpException && err.getStatus() === 409) {
        this.log.warn(`Booking ${bookingId} was not pending (409), left as it is`);
        return;
      }
      throw err;
    }
  }
}
