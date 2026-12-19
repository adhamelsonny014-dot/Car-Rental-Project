'use client';

// CSR: private data that needs the logged-in user's token, so it is loaded in the browser.
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import { apiPage } from '@/lib/api';

interface Payment {
  id: string; bookingId: string; type: 'rental' | 'charge'; reason?: string; amount: number; currency: string;
  status: 'pending' | 'captured' | 'failed' | 'refunded'; refundRequested: boolean; createdAt: string;
}
interface Invoice {
  id: string; number: string; bookingId: string; subtotal: number; vat: number; total: number; currency: string; issuedAt: string; refundedAt: string | null;
}

const STATUS_STYLE: Record<Payment['status'], string> = {
  pending: 'bg-yellow-500/20', captured: 'bg-green-500/20', failed: 'bg-red-500/20', refunded: 'bg-blue-500/20',
};

function statusLabel(p: Payment) {
  return p.status === 'captured' && p.refundRequested ? 'refund pending' : p.status;
}

interface Data { payments: Payment[]; invoices: Invoice[]; error: string; loaded: boolean }

/** Never throws: a failed load becomes an error message and keeps what was shown before. */
async function fetchData(previous: Data): Promise<Data> {
  try {
    const [p, i] = await Promise.all([apiPage<Payment>('/api/payments?limit=50'), apiPage<Invoice>('/api/invoices?limit=50')]);
    return { payments: p.data, invoices: i.data, error: '', loaded: true };
  } catch (e) {
    return { ...previous, error: (e as Error).message, loaded: true };
  }
}

export default function PaymentsDashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<Data>({ payments: [], invoices: [], error: '', loaded: false });
  const { payments, invoices, error, loaded } = data;
  const load = useCallback(() => fetchData(data).then(setData), [data]);

  useEffect(() => {
    fetchData({ payments: [], invoices: [], error: '', loaded: false }).then(setData);
  }, []);

  // The provider confirms by webhook a few seconds later, so keep refreshing while anything is still waiting.
  const waiting = payments.some((p) => p.status === 'pending' || (p.status === 'captured' && p.refundRequested));
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  }, [waiting, load]);

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold">Payments &amp; invoices</h1>
        {user?.role === 'admin' && <span className="rounded bg-black/10 px-2 py-0.5 text-xs dark:bg-white/15">showing everyone&apos;s</span>}
        <button onClick={load} className="ml-auto rounded border border-current px-3 py-1 text-sm">Refresh</button>
      </header>
      {error && <p role="alert">{error}</p>}
      {waiting && <p role="status" className="text-sm opacity-70">Waiting for the payment provider. This page updates by itself.</p>}

      <section>
        <h2 className="mb-2 text-lg font-medium">Payments</h2>
        {loaded && payments.length === 0 ? <p className="opacity-70">No payments yet.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead><tr className="border-b border-black/15 dark:border-white/20"><th className="py-2">Booking</th><th>For</th><th>Amount</th><th>Status</th><th>Date</th></tr></thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id} className="border-b border-black/10 dark:border-white/10">
                    <td className="py-2">{p.bookingId}</td>
                    <td>{p.type === 'rental' ? 'Car rental' : p.reason ?? 'Charge'}</td>
                    <td>{p.amount} {p.currency}</td>
                    <td><span className={`rounded px-2 py-0.5 ${STATUS_STYLE[p.status]}`}>{statusLabel(p)}</span></td>
                    <td>{new Date(p.createdAt).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-2 text-lg font-medium">Invoices</h2>
        {loaded && invoices.length === 0 ? <p className="opacity-70">No invoices yet. One is issued when a payment is captured.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead><tr className="border-b border-black/15 dark:border-white/20"><th className="py-2">Number</th><th>Booking</th><th>Subtotal</th><th>VAT</th><th>Total</th><th>Issued</th><th /></tr></thead>
              <tbody>
                {invoices.map((i) => (
                  <tr key={i.id} className="border-b border-black/10 dark:border-white/10">
                    <td className="py-2">{i.number}</td><td>{i.bookingId}</td><td>{i.subtotal}</td><td>{i.vat}</td>
                    <td>{i.total} {i.currency}</td><td>{new Date(i.issuedAt).toLocaleDateString()}</td>
                    <td>{i.refundedAt ? 'refunded' : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
