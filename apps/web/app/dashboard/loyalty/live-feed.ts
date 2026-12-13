'use client';

/**
 * Member 6 real-time feature: Server-Sent Events.
 * Opens GET /api/loyalty/feed?token=... (browsers cannot set headers on EventSource, so the token goes in the URL)
 * and calls back for every event. If the stream drops (server restart, proxy, laptop sleep) it reconnects after 3 s
 * with a FRESH token: the browser's own automatic retry would reuse the old, possibly expired, URL.
 */
import { useEffect, useRef } from 'react';
import { GATEWAY } from '@/lib/api';
import { getFreshAccessToken } from '@/lib/auth';

export interface FeedHandlers {
  onConnection: (live: boolean) => void;
  onPoints: (e: { points: number; total: number; bookingId: string }) => void;
  onTier: (e: { from: string; to: string }) => void;
  onAlert: (e: { id?: string; type?: string; title: string; message: string }) => void;
}

export function useLoyaltyFeed(enabled: boolean, handlers: FeedHandlers) {
  const latest = useRef(handlers);
  useEffect(() => {
    latest.current = handlers; // always call the newest handlers without reconnecting
  });

  useEffect(() => {
    if (!enabled) return;
    let source: EventSource | null = null;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;

    const parse = <T,>(e: Event) => JSON.parse((e as MessageEvent).data) as T;

    async function open() {
      const token = await getFreshAccessToken();
      if (stopped || !token) return;
      source = new EventSource(`${GATEWAY}/api/loyalty/feed?token=${encodeURIComponent(token)}`);
      source.addEventListener('connected', () => latest.current.onConnection(true));
      source.addEventListener('points.earned', (e) => latest.current.onPoints(parse(e)));
      source.addEventListener('tier.upgraded', (e) => latest.current.onTier(parse(e)));
      source.addEventListener('alert', (e) => latest.current.onAlert(parse(e)));
      source.onerror = () => {
        latest.current.onConnection(false);
        source?.close();
        if (!stopped) retry = setTimeout(open, 3000);
      };
    }
    open();

    return () => {
      stopped = true;
      clearTimeout(retry);
      source?.close();
    };
  }, [enabled]);
}
