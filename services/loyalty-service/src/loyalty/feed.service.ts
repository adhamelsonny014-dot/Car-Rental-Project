import { Injectable } from '@nestjs/common';
import { Observable, Subject, filter, map, merge, interval, startWith } from 'rxjs';

/** What the browser's EventSource receives: `event: <type>` + `data: <json>`. */
export interface FeedEvent { type: 'connected' | 'points.earned' | 'tier.upgraded' | 'alert' | 'heartbeat'; data: unknown }
export interface Pushed { userId: string; type: FeedEvent['type']; data: unknown }

/** The gateway closes a request after 60 s of silence; a heartbeat at least every 15 s (work order) keeps the stream open. */
export const HEARTBEAT_MS = 10_000;

/**
 * The live feed. Every award / alert is pushed into one RxJS Subject; each open browser tab is an Observable that only
 * lets through the events of ITS user. Lives inside one process (fine for a single Render instance; with several
 * instances this would go through Redis pub/sub or MongoDB change streams).
 */
@Injectable()
export class FeedService {
  private readonly bus = new Subject<Pushed>();

  push(userId: string, type: FeedEvent['type'], data: unknown) {
    this.bus.next({ userId, type, data });
  }

  /** Stream for one logged-in customer: a `connected` event at once, the user's events, a heartbeat every HEARTBEAT_MS. */
  stream(userId: string, heartbeatMs = HEARTBEAT_MS): Observable<FeedEvent> {
    const mine = this.bus.pipe(filter((e) => e.userId === userId), map(({ type, data }): FeedEvent => ({ type, data })));
    const beat = interval(heartbeatMs).pipe(map((): FeedEvent => ({ type: 'heartbeat', data: { at: new Date().toISOString() } })));
    return merge(mine, beat).pipe(startWith<FeedEvent>({ type: 'connected', data: { userId } }));
  }
}
