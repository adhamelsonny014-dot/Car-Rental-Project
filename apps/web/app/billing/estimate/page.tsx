// SSR: the answer depends on what the visitor typed, so the page is rendered again on every request.
import { api } from '@/lib/api';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Price estimate' };

interface TaxRates { currency: string; rates: { code: string; percent: number }[] }

export default async function EstimatePage({ searchParams }: { searchParams: Promise<{ subtotal?: string; includesVat?: string }> }) {
  const { subtotal: raw, includesVat } = await searchParams;
  const amount = raw !== undefined && /^\d{1,9}$/.test(raw) ? Number(raw) : null;
  const inclusive = includesVat === 'yes';

  const rates = await api<TaxRates>('/api/invoices/tax-rates', { cache: 'no-store' }).catch(() => null);
  const vatPercent = rates?.rates.find((r) => r.code === 'VAT')?.percent;

  let result: { subtotal: number; vat: number; total: number } | null = null;
  if (amount !== null && vatPercent !== undefined) {
    if (inclusive) {
      const subtotal = Math.round(amount / (1 + vatPercent / 100));
      result = { subtotal, vat: amount - subtotal, total: amount };
    } else {
      const vat = Math.round((amount * vatPercent) / 100);
      result = { subtotal: amount, vat, total: amount + vat };
    }
  }

  return (
    <article className="mx-auto flex max-w-3xl flex-col gap-4">
      <h1 className="text-3xl font-semibold">Price estimate</h1>
      <form method="get" className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col text-sm">
          Amount (EGP)
          <input name="subtotal" type="number" min="0" step="1" defaultValue={raw ?? ''} required className="rounded border border-current/30 px-2 py-1" />
        </label>
        <label className="flex flex-col text-sm">
          This amount
          <select name="includesVat" defaultValue={inclusive ? 'yes' : 'no'} className="rounded border border-current/30 px-2 py-1">
            <option value="no">is before VAT</option>
            <option value="yes">already includes VAT</option>
          </select>
        </label>
        <button type="submit" className="rounded bg-foreground px-3 py-1.5 text-background">Estimate</button>
      </form>

      {raw !== undefined && amount === null && <p role="alert">Enter a whole number of pounds.</p>}
      {amount !== null && vatPercent === undefined && <p role="alert">The VAT rate is unavailable right now. Please try again later.</p>}
      {result && rates && (
        <table className="w-full max-w-sm text-left text-sm">
          <tbody>
            <tr><td className="py-1">Subtotal</td><td>{result.subtotal} {rates.currency}</td></tr>
            <tr><td className="py-1">VAT {vatPercent}%</td><td>{result.vat} {rates.currency}</td></tr>
            <tr className="font-semibold"><td className="py-1">Total</td><td>{result.total} {rates.currency}</td></tr>
          </tbody>
        </table>
      )}
      <p className="text-sm opacity-70">An estimate only. Your invoice shows the exact amounts.</p>
    </article>
  );
}
