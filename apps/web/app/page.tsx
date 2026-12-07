import Link from 'next/link';

// Static home page (SSG). Members link their own pages from the nav and footer, which already list them.
export default function Home() {
  return (
    <section className="flex flex-col items-start gap-6 py-12">
      <h1 className="text-4xl font-semibold">Rent a car in minutes</h1>
      <p className="max-w-xl text-lg opacity-80">
        Pick a branch, choose a car, add insurance and pay online. Track your booking live and earn loyalty points on every trip.
      </p>
      <div className="flex gap-3">
        <Link href="/search" className="rounded bg-foreground px-5 py-2 text-background">
          Find a car
        </Link>
        <Link href="/cars" className="rounded border border-current px-5 py-2">
          Browse all cars
        </Link>
      </div>
    </section>
  );
}
