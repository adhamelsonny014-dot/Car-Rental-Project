'use client';

/**
 * Client island on the (cached) plans page: a logged-in customer adds add-ons to one of their bookings.
 * POST /api/insurance/attach records each add-on on the booking (Member 2) and charges it (Member 3).
 */
import Link from 'next/link';
import { useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import { api } from '@/lib/api';
import { egp, type Addon } from './insurance-types';

const input = 'rounded border border-black/20 bg-transparent px-3 py-2 dark:border-white/25';

export function AttachForm({ addons }: { addons: Addon[] }) {
  const { user, loading } = useAuth();
  const [bookingId, setBookingId] = useState('');
  const [codes, setCodes] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<{ days: number; items: { code: string; total: number }[]; total: number } | null>(null);

  if (loading) return null;
  if (!user) {
    return (
      <p className="text-sm opacity-80">
        <Link href="/login?next=/insurance/plans" className="underline">Log in</Link> to add insurance or extras to your booking.
      </p>
    );
  }

  const toggle = (code: string) => setCodes((cs) => (cs.includes(code) ? cs.filter((c) => c !== code) : [...cs, code]));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setDone(null);
    try {
      setDone(await api('/api/insurance/attach', { method: 'POST', body: { bookingId: bookingId.trim(), codes } }));
      setCodes([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="flex max-w-xl flex-col gap-3 rounded border border-black/10 p-4 dark:border-white/15">
      <h2 className="text-xl font-semibold">Add to my booking</h2>
      <label className="flex flex-col gap-1 text-sm">
        Booking id <span className="opacity-60">(from My bookings)</span>
        <input required pattern="[0-9a-fA-F]{24}" title="24-character booking id" value={bookingId} onChange={(e) => setBookingId(e.target.value)} className={input} />
      </label>
      <fieldset className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
        <legend className="mb-1">Add-ons</legend>
        {addons.map((a) => (
          <label key={a.code} className="flex items-center gap-2">
            <input type="checkbox" checked={codes.includes(a.code)} onChange={() => toggle(a.code)} />
            {a.name} ({egp(a.pricePerDay)}/day)
          </label>
        ))}
      </fieldset>
      <button disabled={busy || codes.length === 0} className="self-start rounded bg-foreground px-4 py-2 text-background disabled:opacity-60">
        {busy ? 'Adding…' : 'Add and pay'}
      </button>
      {error && <p role="alert" className="rounded bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-400">{error}</p>}
      {done && (
        <p role="status" className="rounded bg-green-500/10 px-3 py-2 text-sm">
          Added {done.items.map((i) => i.code).join(', ')} for {done.days} days: {egp(done.total)} charged to your booking.
        </p>
      )}
    </form>
  );
}
