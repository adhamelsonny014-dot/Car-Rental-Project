import type { Metadata } from 'next';
import Link from 'next/link';
import { api, apiPage } from '@/lib/api';
import { formatEgp, type PricingQuote } from '../bookings/booking-types';
import { carPhotos } from '../cars/car-photos';
import { CATEGORIES, type Branch, type Category, type Vehicle } from '../cars/fleet-types';
import { BookButton } from './book-button';

export const metadata: Metadata = { title: 'Search cars & quotes' };

// SSR: fetch live vehicle availability and pricing quotes on every request.
export const dynamic = 'force-dynamic';

function defaultDates() {
  const start = new Date(Date.now() + 86_400_000);
  const end = new Date(Date.now() + 3 * 86_400_000);
  return {
    from: start.toISOString().slice(0, 10),
    to: end.toISOString().slice(0, 10),
  };
}

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;
  const defaults = defaultDates();

  const branchId = one(sp.branch);
  const category = CATEGORIES.some((c) => c.value === one(sp.category)) ? (one(sp.category) as Category) : undefined;
  const from = one(sp.from) ?? defaults.from;
  const to = one(sp.to) ?? defaults.to;
  const coupon = one(sp.coupon)?.trim() || undefined;

  const qs = new URLSearchParams({ status: 'available', limit: '50' });
  if (branchId) qs.set('branchId', branchId);
  if (category) qs.set('category', category);

  const [{ data: cars }, branches] = await Promise.all([
    apiPage<Vehicle>(`/api/vehicles?${qs}`, { cache: 'no-store' }),
    api<Branch[]>('/api/branches?limit=100', { cache: 'no-store' }),
  ]);

  // Fetch a live quote for each available vehicle from pricing-service.
  let quoteError = '';
  const quotedCars = await Promise.all(
    cars.map(async (car) => {
      const qParams = new URLSearchParams({ vehicleId: car.id, from, to });
      if (coupon) qParams.set('coupon', coupon);
      try {
        const quote = await api<PricingQuote>(`/api/pricing/quote?${qParams}`, { cache: 'no-store' });
        return { car, quote };
      } catch (e) {
        if (!quoteError && e instanceof Error) quoteError = e.message;
        return { car, quote: null };
      }
    }),
  );

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Search available cars</h1>
          <p className="mt-1 text-sm opacity-70">
            Live availability from fleet-service with real-time quotes from pricing-service.
          </p>
        </div>
        <Link href="/deals" className="text-sm font-medium underline underline-offset-4 opacity-80 hover:opacity-100">
          View promo codes →
        </Link>
      </div>

      <form className="grid gap-3 rounded-xl border border-black/10 bg-black/[0.02] p-4 sm:grid-cols-2 lg:grid-cols-6 lg:items-end dark:border-white/15 dark:bg-white/[0.03]">
        <label className="flex flex-col gap-1.5 text-xs font-semibold opacity-75">
          Branch
          <select
            name="branch"
            defaultValue={branchId ?? ''}
            className="h-10 rounded-lg border border-black/20 bg-transparent px-3 text-sm font-normal outline-none focus:border-current dark:border-white/25"
          >
            <option value="">All branches</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.city}: {b.name}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1.5 text-xs font-semibold opacity-75">
          Category
          <select
            name="category"
            defaultValue={category ?? ''}
            className="h-10 rounded-lg border border-black/20 bg-transparent px-3 text-sm font-normal outline-none focus:border-current dark:border-white/25"
          >
            <option value="">All categories</option>
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1.5 text-xs font-semibold opacity-75">
          Pick-up date
          <input
            type="date"
            name="from"
            defaultValue={from}
            required
            className="h-10 rounded-lg border border-black/20 bg-transparent px-3 text-sm font-normal outline-none focus:border-current dark:border-white/25"
          />
        </label>

        <label className="flex flex-col gap-1.5 text-xs font-semibold opacity-75">
          Return date
          <input
            type="date"
            name="to"
            defaultValue={to}
            required
            className="h-10 rounded-lg border border-black/20 bg-transparent px-3 text-sm font-normal outline-none focus:border-current dark:border-white/25"
          />
        </label>

        <label className="flex flex-col gap-1.5 text-xs font-semibold opacity-75">
          Coupon (optional)
          <input
            type="text"
            name="coupon"
            defaultValue={coupon ?? ''}
            placeholder="WELCOME10"
            className="h-10 rounded-lg border border-black/20 bg-transparent px-3 text-sm font-normal outline-none focus:border-current dark:border-white/25"
          />
        </label>

        <button className="h-10 rounded-lg bg-foreground px-4 text-sm font-semibold text-background transition-opacity hover:opacity-90">
          Search
        </button>
      </form>

      {quoteError && (
        <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-sm text-red-600 dark:text-red-400">
          {quoteError}
        </p>
      )}

      {quotedCars.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {quotedCars.map(({ car, quote }) => (
            <div key={car.id} className="flex flex-col gap-3 rounded-xl border border-black/10 p-5 transition-colors hover:border-black/30 dark:border-white/15 dark:hover:border-white/35">
              {carPhotos(car)[0] && (
                // eslint-disable-next-line @next/next/no-img-element -- same plain img as the cars list (staff URLs from any host)
                <img
                  src={carPhotos(car)[0].src}
                  alt={`${car.make} ${car.model}`}
                  loading="lazy"
                  className="aspect-video w-full rounded-lg bg-foreground/5 object-cover"
                />
              )}
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded bg-black/5 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide opacity-80 dark:bg-white/10">
                    {car.category}
                  </span>
                  <span className="font-mono text-xs opacity-60">{car.year}</span>
                </div>
                <Link href={`/cars/${car.id}`} className="mt-2 block text-lg font-semibold tracking-tight hover:underline">
                  {car.make} {car.model}
                </Link>
                <p className="mt-0.5 text-xs opacity-70">
                  {car.seats} seats · {car.transmission} · {car.fuel}
                </p>
              </div>

              <div className="flex items-baseline justify-between border-t border-black/10 pt-3 text-sm dark:border-white/10">
                <span className="opacity-70">Base daily rate</span>
                <span className="font-semibold tabular-nums">{formatEgp(car.dailyRate)} / day</span>
              </div>

              {quote ? (
                <div className="rounded-lg border border-black/10 bg-black/[0.03] p-3 text-sm dark:border-white/10 dark:bg-white/[0.04]">
                  <div className="flex items-center justify-between opacity-75">
                    <span>{quote.days} days subtotal</span>
                    <span className="font-medium tabular-nums">{formatEgp(quote.subtotal)}</span>
                  </div>
                  {quote.discount > 0 && (
                    <div className="mt-1 flex items-center justify-between text-emerald-600 dark:text-emerald-400">
                      <span>Discount</span>
                      <span className="font-medium tabular-nums">-{formatEgp(quote.discount)}</span>
                    </div>
                  )}
                  <div className="mt-2 flex items-center justify-between border-t border-black/10 pt-2 font-semibold dark:border-white/10">
                    <span>Total</span>
                    <span className="text-base tabular-nums">{formatEgp(quote.total)}</span>
                  </div>
                </div>
              ) : (
                <p className="rounded-lg border border-black/10 bg-black/[0.03] p-3 text-sm opacity-65 dark:border-white/10 dark:bg-white/[0.04]">
                  Quote unavailable for the selected inputs.
                </p>
              )}

              <div className="mt-auto pt-1">
                <BookButton vehicleId={car.id} startDate={from} endDate={to} couponCode={coupon} />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-black/15 p-10 text-center dark:border-white/20">
          <p className="text-sm font-semibold">No available cars match your search.</p>
          <p className="mt-1 text-sm opacity-70">Try another branch, category, or date range.</p>
        </div>
      )}
    </section>
  );
}
