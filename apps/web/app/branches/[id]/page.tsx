import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { api, apiPage, ApiError } from '@/lib/api';
import { type Branch, type Vehicle } from '../../cars/fleet-types';
import { VehicleCard } from '../../cars/vehicle-card';

// ISR: built on the first visit, rebuilt in the background at most every 60 s.
export const revalidate = 60;
export async function generateStaticParams() {
  return [];
}

async function load(id: string) {
  try {
    const [branch, cars] = await Promise.all([
      api<Branch>(`/api/branches/${id}`),
      apiPage<Vehicle>(`/api/vehicles?branchId=${id}&status=available&limit=100`),
    ]);
    return { branch, cars: cars.data };
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.status === 400)) return null;
    throw e;
  }
}

export async function generateMetadata({ params }: PageProps<'/branches/[id]'>): Promise<Metadata> {
  const data = await load((await params).id);
  return { title: data ? data.branch.name : 'Branch not found' };
}

export default async function BranchPage({ params }: PageProps<'/branches/[id]'>) {
  const data = await load((await params).id);
  if (!data) notFound();
  const { branch, cars } = data;
  const { lat, lng } = branch.location;

  return (
    <article className="flex flex-col gap-6">
      <div>
        <h1 className="text-3xl font-semibold">{branch.name}</h1>
        <p className="opacity-80">{branch.city}</p>
      </div>
      <dl className="grid max-w-lg grid-cols-[auto_1fr] gap-x-6 gap-y-2">
        <dt className="opacity-70">Address</dt>
        <dd>{branch.address}</dd>
        <dt className="opacity-70">Opening hours</dt>
        <dd>{branch.openingHours}</dd>
        <dt className="opacity-70">Map</dt>
        <dd>
          <a href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=16/${lat}/${lng}`} className="underline" target="_blank" rel="noreferrer">
            Open in OpenStreetMap
          </a>
        </dd>
      </dl>
      <h2 className="text-xl font-semibold">Cars available here ({cars.length})</h2>
      {cars.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {cars.map((v) => (
            <VehicleCard key={v.id} v={v} />
          ))}
        </div>
      ) : (
        <p className="opacity-70">No free cars at this branch right now.</p>
      )}
    </article>
  );
}
