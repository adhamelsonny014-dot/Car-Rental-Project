import Link from 'next/link';
import { categoryLabel, egp, type Vehicle } from './fleet-types';

export function VehicleCard({ v }: { v: Vehicle }) {
  return (
    <Link href={`/cars/${v.id}`} className="flex flex-col gap-1 rounded border border-black/10 p-4 hover:border-black/40 dark:border-white/15 dark:hover:border-white/40">
      {v.imageUrls[0] && (
        // eslint-disable-next-line @next/next/no-img-element -- images come from any URL staff enter; next/image needs each host configured
        <img src={v.imageUrls[0]} alt={`${v.make} ${v.model}`} className="mb-2 aspect-video w-full rounded object-cover" />
      )}
      <span className="font-semibold">
        {v.make} {v.model} <span className="font-normal opacity-60">{v.year}</span>
      </span>
      <span className="text-sm opacity-80">
        {categoryLabel(v.category)} · {v.seats} seats · {v.transmission} · {v.fuel}
      </span>
      <span className="mt-1 font-medium">{egp(v.dailyRate)} / day</span>
    </Link>
  );
}
