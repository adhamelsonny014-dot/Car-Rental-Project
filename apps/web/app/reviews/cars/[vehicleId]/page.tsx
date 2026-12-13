import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { api, ApiError } from '@/lib/api';
import { Stars } from '../../stars';
import { dateLabel, type CarInfo, type VehicleReviews } from '../../review-types';

// ISR: built on the first visit, then served from cache and rebuilt in the background at most every 60 s.
export const revalidate = 60;
export async function generateStaticParams() {
  return []; // no pages at build time (the build needs no backend); each car's page is generated on its first visit
}

/** null for an unknown or malformed car id (404 / 400), so the page shows "not found" instead of an error. */
async function load(vehicleId: string) {
  try {
    const [car, reviews] = await Promise.all([
      api<CarInfo>(`/api/vehicles/${vehicleId}`),
      api<VehicleReviews>(`/api/reviews/vehicles/${vehicleId}?limit=50`),
    ]);
    return { car, reviews };
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.status === 400)) return null;
    throw e;
  }
}

export async function generateMetadata({ params }: PageProps<'/reviews/cars/[vehicleId]'>): Promise<Metadata> {
  const data = await load((await params).vehicleId);
  return { title: data ? `Reviews: ${data.car.make} ${data.car.model}` : 'Car not found' };
}

export default async function CarReviewsPage({ params }: PageProps<'/reviews/cars/[vehicleId]'>) {
  const data = await load((await params).vehicleId);
  if (!data) notFound();
  const { car, reviews } = data;

  return (
    <section className="flex flex-col gap-6">
      <div>
        <h1 className="text-3xl font-semibold">
          Reviews: {car.make} {car.model} <span className="font-normal opacity-60">{car.year}</span>
        </h1>
        <p className="mt-1 opacity-80">
          {reviews.count > 0 ? (
            <>
              <Stars value={reviews.average} /> from {reviews.count} {reviews.count === 1 ? 'review' : 'reviews'}
            </>
          ) : (
            'No reviews yet. Renters can review a car after finishing their trip.'
          )}
        </p>
        <p className="mt-1 text-sm">
          <Link href={`/cars/${car.id}`} className="underline">
            Car details
          </Link>
        </p>
      </div>

      {reviews.reviews.length > 0 && (
        <ul className="flex max-w-3xl flex-col gap-3">
          {reviews.reviews.map((r) => (
            <li key={r.id} className="rounded border border-black/10 p-4 dark:border-white/15">
              <div className="flex flex-wrap items-baseline gap-x-4 text-sm">
                <Stars value={r.carRating} />
                <span className="opacity-60">{dateLabel(r.createdAt)}</span>
              </div>
              {r.comment && <p className="mt-2 whitespace-pre-line">{r.comment}</p>}
            </li>
          ))}
        </ul>
      )}
      {reviews.totalPages > 1 && <p className="text-sm opacity-60">Showing the latest {reviews.reviews.length} reviews.</p>}
      <p className="text-sm opacity-60">This page refreshes at most every 60 seconds.</p>
    </section>
  );
}
