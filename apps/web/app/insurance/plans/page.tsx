import type { Metadata } from 'next';
import Link from 'next/link';
import { api } from '@/lib/api';
import { egp, type Addon } from '../insurance-types';
import { AttachForm } from '../attach-form';

export const metadata: Metadata = { title: 'Insurance & extras' };

// ISR: prices change rarely, so the page is served from cache and rebuilt in the background at most every 300 s.
export const revalidate = 300;

export default async function PlansPage() {
  // If the backend is unreachable (e.g. building with no services running) show a notice instead of failing the build;
  // the next revalidation fills the page in.
  const addons = await api<Addon[]>('/api/insurance/addons', { next: { revalidate: 300 } }).catch(() => null);
  const groups = [
    { title: 'Insurance', items: addons?.filter((a) => a.type === 'insurance') ?? [] },
    { title: 'Extras', items: addons?.filter((a) => a.type === 'extra') ?? [] },
  ];

  return (
    <section className="flex flex-col gap-8">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold">Insurance & extras</h1>
        <p className="opacity-80">
          Add them to any booking before pickup. Prices are per rental day. <Link href="/insurance/coverage-guide" className="underline">What does each cover?</Link>
        </p>
      </header>

      {!addons ? (
        <p role="alert" className="rounded bg-yellow-500/10 px-3 py-2 text-sm">Prices are unavailable right now. Please try again in a few minutes.</p>
      ) : (
        groups.map((g) => (
          <div key={g.title} className="flex flex-col gap-3">
            <h2 className="text-xl font-semibold">{g.title}</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {g.items.map((a) => (
                <div key={a.code} className="flex flex-col gap-2 rounded border border-black/10 p-4 dark:border-white/15">
                  <h3 className="font-semibold">{a.name}</h3>
                  <p className="text-lg">{egp(a.pricePerDay)} <span className="text-sm opacity-70">/ day</span></p>
                  <p className="text-sm opacity-80">{a.description}</p>
                  <Link href={`/insurance/quote?codes=${a.code}&days=3`} className="mt-auto text-sm underline">Quote for 3 days</Link>
                </div>
              ))}
            </div>
          </div>
        ))
      )}

      {addons && <AttachForm addons={addons} />}
    </section>
  );
}
