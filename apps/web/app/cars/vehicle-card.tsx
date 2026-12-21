import Link from 'next/link';
import { carPhotos } from './car-photos';
import { categoryLabel, egp, STATUS_LABEL, type Vehicle, type VehicleStatus } from './fleet-types';

// Badge colours: the text says the status too, so colour is never the only signal.
const BADGE: Record<VehicleStatus, string> = {
  available: 'bg-emerald-50 text-emerald-800 ring-emerald-600/25',
  reserved: 'bg-blue-50 text-blue-800 ring-blue-600/25',
  rented: 'bg-blue-50 text-blue-800 ring-blue-600/25',
  maintenance: 'bg-amber-50 text-amber-800 ring-amber-600/30',
  out_of_service: 'bg-slate-100 text-slate-700 ring-slate-500/25',
};

export function StatusBadge({ status }: { status: VehicleStatus }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${BADGE[status]}`}>
      {STATUS_LABEL[status]}
    </span>
  );
}

export function VehicleCard({ v }: { v: Vehicle }) {
  const [photo] = carPhotos(v);
  const free = v.status === 'available';
  return (
    <Link
      href={`/cars/${v.id}`}
      className={`group relative flex flex-col gap-1 rounded-xl border border-line p-4 transition-[border-color,box-shadow] ${
        free ? 'bg-surface hover:border-accent-text/50 hover:shadow-md' : 'bg-foreground/[0.03] hover:border-foreground/25'
      }`}
    >
      {photo && (
        // eslint-disable-next-line @next/next/no-img-element -- images come from any URL staff enter; next/image needs each host configured
        <img
          src={photo.src}
          alt={`${v.make} ${v.model}`}
          loading="lazy"
          className={`mb-2 aspect-video w-full rounded-lg bg-foreground/5 object-cover ${free ? '' : 'opacity-60 grayscale'}`}
        />
      )}
      {/* On the photo when there is one, otherwise above the name. */}
      <span className={photo ? 'absolute left-6 top-6' : 'mb-1'}>
        <StatusBadge status={v.status} />
      </span>
      <span className="flex items-baseline justify-between gap-2">
        <span className={`font-semibold ${free ? 'group-hover:text-accent-text' : 'text-muted'}`}>
          {v.make} {v.model}
        </span>
        <span className="text-sm text-muted">{v.year}</span>
      </span>
      <span className="text-sm text-muted">
        {categoryLabel(v.category)} · {v.seats} seats · {v.transmission} · {v.fuel}
      </span>
      <span className="mt-2 border-t border-line pt-2">
        <span className={`text-lg font-semibold ${free ? '' : 'text-muted'}`}>{egp(v.dailyRate)}</span>{' '}
        <span className="text-sm text-muted">/ day</span>
      </span>
    </Link>
  );
}
