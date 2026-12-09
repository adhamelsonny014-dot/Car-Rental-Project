'use client';

/**
 * Member 1 dashboard (CSR): staff manage cars and branches; everyone can use the waitlist widget.
 * Client-side because it is private, per-user and changes on every click (no SEO, no caching).
 */
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import { api, apiPage } from '@/lib/api';
import { CATEGORIES, NEXT_STATUSES, egp, type Branch, type Category, type Vehicle, type VehicleStatus } from '../../cars/fleet-types';
import { Waitlist } from '../../cars/waitlist';

const input = 'rounded border border-black/20 bg-transparent px-2 py-1.5 dark:border-white/25';
const button = 'rounded bg-foreground px-3 py-1.5 text-background disabled:opacity-60';

export default function FleetDashboard() {
  const { user } = useAuth();
  const isStaff = user?.role === 'staff' || user?.role === 'admin';

  return (
    <div className="flex flex-col gap-10">
      <h1 className="text-2xl font-semibold">Fleet & branches</h1>
      {isStaff ? <FleetManager /> : <p className="opacity-70">Managing cars and branches is for staff. You can still use the waitlist below.</p>}
      <WaitlistPicker />
    </div>
  );
}

const loadFleet = () =>
  Promise.all([apiPage<Vehicle>('/api/vehicles?limit=100').then((r) => r.data), api<Branch[]>('/api/branches?limit=100')]);

