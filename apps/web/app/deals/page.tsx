import type { Metadata } from 'next';
import Link from 'next/link';
import { api } from '@/lib/api';
import { formatEgp, type PromosResponse } from '../bookings/booking-types';

export const metadata: Metadata = { title: 'Deals & seasonal pricing' };

// ISR: rebuild this page in the background at most once every 300 seconds.
export const revalidate = 300;

async function loadPromos(): Promise<PromosResponse | null> {
  try {
    return await api<PromosResponse>('/api/pricing/promos', { next: { revalidate: 300 } });
  } catch {
    // Allow static builds to succeed even when the backend is offline.
    return null;
  }
}

export default async function DealsPage() {
  const promos = await loadPromos();

  return (
    <section className="flex flex-col gap-8">
      <div className="rounded-xl border border-black/10 bg-black/[0.02] p-6 dark:border-white/15 dark:bg-white/[0.03]">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Deals &amp; seasonal rates</h1>
        <p className="mt-2 text-sm opacity-80">
          Weekend rate (Fri &amp; Sat):{' '}
          <span className="rounded bg-black/5 px-2 py-0.5 font-mono font-semibold dark:bg-white/10">
            {promos ? `${promos.weekendMultiplier}x` : '1.2x'}
          </span>{' '}
          daily base rate.
        </p>
      </div>

      <div className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold tracking-tight">Active promo coupons</h2>
        {promos && promos.coupons.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {promos.coupons.map((c) => (
              <div key={c.id} className="flex flex-col gap-2 rounded-xl border border-black/10 p-5 dark:border-white/15">
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded border border-dashed border-black/25 bg-black/[0.03] px-2.5 py-1 font-mono text-sm font-semibold dark:border-white/25 dark:bg-white/[0.05]">
                    {c.code}
                  </span>
                  <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    {c.percentOff ? `${c.percentOff}% off` : `${formatEgp(c.amountOff ?? 0)} off`}
                  </span>
                </div>
                <span className="mt-1 text-xs opacity-70">
                  Valid until {new Date(c.validTo).toLocaleDateString('en-GB')} · {c.maxUses - c.used} uses left
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="rounded-xl border border-dashed border-black/15 p-6 text-sm opacity-70 dark:border-white/20">
            No active coupons right now. Check back soon.
          </p>
        )}
      </div>

      <div className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold tracking-tight">Seasonal multipliers</h2>
        {promos && promos.seasons.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {promos.seasons.map((s) => (
              <div key={s.id} className="flex flex-col gap-1.5 rounded-xl border border-black/10 p-5 dark:border-white/15">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold">{s.name}</span>
                  <span className="font-mono text-sm font-semibold opacity-80">{s.multiplier}x</span>
                </div>
                <span className="text-xs opacity-70">
                  {new Date(s.from).toLocaleDateString('en-GB')} – {new Date(s.to).toLocaleDateString('en-GB')}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="rounded-xl border border-dashed border-black/15 p-6 text-sm opacity-70 dark:border-white/20">
            Standard seasonal rates apply.
          </p>
        )}
      </div>

      <div>
        <Link
          href="/search"
          className="inline-flex rounded-lg bg-foreground px-5 py-2.5 text-sm font-semibold text-background transition-opacity hover:opacity-90"
        >
          Search cars with live pricing
        </Link>
      </div>
    </section>
  );
}
