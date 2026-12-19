'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import { api, apiPage } from '@/lib/api';
import { formatEgp, type Booking, type BookingStatus } from '../../bookings/booking-types';

const STATUS_BADGE: Record<BookingStatus, string> = {
  pending: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  confirmed: 'bg-blue-500/15 text-blue-700 dark:text-blue-300',
  ready: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300',
  active: 'bg-green-500/15 text-green-700 dark:text-green-300',
  completed: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  cancelled: 'bg-red-500/15 text-red-700 dark:text-red-300',
};

// CSR: private bookings list for customers and staff/admin management.
export default function BookingsDashboardPage() {
  const { user } = useAuth();
  const isStaff = user?.role === 'staff' || user?.role === 'admin';

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadBookings = useCallback(async () => {
    try {
      const res = await apiPage<Booking>('/api/bookings?limit=50');
      setBookings(res.data);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load bookings');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  async function runAction(id: string, path: string, body?: unknown) {
    setBusyId(id);
    setError('');
    try {
      await api(path, { method: 'PATCH', ...(body ? { body } : {}) });
      await loadBookings();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Action failed');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{isStaff ? 'All bookings' : 'My bookings'}</h1>
        <Link
          href="/search"
          className="rounded-lg bg-foreground px-4 py-2 text-sm font-semibold text-background transition-opacity hover:opacity-90"
        >
          New booking
        </Link>
      </div>

      {error && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
          {error}
        </p>
      )}

      {loading ? (
        <p className="text-sm text-neutral-600 dark:text-neutral-400">Loading bookings…</p>
      ) : bookings.length === 0 ? (
        <div className="rounded-xl border border-dashed border-black/15 p-8 text-center dark:border-white/20">
          <p className="text-sm text-neutral-600 dark:text-neutral-400">No bookings yet. Search for a car to create your first reservation.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {bookings.map((b) => {
            const canCancel = b.status === 'pending' || b.status === 'confirmed' || b.status === 'ready';
            const busy = busyId === b.id;

            return (
              <div key={b.id} className="flex flex-col gap-3 rounded-xl border border-black/10 p-5 dark:border-white/15">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <Link href={`/dashboard/bookings/${b.id}`} className="font-mono text-sm font-semibold hover:underline">
                      #{b.id.slice(-6)}
                    </Link>
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${STATUS_BADGE[b.status]}`}>
                      {b.status}
                    </span>
                  </div>
                  <span className="font-semibold tabular-nums">{formatEgp(b.total)}</span>
                </div>

                <div className="text-sm text-neutral-600 dark:text-neutral-400">
                  {new Date(b.startDate).toLocaleDateString('en-GB')} → {new Date(b.endDate).toLocaleDateString('en-GB')} ({b.quote.days} days)
                  {b.extras.length > 0 && ` · ${b.extras.length} extra(s)`}
                </div>

                <div className="flex flex-wrap gap-2 pt-1 text-sm">
                  <Link
                    href={`/dashboard/bookings/${b.id}`}
                    className="rounded-lg border border-black/15 px-3 py-1.5 font-medium transition-colors hover:border-black/30 dark:border-white/20 dark:hover:border-white/40"
                  >
                    Live tracker
                  </Link>

                  {canCancel && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => runAction(b.id, `/api/bookings/${b.id}/cancel`)}
                      className="rounded-lg border border-red-500/35 px-3 py-1.5 font-medium text-red-600 transition-colors hover:bg-red-500/10 disabled:opacity-50 dark:text-red-400"
                    >
                      Cancel
                    </button>
                  )}

                  {isStaff && b.status === 'confirmed' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => runAction(b.id, `/api/bookings/${b.id}/status`, { status: 'ready' })}
                      className="rounded-lg bg-foreground px-3 py-1.5 font-semibold text-background transition-opacity hover:opacity-90 disabled:opacity-50"
                    >
                      Mark ready
                    </button>
                  )}

                  {isStaff && b.status === 'ready' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => runAction(b.id, `/api/bookings/${b.id}/status`, { status: 'active' })}
                      className="rounded-lg bg-foreground px-3 py-1.5 font-semibold text-background transition-opacity hover:opacity-90 disabled:opacity-50"
                    >
                      Start trip (active)
                    </button>
                  )}

                  {isStaff && b.status === 'active' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => runAction(b.id, `/api/bookings/${b.id}/status`, { status: 'completed' })}
                      className="rounded-lg bg-foreground px-3 py-1.5 font-semibold text-background transition-opacity hover:opacity-90 disabled:opacity-50"
                    >
                      Complete trip
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
