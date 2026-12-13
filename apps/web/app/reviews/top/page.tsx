import type { Metadata } from 'next';
import Link from 'next/link';
import { api } from '@/lib/api';
import { Stars } from '../stars';
import type { BranchInfo, CarInfo, TopRated } from '../review-types';

export const metadata: Metadata = { title: 'Top rated cars and branches' };

// SSR: ratings change with every new review and the page must show "right now", so it is built on every request.
export const dynamic = 'force-dynamic';

export default async function TopRatedPage() {
  const top = await api<TopRated>('/api/reviews/top?limit=10', { cache: 'no-store' });

  // Reviews only know ids: ask Fleet / Branches (Member 1) for the names. A name that cannot be loaded falls back to "Car" / "Branch".
  const [cars, branches] = await Promise.all([
    Promise.all(top.vehicles.map((v) => api<CarInfo>(`/api/vehicles/${v.vehicleId}`, { cache: 'no-store' }).catch(() => null))),
    Promise.all(top.branches.map((b) => api<BranchInfo>(`/api/branches/${b.branchId}`, { cache: 'no-store' }).catch(() => null))),
  ]);

  return (
    <section className="flex flex-col gap-8">
      <div>
        <h1 className="text-3xl font-semibold">Top rated</h1>
        <p className="opacity-80">The best reviewed cars and branches right now, from renters who finished their trip.</p>
      </div>

      <div className="grid gap-8 md:grid-cols-2">
        <div className="flex flex-col gap-3">
          <h2 className="text-xl font-semibold">Cars</h2>
          {top.vehicles.length === 0 && <p className="opacity-70">No reviews yet.</p>}
          <ol className="flex flex-col gap-2">
            {top.vehicles.map((v, i) => (
              <li key={v.vehicleId} className="flex items-baseline gap-3 rounded border border-black/10 p-3 dark:border-white/15">
                <span className="w-6 text-lg font-semibold opacity-60">{i + 1}</span>
                <div className="flex flex-col">
                  <Link href={`/reviews/cars/${v.vehicleId}`} className="font-medium underline">
                    {cars[i] ? `${cars[i]!.make} ${cars[i]!.model} ${cars[i]!.year}` : 'Car'}
                  </Link>
                  <span className="text-sm">
                    <Stars value={v.average} /> <span className="opacity-60">({v.count} {v.count === 1 ? 'review' : 'reviews'})</span>
                  </span>
                </div>
              </li>
            ))}
          </ol>
        </div>

        <div className="flex flex-col gap-3">
          <h2 className="text-xl font-semibold">Branches</h2>
          {top.branches.length === 0 && <p className="opacity-70">No reviews yet.</p>}
          <ol className="flex flex-col gap-2">
            {top.branches.map((b, i) => (
              <li key={b.branchId} className="flex items-baseline gap-3 rounded border border-black/10 p-3 dark:border-white/15">
                <span className="w-6 text-lg font-semibold opacity-60">{i + 1}</span>
                <div className="flex flex-col">
                  <Link href={`/branches/${b.branchId}`} className="font-medium underline">
                    {branches[i] ? `${branches[i]!.city}: ${branches[i]!.name}` : 'Branch'}
                  </Link>
                  <span className="text-sm">
                    <Stars value={b.average} /> <span className="opacity-60">({b.count} {b.count === 1 ? 'review' : 'reviews'})</span>
                  </span>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
