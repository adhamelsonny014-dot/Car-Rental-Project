import Link from 'next/link';

// Static home page (SSG). Members link their own pages from the nav and footer, which already list them.
const STEPS = [
  ['Pick a car', 'Choose a branch and a car that is free for your dates.'],
  ['Book and pay', 'Add insurance or extras, then pay the deposit online.'],
  ['Drive', 'Follow your booking live and earn loyalty points on every trip.'],
];

export default function Home() {
  return (
    <div className="flex flex-col gap-16 py-8 sm:py-14">
      <section className="grid items-center gap-10 md:grid-cols-[1.2fr_1fr]">
        <div className="flex flex-col items-start gap-6">
          <h1 className="text-4xl font-semibold sm:text-5xl">Rent a car in minutes</h1>
          <p className="max-w-xl text-lg text-muted">
            Pick a branch, choose a car, add insurance and pay online. Track your booking live and earn loyalty points on
            every trip.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/search" className="rounded-lg bg-accent px-5 py-2.5 font-medium text-white shadow-sm hover:opacity-90">
              Find a car
            </Link>
            <Link
              href="/cars"
              className="rounded-lg border border-line bg-surface px-5 py-2.5 font-medium hover:bg-foreground/[0.04]"
            >
              Browse all cars
            </Link>
          </div>
        </div>

        {/* Signature: an Egyptian licence plate, the one thing every car we rent carries. */}
        <div aria-hidden className="mx-auto w-full max-w-sm -rotate-2">
          <div className="overflow-hidden rounded-xl border-2 border-[#16181d] bg-white text-[#16181d] shadow-xl shadow-black/20">
            <div className="flex items-center justify-between bg-accent px-4 py-1.5 text-sm font-semibold text-white">
              <span>EGYPT</span>
              <span lang="ar">مصر</span>
            </div>
            <div className="flex items-center justify-center gap-4 py-6 font-mono text-4xl font-bold tracking-widest">
              <span>CAR</span>
              <span className="h-10 w-px bg-[#16181d]/30" />
              <span>425</span>
            </div>
          </div>
        </div>
      </section>

      <section aria-labelledby="how" className="flex flex-col gap-5">
        <h2 id="how" className="text-xl font-semibold">
          How it works
        </h2>
        <ol className="grid gap-4 sm:grid-cols-3">
          {STEPS.map(([title, text], i) => (
            <li key={title} className="flex gap-4 rounded-xl border border-line bg-surface p-5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent/10 text-sm font-semibold text-accent-text">
                {i + 1}
              </span>
              <div>
                <h3 className="font-medium">{title}</h3>
                <p className="mt-1 text-sm text-muted">{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
