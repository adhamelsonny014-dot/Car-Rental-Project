import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { api, ApiError } from '@/lib/api';
import { categoryLabel, egp, type Branch, type Vehicle } from '../fleet-types';

// ISR: built on the first visit, then served from cache and rebuilt in the background at most every 60 s.
export const revalidate = 60;
export async function generateStaticParams() {
  return []; // no car pages at build time (no backend needed to build); each is generated on its first visit
}

/** null for an unknown or malformed id (404 / 400), so the page shows "not found" instead of an error. */
async function load(id: string) {
  try {
    const car = await api<Vehicle>(`/api/vehicles/${id}`);
    const branch = await api<Branch>(`/api/branches/${car.branchId}`).catch(() => null);
    return { car, branch };
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.status === 400)) return null;
    throw e;
  }
}

export async function generateMetadata({ params }: PageProps<'/cars/[id]'>): Promise<Metadata> {
  const data = await load((await params).id);
  return { title: data ? `${data.car.make} ${data.car.model}` : 'Car not found' };
}

export default async function CarPage({ params }: PageProps<'/cars/[id]'>) {
  const data = await load((await params).id);
  if (!data) notFound();
  const { car, branch } = data;
  const rating = car.rating;

  return (
    <article className="flex flex-col gap-6">
      <div>
        <h1 className="text-3xl font-semibold">
          {car.make} {car.model} <span className="font-normal opacity-60">{car.year}</span>
        </h1>
        <p className="opacity-80">
          {categoryLabel(car.category)} ·{' '}
          {rating && rating.count > 0 ? `★ ${rating.average.toFixed(1)} (${rating.count} reviews)` : 'No reviews yet'}
        </p>
      </div>

      {car.imageUrls.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2">
          {car.imageUrls.map((src) => (
            // eslint-disable-next-line @next/next/no-img-element -- staff-entered image URLs from any host
            <img key={src} src={src} alt={`${car.make} ${car.model}`} className="aspect-video w-full rounded object-cover" />
          ))}
        </div>
      )}

      <dl className="grid max-w-lg grid-cols-[auto_1fr] gap-x-6 gap-y-2">
        <dt className="opacity-70">Price</dt>
        <dd className="font-medium">{egp(car.dailyRate)} / day</dd>
        <dt className="opacity-70">Seats</dt>
        <dd>{car.seats}</dd>
        <dt className="opacity-70">Gearbox</dt>
        <dd className="capitalize">{car.transmission}</dd>
        <dt className="opacity-70">Fuel</dt>
        <dd className="capitalize">{car.fuel}</dd>
        <dt className="opacity-70">Branch</dt>
        <dd>{branch ? <Link href={`/branches/${branch.id}`} className="underline">{branch.city}: {branch.name}</Link> : 'Unknown'}</dd>
        <dt className="opacity-70">Status</dt>
        <dd>{car.status === 'available' ? 'Available now' : 'Not available right now'}</dd>
      </dl>

      <p className="text-sm opacity-60">Details refresh at most every 60 seconds. For live availability see <Link href="/cars" className="underline">available cars</Link>.</p>
    </article>
  );
}
