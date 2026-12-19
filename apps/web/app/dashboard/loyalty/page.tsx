'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import { api, apiPage } from '@/lib/api';
import { dateLabel, type AlertItem, type LoyaltyMe } from '@/app/reviews/review-types';
import { useLoyaltyFeed } from './live-feed';
import { MyReviews } from './my-reviews';

// CSR: private, per-customer and changing live, so it is rendered in the browser after login (the dashboard layout guards it).
interface Banner { id: number; kind: 'points' | 'tier' | 'alert'; text: string }
const TIER_START = { bronze: 0, silver: 500, gold: 1500 } as const;

export default function LoyaltyDashboard() {
  const { user } = useAuth(); // the dashboard layout only renders this once user is loaded
  const isCustomer = user?.role === 'customer';
  const [me, setMe] = useState<LoyaltyMe | null>(null);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [live, setLive] = useState(false);
  const [error, setError] = useState('');

  const fetchMe = () => api<LoyaltyMe>('/api/loyalty/me');
  const fetchAlerts = () => apiPage<AlertItem>('/api/loyalty/me/alerts?limit=20').then((r) => r.data);
  const showError = (e: unknown) => setError(e instanceof Error ? e.message : 'Could not load your loyalty data');
  /** Refresh after a live event (called from event handlers, not from an effect). */
  const loadMe = () => fetchMe().then((m) => { setMe(m); setError(''); }, showError);
  const loadAlerts = () => fetchAlerts().then(setAlerts, () => {}); // the points still show

  useEffect(() => {
    if (!isCustomer) return;
    fetchMe().then((m) => setMe(m), (e) => setError(e instanceof Error ? e.message : 'Could not load your points'));
    fetchAlerts().then(setAlerts, () => {});
  }, [isCustomer]);

  const banner = (kind: Banner['kind'], text: string) => setBanners((b) => [{ id: Date.now() + Math.random(), kind, text }, ...b].slice(0, 5));

  useLoyaltyFeed(isCustomer, {
    onConnection: setLive,
    onPoints: (e) => {
      banner('points', `+${e.points} points! You now have ${e.total}.`);
      loadMe();
    },
    onTier: (e) => {
      banner('tier', `Tier upgrade: you moved from ${e.from} to ${e.to}!`);
      loadMe();
    },
    onAlert: (e) => {
      banner('alert', `${e.title}: ${e.message}`);
      // The stream carries the saved alert's id: show it at once; a refresh from the server confirms it.
      if (e.id) setAlerts((a) => (a.some((x) => x.id === e.id) ? a : [{ id: e.id!, type: e.type ?? 'alert', title: e.title, message: e.message, read: false, createdAt: new Date().toISOString() }, ...a]));
      else loadAlerts();
      setMe((m) => (m ? { ...m, unreadAlerts: m.unreadAlerts + 1 } : m));
    },
  });

  async function markRead(id: string) {
    try {
      await api(`/api/loyalty/me/alerts/${id}/read`, { method: 'PATCH' });
      setAlerts((a) => a.map((x) => (x.id === id ? { ...x, read: true } : x)));
      setMe((m) => (m ? { ...m, unreadAlerts: Math.max(0, m.unreadAlerts - 1) } : m));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not mark the alert as read');
    }
  }

  if (!user) return null;
  if (!isCustomer) {
    return (
      <section className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold">Loyalty</h1>
        <p>Points and rewards belong to customer accounts. You are signed in as {user.role}.</p>
        <Link href="/loyalty/how-it-works" className="underline">How the program works</Link>
      </section>
    );
  }

  const barStyle = me?.nextTier
    ? (() => {
        const start = TIER_START[me.tier];
        const end = TIER_START[me.nextTier.tier];
        return { width: `${Math.min(100, Math.max(0, ((me.points - start) / (end - start)) * 100))}%` };
      })()
    : { width: '100%' };

  const bannerStyle: Record<Banner['kind'], string> = {
    points: 'border-green-600/40 bg-green-500/10',
    tier: 'border-amber-600/50 bg-amber-500/15',
    alert: 'border-blue-600/40 bg-blue-500/10',
  };

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-semibold">Loyalty</h1>
        <span className="text-sm opacity-70" aria-live="polite">
          <span aria-hidden="true" className={live ? 'text-green-600' : 'text-amber-600'}>●</span> {live ? 'Live: updates appear instantly' : 'Connecting to the live feed…'}
        </span>
      </div>

      {banners.length > 0 && (
        <div className="flex flex-col gap-2" role="status" aria-live="polite">
          {banners.map((b) => (
            <div key={b.id} className={`flex items-start justify-between gap-3 rounded border p-3 ${bannerStyle[b.kind]}`}>
              <p className={b.kind === 'alert' ? '' : 'font-semibold'}>{b.text}</p>
              <button onClick={() => setBanners((x) => x.filter((y) => y.id !== b.id))} aria-label="Dismiss" className="text-sm underline">
                Dismiss
              </button>
            </div>
          ))}
        </div>
      )}

      {error && <p role="alert" className="text-red-700 dark:text-red-400">{error}</p>}

      {me ? (
        <div className="flex max-w-xl flex-col gap-3 rounded border border-black/10 p-4 dark:border-white/15">
          <p className="text-4xl font-semibold">
            {me.points.toLocaleString()} <span className="text-base font-normal opacity-70">points</span>
          </p>
          <p>
            Tier: <strong className="capitalize">{me.tier}</strong>
          </p>
          <div className="h-2 w-full overflow-hidden rounded bg-black/10 dark:bg-white/15" role="progressbar" aria-valuenow={me.points} aria-label="Progress to the next tier">
            <div className="h-full bg-foreground" style={barStyle} />
          </div>
          <p className="text-sm opacity-80">
            {me.nextTier ? `${me.nextTier.pointsNeeded.toLocaleString()} more points to reach ${me.nextTier.tier}.` : 'You have reached the highest tier.'}{' '}
            <Link href="/loyalty/how-it-works" className="underline">How it works</Link>
          </p>
        </div>
      ) : (
        !error && <p className="opacity-70">Loading your points…</p>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="flex flex-col gap-2">
          <h2 className="text-xl font-semibold">
            Alerts {me && me.unreadAlerts > 0 && <span className="ml-1 rounded bg-foreground px-2 py-0.5 text-sm text-background">{me.unreadAlerts} new</span>}
          </h2>
          {alerts.length === 0 && <p className="text-sm opacity-70">No alerts yet.</p>}
          <ul className="flex flex-col gap-2">
            {alerts.map((a) => (
              <li key={a.id} className={`rounded border border-black/10 p-3 dark:border-white/15 ${a.read ? 'opacity-60' : ''}`}>
                <p className="font-medium">{a.title}</p>
                <p className="text-sm">{a.message}</p>
                <div className="mt-1 flex items-center gap-3 text-xs opacity-80">
                  <span>{dateLabel(a.createdAt)}</span>
                  {!a.read && (
                    <button onClick={() => markRead(a.id)} className="underline">
                      Mark as read
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex flex-col gap-2">
          <h2 className="text-xl font-semibold">Points history</h2>
          {me && me.history.length === 0 && <p className="text-sm opacity-70">Finish a trip to earn your first points.</p>}
          <ul className="flex flex-col gap-2">
            {me?.history.map((h) => (
              <li key={h.bookingId} className="flex justify-between rounded border border-black/10 p-3 text-sm dark:border-white/15">
                <span>Trip {h.bookingId.slice(-6)} · {dateLabel(h.at)}</span>
                <strong>+{h.points}</strong>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <MyReviews />
    </section>
  );
}
