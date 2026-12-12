'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const MEMBER_MODULES: [prefix: string, owner: string, moduleName: string][] = [
  ['/payments', 'Member 3', 'Payments & Deposits'],
  ['/billing', 'Member 3', 'Invoices & Billing'],
  ['/dashboard/payments', 'Member 3', 'Payments & Invoices'],
  ['/fleet-health', 'Member 4', 'Telemetry & Fleet Health'],
  ['/maintenance', 'Member 4', 'Maintenance & Inspection'],
  ['/dashboard/fleet-map', 'Member 4', 'Live Fleet Map'],
  ['/dashboard/maintenance', 'Member 4', 'Maintenance & Inspection'],
  ['/insurance', 'Member 5', 'Insurance & Add-ons'],
  ['/dashboard/claims', 'Member 5', 'Damage Claims & Fines'],
  ['/reviews', 'Member 6', 'Reviews & Ratings'],
  ['/loyalty', 'Member 6', 'Loyalty & Notifications'],
  ['/dashboard/loyalty', 'Member 6', 'Loyalty & Notifications'],
];

export default function NotFound() {
  const pathname = usePathname() ?? '';
  const match = MEMBER_MODULES.find(([prefix]) => pathname.startsWith(prefix));

  return (
    <section className="mx-auto my-10 max-w-lg rounded-xl border border-black/10 p-8 text-center dark:border-white/15">
      <span className="inline-flex items-center rounded bg-black/5 px-3 py-1 text-xs font-semibold uppercase tracking-wide opacity-80 dark:bg-white/10">
        {match ? `${match[1]} · ${match[2]}` : 'Coming soon'}
      </span>
      <h1 className="mt-4 text-2xl font-bold tracking-tight">
        {match ? 'Module not implemented yet' : 'Page not found'}
      </h1>
      <p className="mt-2 text-sm leading-relaxed opacity-75">
        {match
          ? `The ${match[2]} page (${pathname}) is assigned to ${match[1]} and will be added soon.`
          : 'The page you requested does not exist or has not been built yet.'}
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link
          href="/search"
          className="rounded-lg bg-foreground px-4 py-2 text-sm font-semibold text-background transition-opacity hover:opacity-90"
        >
          Search cars
        </Link>
        <Link
          href="/"
          className="rounded-lg border border-black/20 px-4 py-2 text-sm font-medium transition-colors hover:border-black/40 dark:border-white/25 dark:hover:border-white/45"
        >
          Back to home
        </Link>
      </div>
    </section>
  );
}
