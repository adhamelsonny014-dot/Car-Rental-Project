import { Injectable, MessageEvent } from '@nestjs/common';
import { Observable, Subject, filter } from 'rxjs';
import { BookingStatus, isTerminalStatus } from './booking-status';

export interface BookingStatusPayload {
  status: BookingStatus;
  at: string;
  message: string;
}

interface InternalBookingEvent extends BookingStatusPayload {
  bookingId: string;
}

// Manages live Server-Sent Events streams for booking status tracking.
@Injectable()
export class BookingEventsService {
  private readonly events$ = new Subject<InternalBookingEvent>();

  // Broadcast a status change to any open SSE listeners for this booking.
  emit(bookingId: string, payload: BookingStatusPayload) {
    this.events$.next({ bookingId, ...payload });
  }

  // Create an SSE observable: send current state, stream updates, send 15s heartbeats, and end on terminal states.
  stream(bookingId: string, current: BookingStatusPayload): Observable<MessageEvent> {
    return new Observable<MessageEvent>((subscriber) => {
      subscriber.next({ data: current });

      if (isTerminalStatus(current.status)) {
        subscriber.complete();
        return;
      }

      const sub = this.events$.pipe(filter((e) => e.bookingId === bookingId)).subscribe((e) => {
        subscriber.next({ data: { status: e.status, at: e.at, message: e.message } });
        if (isTerminalStatus(e.status)) {
          subscriber.complete();
        }
      });

      // Keep the connection open through the gateway (60s idle timeout) using 15s heartbeats.
      const heartbeat = setInterval(() => {
        subscriber.next({ type: 'heartbeat', data: 'ping' });
      }, 15_000);

      return () => {
        sub.unsubscribe();
        clearInterval(heartbeat);
      };
    });
  }
}
