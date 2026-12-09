import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Car categories' };

// SSG: no data at request time, so Next.js renders this page once at build and serves the same HTML to everyone.
const GUIDE = [
  { value: 'economy', name: 'Economy', who: 'City driving, 1-2 people', examples: 'Kia Picanto, Hyundai i10', seats: '4', bags: '1 large + 1 small' },
  { value: 'compact', name: 'Compact', who: 'Small families, longer trips', examples: 'Toyota Corolla, Hyundai Elantra', seats: '5', bags: '2 large' },
  { value: 'suv', name: 'SUV', who: 'Families, desert roads, extra space', examples: 'Toyota RAV4, Nissan X-Trail', seats: '5-7', bags: '3 large' },
  { value: 'luxury', name: 'Luxury', who: 'Business and special occasions', examples: 'Mercedes E-Class, BMW 5 Series', seats: '5', bags: '2 large' },
  { value: 'van', name: 'Van', who: 'Groups and lots of luggage', examples: 'Toyota HiAce, Hyundai H1', seats: '8-12', bags: '5+ large' },
];

export default function CategoriesPage() {
  return (
    <section className="flex flex-col gap-6">
      <h1 className="text-3xl font-semibold">Car categories</h1>
      <p className="max-w-2xl opacity-80">
        Pick the size that fits your trip. Exact models depend on the branch; the category is guaranteed.
      </p>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {GUIDE.map((c) => (
          <div key={c.value} className="flex flex-col gap-2 rounded border border-black/10 p-4 dark:border-white/15">
            <h2 className="text-xl font-semibold">{c.name}</h2>
            <p>{c.who}</p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 text-sm">
              <dt className="opacity-70">Seats</dt>
              <dd>{c.seats}</dd>
              <dt className="opacity-70">Luggage</dt>
              <dd>{c.bags}</dd>
              <dt className="opacity-70">For example</dt>
              <dd>{c.examples}</dd>
            </dl>
            <Link href={`/cars?category=${c.value}`} className="mt-auto underline">
              See available {c.name.toLowerCase()} cars
            </Link>
          </div>
        ))}
      </div>
    </section>
  );
}
