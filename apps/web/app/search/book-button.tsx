'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import { api } from '@/lib/api';
import type { Booking } from '../bookings/booking-types';

// Client button for creating a booking from a search result card.
export function BookButton({
  vehicleId,
  startDate,
  endDate,
  couponCode,
}: {
  vehicleId: string;
  startDate: string;
  endDate: string;
  couponCode?: string;
}) {
  const { user } = useAuth();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!user) {
    return (
      <Link
        href="/login"
        className="mt-1 block w-full rounded-lg border border-black/20 px-3 py-2 text-center text-sm font-medium transition-colors hover:border-black/40 dark:border-white/25 dark:hover:border-white/45"
      >
        Log in to book
      </Link>
    );
  }

  async function handleBook() {
    setBusy(true);
    setError('');
    try {
      const booking = await api<Booking>('/api/bookings', {
        method: 'POST',
        body: {
          vehicleId,
          startDate,
          endDate,
          ...(couponCode && { couponCode }),
        },
      });
      router.push(`/dashboard/bookings/${booking.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to create booking');
      setBusy(false);
    }
  }

  return (
    <div className="mt-1 flex flex-col gap-1.5">
      <button
        type="button"
        disabled={busy}
        onClick={handleBook}
        className="w-full rounded-lg bg-foreground px-4 py-2 text-sm font-semibold text-background transition-opacity hover:opacity-90 disabled:opacity-50"
      >
        {busy ? 'Booking…' : 'Book now'}
      </button>
      {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
    </div>
  );
}
