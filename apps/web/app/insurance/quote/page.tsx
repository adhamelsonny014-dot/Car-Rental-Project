import type { Metadata } from 'next';
import Link from 'next/link';
import { api, ApiError } from '@/lib/api';
import { egp, type Addon, type Quote } from '../insurance-types';

export const metadata: Metadata = { title: 'Insurance quote' };

// SSR: the quote depends on the query string and on today's prices, so it is computed on every request.
export const dynamic = 'force-dynamic';

export default async function QuotePage({ searchParams }: PageProps<'/insurance/quote'>) {
  const sp = await searchParams;
  // ?codes=CDW,GPS (a link) or ?codes=CDW&codes=GPS (the checkbox form below): both work.
  const codes = [sp.codes ?? []].flat().flatMap((c) => c.split(',')).map((c) => c.trim().toUpperCase()).filter(Boolean);
  const daysRaw = Array.isArray(sp.days) ? sp.days[0] : sp.days;
  const days = Math.min(60, Math.max(1, Number.parseInt(daysRaw ?? '3', 10) || 3));

  const addons = await api<Addon[]>('/api/insurance/addons', { cache: 'no-store' }).catch(() => [] as Addon[]);

  let quote: Quote | null = null;
  let error = '';
  if (codes.length) {
    try {
      quote = await api<Quote>(`/api/insurance/quote?${new URLSearchParams({ codes: codes.join(','), days: String(days) })}`, { cache: 'no-store' });
    } catch (e) {
      error = e instanceof ApiError ? e.message : 'The quote service is unavailable right now.';
    }
  }

  return (
    <section className="flex flex-col gap-6">
      <h1 className="text-3xl font-semibold">Insurance & extras quote</h1>

      {/* A plain GET form: works without JavaScript and keeps the choice in the URL. */}
      <form className="flex flex-col gap-4 rounded border border-black/10 p-4 dark:border-white/15">
        <fieldset className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
          <legend className="mb-1 font-medium">Add-ons</legend>
          {addons.map((a) => (
            <label key={a.code} className="flex items-center gap-2">
              <input type="checkbox" name="codes" value={a.code} defaultChecked={codes.includes(a.code)} />
              {a.name}
            </label>
          ))}
          {addons.length === 0 && <span className="opacity-70">The add-on list is unavailable right now.</span>}
        </fieldset>
        <label className="flex items-center gap-2 text-sm">
          Days
          <input type="number" name="days" min={1} max={60} defaultValue={days} className="w-24 rounded border border-black/20 bg-transparent px-3 py-2 dark:border-white/25" />
        </label>
        <button className="self-start rounded bg-foreground px-4 py-2 text-background">Get quote</button>
      </form>

      {error && <p role="alert" className="rounded bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-400">{error}</p>}

      {quote && (
        <div className="flex max-w-xl flex-col gap-2">
          <table className="w-full text-left text-sm">
            <thead className="opacity-70">
              <tr>
                <th className="py-2 pr-3">Add-on</th>
                <th className="pr-3">Per day</th>
                <th className="pr-3">Days</th>
                <th className="text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {quote.items.map((i) => (
                <tr key={i.code} className="border-t border-black/10 dark:border-white/15">
                  <td className="py-2 pr-3">{i.name}</td>
                  <td className="pr-3">{egp(i.pricePerDay)}</td>
                  <td className="pr-3">{i.days}</td>
                  <td className="text-right">{egp(i.total)}</td>
                </tr>
              ))}
              <tr className="border-t border-black/20 font-semibold dark:border-white/30">
                <td className="py-2" colSpan={3}>Total</td>
                <td className="text-right">{egp(quote.total)}</td>
              </tr>
            </tbody>
          </table>
          <p className="text-sm opacity-70">
            Computed just now. Add them to a booking on the <Link href="/insurance/plans" className="underline">plans page</Link>.
          </p>
        </div>
      )}
      {!quote && !error && <p className="opacity-70">Pick at least one add-on.</p>}
    </section>
  );
}
