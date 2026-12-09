'use client';

/**
 * Member 1 real-time feature: HTTP long polling.
 * Asks GET /api/vehicles/waitlist; the server answers at once if a car is free, otherwise holds the request
 * up to 25 s and answers the moment one becomes available. On "not yet" the widget simply asks again.
 */
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { categoryLabel, egp, type Category, type Vehicle } from './fleet-types';

type Answer = { available: true; vehicle: Vehicle } | { available: false };

export function Waitlist({ category, branchId, branchName }: { category: Category; branchId?: string; branchName?: string }) {
  const [car, setCar] = useState<Vehicle | null>(null);
  const [rounds, setRounds] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    const stop = new AbortController();
    (async () => {
      const qs = new URLSearchParams({ category, ...(branchId && { branchId }) });
      while (!stop.signal.aborted) {
        try {
          const res = await api<Answer>(`/api/vehicles/waitlist?${qs}`, { signal: stop.signal });
          setError('');
          if (res.available) return setCar(res.vehicle);
          setRounds((n) => n + 1); // 25 s passed with no car: ask again
        } catch (e) {
          if (stop.signal.aborted) return;
          setError(e instanceof Error ? e.message : 'Connection problem');
          await new Promise((r) => setTimeout(r, 3000)); // server down: retry a bit later, not in a tight loop
        }
      }
    })();
    return () => stop.abort();
  }, [category, branchId]);

  const where = branchName ? ` at ${branchName}` : '';
  if (car) {
    return (
      <div role="status" className="rounded border border-green-600/40 bg-green-500/10 p-4">
        <p className="font-semibold">
          A {categoryLabel(car.category)} car is free{where}: {car.make} {car.model}, {egp(car.dailyRate)} / day.
        </p>
        <Link href={`/cars/${car.id}`} className="underline">
          See the car
        </Link>
      </div>
    );
  }
  return (
    <div role="status" className="rounded border border-black/15 p-4 dark:border-white/20">
      <p>
        Waiting for a {categoryLabel(category)} car{where}… this page updates by itself the moment one is free.
      </p>
      <p className="text-sm opacity-70">
        {error ? `Reconnecting (${error})` : `Still waiting${rounds ? ` (checked ${rounds} × 25 s)` : ''}`}
      </p>
    </div>
  );
}
