import { Injectable } from '@nestjs/common';
import { Subject, Subscription, filter, of, take, timeout } from 'rxjs';

/**
 * HTTP long polling for the sold-out car waitlist.
 * Every time a car becomes available, VehiclesService calls notifyAvailable(car); each waiting request
 * whose filter matches is answered at once. With no match it answers null after holdMs (25 s, under the gateway's 60 s).
 *
 * shortcut: the Subject lives in this process only, so it needs exactly one fleet-service instance (true on Render free);
 * with several instances, publish the event through Redis or MongoDB change streams instead.
 */
@Injectable()
export class WaitlistService<T = unknown> {
  holdMs = 25_000;
  private readonly available$ = new Subject<T>();

  notifyAvailable(item: T) {
    this.available$.next(item);
  }

  /** Subscribes FIRST, then checks the database, so a car freed in between is never missed. */
  async wait(matches: (item: T) => boolean, findNow: () => Promise<T | null>): Promise<T | null> {
    let sub!: Subscription;
    const next = new Promise<T | null>((resolve) => {
      sub = this.available$
        .pipe(filter(matches), take(1), timeout({ first: this.holdMs, with: () => of(null) }))
        .subscribe(resolve);
    });
    try {
      const now = await findNow();
      if (now) {
        sub.unsubscribe();
        return now;
      }
    } catch (e) {
      sub.unsubscribe();
      throw e;
    }
    return next;
  }

  /** For tests and /health-style checks: how many requests are waiting now. */
  get waiting() {
    return this.available$.observers.length;
  }
}
