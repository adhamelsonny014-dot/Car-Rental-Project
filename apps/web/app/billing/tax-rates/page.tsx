// ISR: built ahead of time and rebuilt in the background at most once an hour, so it needs no logged-in user.
import { api } from '@/lib/api';

export const revalidate = 3600;
export const metadata = { title: 'Tax rates' };

interface TaxRates {
  currency: string;
  pricesIncludeVat: boolean;
  rates: { code: string; name: string; percent: number; appliesTo: string }[];
}

async function loadRates(): Promise<TaxRates | null> {
  try {
    return await api<TaxRates>('/api/invoices/tax-rates', { next: { revalidate: 3600 } });
  } catch {
    return null; // the backend may be asleep while the site is built: show a notice instead of failing the build
  }
}

export default async function TaxRatesPage() {
  const data = await loadRates();
  return (
    <article className="mx-auto flex max-w-3xl flex-col gap-4">
      <h1 className="text-3xl font-semibold">Tax rates</h1>
      {data ? (
        <>
          <p className="opacity-80">All prices are in {data.currency} and {data.pricesIncludeVat ? 'include' : 'exclude'} VAT.</p>
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-black/15 dark:border-white/20">
                <th className="py-2">Tax</th><th>Rate</th><th>Applies to</th>
              </tr>
            </thead>
            <tbody>
              {data.rates.map((r) => (
                <tr key={r.code} className="border-b border-black/10 dark:border-white/10">
                  <td className="py-2">{r.name}</td><td>{r.percent}%</td><td>{r.appliesTo}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : (
        <p role="alert">Tax rates are temporarily unavailable. Please try again later.</p>
      )}
      <p className="text-sm opacity-70">This page refreshes at most once an hour. <a className="underline" href="/billing/estimate">Estimate a price</a></p>
    </article>
  );
}
