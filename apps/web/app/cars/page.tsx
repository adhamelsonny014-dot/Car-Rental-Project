import type { Metadata } from 'next';
import { api, apiPage } from '@/lib/api';
import { CATEGORIES, type Branch, type Category, type Vehicle } from './fleet-types';
import { VehicleCard } from './vehicle-card';
import { Waitlist } from './waitlist';

export const metadata: Metadata = { title: 'Our cars' };

// SSR: availability changes all the time, so this list is fetched fresh on every request.
export const dynamic = 'force-dynamic';

export default async function CarsPage({ searchParams }: PageProps<'/cars'>) {
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;
  const branchId = one(sp.branch);
  const category = CATEGORIES.some((c) => c.value === one(sp.category)) ? (one(sp.category) as Category) : undefined;

  const qs = new URLSearchParams({ limit: '100' }); // every status: unavailable cars show greyed out
  if (branchId) qs.set('branchId', branchId);
  if (category) qs.set('category', category);

  const [{ data: all }, branches] = await Promise.all([
    apiPage<Vehicle>(`/api/vehicles?${qs}`, { cache: 'no-store' }),
    api<Branch[]>('/api/branches?limit=100', { cache: 'no-store' }),
  ]);
  const branch = branches.find((b) => b.id === branchId);
  // Available cars first; sort() is stable, so the API's order is kept inside each group.
  const cars = [...all].sort((a, b) => Number(b.status === 'available') - Number(a.status === 'available'));
  const freeCount = cars.filter((v) => v.status === 'available').length;

  return (
    <section className="flex flex-col gap-6">
      <div>
        <h1 className="text-3xl font-semibold">Our cars</h1>
        <p className="mt-1 text-sm text-muted">
          {freeCount} of {cars.length} available now
        </p>
      </div>

      {/* A plain GET form: works without JavaScript and keeps filters in the URL. */}
      <form className="flex flex-wrap items-end gap-3 rounded-xl border border-line bg-surface/60 p-4">
        <label className="flex flex-col gap-1 text-sm">
          Branch
          <select name="branch" defaultValue={branchId ?? ''} className="rounded-lg border border-line bg-surface px-3 py-2">
            <option value="">All branches</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.city}: {b.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Category
          <select name="category" defaultValue={category ?? ''} className="rounded-lg border border-line bg-surface px-3 py-2">
            <option value="">All categories</option>
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
        <button className="rounded-lg bg-accent px-4 py-2 font-medium text-white hover:opacity-90">Show cars</button>
      </form>

      {freeCount === 0 && (
        <div className="flex flex-col gap-3">
          <p>No free cars match right now.</p>
          {category ? (
            <Waitlist category={category} branchId={branch?.id} branchName={branch?.name} />
          ) : (
            <p className="text-sm text-muted">Pick a category to join the waitlist and get the next free car instantly.</p>
          )}
        </div>
      )}

      {cars.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {cars.map((v) => (
            <VehicleCard key={v.id} v={v} />
          ))}
        </div>
      )}
    </section>
  );
}
