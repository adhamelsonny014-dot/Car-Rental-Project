'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import { GATEWAY, api } from '@/lib/api';
import { getFreshAccessToken } from '@/lib/auth';
import { formatEgp, type Booking, type BookingStatus } from '../../../bookings/booking-types';

const STEPS: { status: BookingStatus; label: string }[] = [
  { status: 'pending', label: 'Pending' },
  { status: 'confirmed', label: 'Confirmed' },
  { status: 'ready', label: 'Car Ready at Bay' },
  { status: 'active', label: 'Active' },
  { status: 'completed', label: 'Completed' },
];

// CSR: booking detail page with a live SSE status tracker.
export default function BookingDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const { user } = useAuth();
  const isStaff = user?.role === 'staff' || user?.role === 'admin';

  const [booking, setBooking] = useState<Booking | null>(null);
  const [liveMessage, setLiveMessage] = useState('');
  const [streamState, setStreamState] = useState<'connecting' | 'live' | 'closed'>('connecting');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const loadBooking = useCallback(async () => {
    try {
      const data = await api<Booking>(`/api/bookings/${id}`);
      setBooking(data);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load booking');
    }
  }, [id]);

  useEffect(() => {
    loadBooking();
  }, [loadBooking]);

  // Open an EventSource connection to receive live status transitions via SSE.
  useEffect(() => {
    let source: EventSource | null = null;
    let active = true;

    (async () => {
      const token = await getFreshAccessToken();
      if (!active || !token) {
        setStreamState('closed');
        return;
      }

      source = new EventSource(`${GATEWAY}/api/bookings/${id}/events?token=${encodeURIComponent(token)}`);
      source.onopen = () => {
        if (active) setStreamState('live');
      };

      source.onmessage = (event) => {
        if (!active) return;
        try {
          const payload = JSON.parse(event.data) as { status: BookingStatus; at: string; message: string };
          setLiveMessage(payload.message);
          setBooking((prev) => {
            if (!prev) return prev;
            const alreadyRecorded = prev.statusHistory.some(
              (h) => h.status === payload.status && h.at === payload.at,
            );
            return {
              ...prev,
              status: payload.status,
              statusHistory: alreadyRecorded
                ? prev.statusHistory
                : [...prev.statusHistory, { status: payload.status, at: payload.at, message: payload.message }],
            };
          });

          if (payload.status === 'completed' || payload.status === 'cancelled') {
            source?.close();
            setStreamState('closed');
          }
        } catch {
          // Ignore malformed event payloads.
        }
      };

      source.onerror = () => {
        if (active) setStreamState('closed');
      };
    })();

    return () => {
      active = false;
      source?.close();
    };
  }, [id]);

  async function runAction(path: string, body?: unknown) {
    setBusy(true);
    setError('');
    try {
      const updated = await api<Booking>(path, { method: 'PATCH', ...(body ? { body } : {}) });
      setBooking(updated);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Action failed');
    } finally {
      setBusy(false);
    }
  }

  if (!booking) {
    return (
      <div className="flex flex-col gap-3">
        <Link href="/dashboard/bookings" className="text-sm underline">
          ← Back to bookings
        </Link>
        {error ? (
          <p role="alert" className="rounded bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-400">
            {error}
          </p>
        ) : (
          <p className="opacity-70">Loading booking…</p>
        )}
      </div>
    );
  }

  const currentStepIndex = STEPS.findIndex((s) => s.status === booking.status);
  const canCancel = booking.status === 'pending' || booking.status === 'confirmed' || booking.status === 'ready';

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/dashboard/bookings" className="text-sm underline">
            ← Back to bookings
          </Link>
          <h1 className="mt-1 text-2xl font-semibold">Booking #{booking.id.slice(-6)}</h1>
        </div>
        <span className="rounded border border-black/15 px-2.5 py-1 text-xs dark:border-white/20">
          SSE: {streamState === 'live' ? 'Connected (live)' : streamState === 'connecting' ? 'Connecting…' : 'Closed'}
        </span>
      </div>

      {error && (
        <p role="alert" className="rounded bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}

      {booking.status === 'cancelled' ? (
        <div className="rounded border border-red-500/40 bg-red-500/10 p-4">
          <p className="font-semibold text-red-600 dark:text-red-400">This booking was cancelled.</p>
          {liveMessage && <p className="mt-1 text-sm opacity-80">{liveMessage}</p>}
        </div>
      ) : (
        <div className="rounded border border-black/10 p-4 dark:border-white/15">
          <h2 className="mb-3 font-semibold">Live status tracker</h2>
          <ol className="grid gap-2 sm:grid-cols-5">
            {STEPS.map((step, index) => {
              const reached = currentStepIndex >= index;
              const current = currentStepIndex === index;
              return (
                <li
                  key={step.status}
                  className={`rounded border p-3 text-sm ${
                    current
                      ? 'border-foreground bg-foreground text-background font-semibold'
                      : reached
                        ? 'border-green-600/40 bg-green-500/10'
                        : 'border-black/10 opacity-50 dark:border-white/15'
                  }`}
                >
                  {step.label}
                </li>
              );
            })}
          </ol>
          {liveMessage && <p className="mt-3 text-sm opacity-80">Latest update: {liveMessage}</p>}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded border border-black/10 p-4 dark:border-white/15">
          <h2 className="mb-2 font-semibold">Trip &amp; price summary</h2>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="opacity-70">Dates</dt>
            <dd>
              {new Date(booking.startDate).toLocaleDateString('en-GB')} → {new Date(booking.endDate).toLocaleDateString('en-GB')} ({booking.quote.days} days)
            </dd>
            <dt className="opacity-70">Subtotal</dt>
            <dd>{formatEgp(booking.quote.subtotal)}</dd>
            <dt className="opacity-70">Discount</dt>
            <dd>{formatEgp(booking.quote.discount)}</dd>
            <dt className="opacity-70">Extras</dt>
            <dd>{booking.extras.length ? booking.extras.map((e) => `${e.name} (${formatEgp(e.total)})`).join(', ') : 'None'}</dd>
            <dt className="font-semibold">Total</dt>
            <dd className="font-semibold">{formatEgp(booking.total)}</dd>
          </dl>
        </div>

        <div className="rounded border border-black/10 p-4 dark:border-white/15">
          <h2 className="mb-2 font-semibold">Status history</h2>
          <ul className="flex flex-col gap-1.5 text-sm">
            {booking.statusHistory.map((item, idx) => (
              <li key={`${item.status}-${idx}`} className="flex justify-between gap-2">
                <span className="font-medium capitalize">{item.status}</span>
                <span className="opacity-70">{new Date(item.at).toLocaleTimeString('en-GB')}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 text-sm">
        {canCancel && (
          <button
            type="button"
            disabled={busy}
            onClick={() => runAction(`/api/bookings/${booking.id}/cancel`)}
            className="rounded border border-red-500/40 px-4 py-2 text-red-600 disabled:opacity-50 dark:text-red-400"
          >
            Cancel booking
          </button>
        )}

        {isStaff && booking.status === 'confirmed' && (
          <button
            type="button"
            disabled={busy}
            onClick={() => runAction(`/api/bookings/${booking.id}/status`, { status: 'ready' })}
            className="rounded bg-foreground px-4 py-2 text-background disabled:opacity-50"
          >
            Mark ready
          </button>
        )}

        {isStaff && booking.status === 'ready' && (
          <button
            type="button"
            disabled={busy}
            onClick={() => runAction(`/api/bookings/${booking.id}/status`, { status: 'active' })}
            className="rounded bg-foreground px-4 py-2 text-background disabled:opacity-50"
          >
            Start trip (active)
          </button>
        )}

        {isStaff && booking.status === 'active' && (
          <button
            type="button"
            disabled={busy}
            onClick={() => runAction(`/api/bookings/${booking.id}/status`, { status: 'completed' })}
            className="rounded bg-foreground px-4 py-2 text-background disabled:opacity-50"
          >
            Complete trip
          </button>
        )}
      </div>
    </div>
  );
}