function FleetManager() {
  const [cars, setCars] = useState<Vehicle[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const reload = useCallback(
    () =>
      loadFleet().then(([c, b]) => {
        setCars(c);
        setBranches(b);
      }),
    [],
  );

  useEffect(() => {
    loadFleet().then(
      ([c, b]) => {
        setCars(c);
        setBranches(b);
      },
      (e) => setError(e.message),
    );
  }, []);

  /** Runs one change, shows the server's error message if it is refused (e.g. 409 BRANCH_FULL), then reloads. */
  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      await action();
      await reload();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const branchName = (id: string) => branches.find((b) => b.id === id)?.name ?? '?';

  return (
    <>
      {error && (
        <p role="alert" className="rounded bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold">Cars ({cars.length})</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="opacity-70">
              <tr>
                <th className="py-2 pr-3">Car</th>
                <th className="pr-3">Plate</th>
                <th className="pr-3">Price</th>
                <th className="pr-3">Status</th>
                <th className="pr-3">Branch</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {cars.map((v) => (
                <tr key={v.id} className="border-t border-black/10 dark:border-white/15">
                  <td className="py-2 pr-3">
                    {v.make} {v.model} {v.year} <span className="opacity-60">({v.category})</span>
                  </td>
                  <td className="pr-3">{v.plate}</td>
                  <td className="pr-3">{egp(v.dailyRate)}</td>
                  <td className="pr-3">
                    <select
                      aria-label={`Status of ${v.plate}`}
                      value={v.status}
                      disabled={busy}
                      className={input}
                      onChange={(e) => run(() => api(`/api/vehicles/${v.id}`, { method: 'PATCH', body: { status: e.target.value } }))}
                    >
                      <option value={v.status}>{v.status}</option>
                      {NEXT_STATUSES[v.status].map((s: VehicleStatus) => (
                        <option key={s} value={s}>
                          → {s}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="pr-3">
                    <select
                      aria-label={`Branch of ${v.plate}`}
                      value={v.branchId}
                      disabled={busy}
                      className={input}
                      onChange={(e) => run(() => api(`/api/vehicles/${v.id}/branch`, { method: 'PATCH', body: { branchId: e.target.value } }))}
                    >
                      {!branches.some((b) => b.id === v.branchId) && <option value={v.branchId}>{branchName(v.branchId)}</option>}
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <button
                      disabled={busy}
                      className="text-red-600 underline disabled:opacity-60 dark:text-red-400"
                      onClick={() => confirm(`Delete ${v.make} ${v.model} (${v.plate})?`) && run(() => api(`/api/vehicles/${v.id}`, { method: 'DELETE' }))}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <AddCar branches={branches} busy={busy} run={run} />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold">Branches ({branches.length})</h2>
        <table className="w-full text-left text-sm">
          <thead className="opacity-70">
            <tr>
              <th className="py-2 pr-3">Name</th>
              <th className="pr-3">City</th>
              <th className="pr-3">Cars / capacity</th>
              <th>Hours</th>
            </tr>
          </thead>
          <tbody>
            {branches.map((b) => (
              <tr key={b.id} className="border-t border-black/10 dark:border-white/15">
                <td className="py-2 pr-3">{b.name}</td>
                <td className="pr-3">{b.city}</td>
                <td className="pr-3">
                  {cars.filter((v) => v.branchId === b.id).length} / {b.capacity}
                </td>
                <td>{b.openingHours}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <AddBranch busy={busy} run={run} />
      </section>
    </>
  );
}

type Run = (action: () => Promise<unknown>) => Promise<boolean>;

function AddCar({ branches, busy, run }: { branches: Branch[]; busy: boolean; run: Run }) {
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = Object.fromEntries(new FormData(form)) as Record<string, string>;
    const body = {
      make: f.make,
      model: f.model,
      year: Number(f.year),
      category: f.category,
      plate: f.plate,
      seats: Number(f.seats),
      transmission: f.transmission,
      fuel: f.fuel,
      dailyRate: Number(f.dailyRate),
      branchId: f.branchId,
      imageUrls: f.imageUrl ? [f.imageUrl] : [],
    };
    if (await run(() => api('/api/vehicles', { method: 'POST', body }))) form.reset();
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-2 rounded border border-black/10 p-3 text-sm dark:border-white/15">
      <strong className="w-full">Add a car</strong>
      <input name="make" placeholder="Make" required className={input} />
      <input name="model" placeholder="Model" required className={input} />
      <input name="year" type="number" placeholder="Year" required min={1990} max={new Date().getFullYear() + 1} className={`${input} w-24`} />
      <select name="category" required className={input} defaultValue="">
        <option value="" disabled>Category</option>
        {CATEGORIES.map((c) => (
          <option key={c.value} value={c.value}>{c.label}</option>
        ))}
      </select>
      <input name="plate" placeholder="Plate" required className={`${input} w-28`} />
      <input name="seats" type="number" placeholder="Seats" required min={1} max={20} className={`${input} w-20`} />
      <select name="transmission" className={input}>
        <option value="automatic">automatic</option>
        <option value="manual">manual</option>
      </select>
      <select name="fuel" className={input}>
        <option value="petrol">petrol</option>
        <option value="diesel">diesel</option>
        <option value="hybrid">hybrid</option>
        <option value="electric">electric</option>
      </select>
      <input name="dailyRate" type="number" placeholder="EGP / day" required min={1} className={`${input} w-28`} />
      <select name="branchId" required className={input} defaultValue="">
        <option value="" disabled>Branch</option>
        {branches.map((b) => (
          <option key={b.id} value={b.id}>{b.name}</option>
        ))}
      </select>
      <input name="imageUrl" type="url" placeholder="Image URL (optional)" className={input} />
      <button disabled={busy} className={button}>Add car</button>
    </form>
  );
}

function AddBranch({ busy, run }: { busy: boolean; run: Run }) {
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = Object.fromEntries(new FormData(form)) as Record<string, string>;
    const body = {
      name: f.name,
      city: f.city,
      address: f.address,
      location: { lat: Number(f.lat), lng: Number(f.lng) },
      capacity: Number(f.capacity),
      openingHours: f.openingHours,
    };
    if (await run(() => api('/api/branches', { method: 'POST', body }))) form.reset();
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-2 rounded border border-black/10 p-3 text-sm dark:border-white/15">
      <strong className="w-full">Add a branch</strong>
      <input name="name" placeholder="Name" required className={input} />
      <input name="city" placeholder="City" required className={input} />
      <input name="address" placeholder="Address" required className={input} />
      <input name="lat" type="number" step="any" placeholder="Latitude" required min={-90} max={90} className={`${input} w-28`} />
      <input name="lng" type="number" step="any" placeholder="Longitude" required min={-180} max={180} className={`${input} w-28`} />
      <input name="capacity" type="number" placeholder="Capacity" required min={1} className={`${input} w-24`} />
      <input name="openingHours" placeholder="Daily 08:00-22:00" required className={input} />
      <button disabled={busy} className={button}>Add branch</button>
    </form>
  );
}

/** Pick a category (and branch) and wait for the next free car: the long-polling feature. */
function WaitlistPicker() {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [choice, setChoice] = useState<{ category: Category; branchId?: string } | null>(null);

  useEffect(() => {
    api<Branch[]>('/api/branches?limit=100').then(setBranches, () => {});
  }, []);

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xl font-semibold">Waitlist</h2>
      <form
        className="flex flex-wrap items-end gap-2 text-sm"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          setChoice({ category: f.get('category') as Category, branchId: (f.get('branchId') as string) || undefined });
        }}
      >
        <select name="category" required className={input} defaultValue="">
          <option value="" disabled>Category</option>
          {CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>{c.label}</option>
          ))}
        </select>
        <select name="branchId" className={input} defaultValue="">
          <option value="">Any branch</option>
          {branches.map((b) => (
            <option key={b.id} value={b.id}>{b.name}</option>
          ))}
        </select>
        <button className={button}>Wait for a car</button>
      </form>
      {choice && (
        <Waitlist
          key={`${choice.category}-${choice.branchId ?? ''}`}
          category={choice.category}
          branchId={choice.branchId}
          branchName={branches.find((b) => b.id === choice.branchId)?.name}
        />
      )}
    </section>
  );
}
