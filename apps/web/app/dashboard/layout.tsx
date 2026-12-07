'use client';

/**
 * Every page under /dashboard is for logged-in users only (CSR). Guests are sent to /login and come back after.
 * Each member's dashboard page is linked here already, so nobody needs to edit this file.
 * Staff-only pages must still check useAuth().user.role themselves (and the service checks it again).
 */
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useAuth } from '@/components/auth-provider';
import type { Role } from '@/lib/auth';

const ALL: Role[] = ['customer', 'staff', 'admin'];
const STAFF: Role[] = ['staff', 'admin'];

const LINKS: [href: string, label: string, roles: Role[]][] = [
  ['/dashboard', 'Overview', ALL],
  ['/dashboard/bookings', 'My bookings', ALL], // Member 2
  ['/dashboard/payments', 'Payments & invoices', ALL], // Member 3
  ['/dashboard/claims', 'Claims', ALL], // Member 5
  ['/dashboard/loyalty', 'Loyalty', ALL], // Member 6
  ['/dashboard/fleet', 'Fleet & branches', STAFF], // Member 1
  ['/dashboard/fleet-map', 'Live fleet map', STAFF], // Member 4
  ['/dashboard/maintenance', 'Maintenance', STAFF], // Member 4
];

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!loading && !user) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [loading, user, pathname, router]);

  if (loading || !user) return <p className="opacity-70">Loading…</p>;

  return (
    <div className="flex flex-col gap-8 md:flex-row">
      <aside className="md:w-56 md:shrink-0">
        <nav className="flex flex-row flex-wrap gap-2 md:flex-col">
          {LINKS.filter(([, , roles]) => roles.includes(user.role)).map(([href, label]) => (
            <Link
              key={href}
              href={href}
              aria-current={pathname === href ? 'page' : undefined}
              className="rounded px-3 py-2 text-sm hover:bg-black/5 aria-[current=page]:bg-black/10 dark:hover:bg-white/10 dark:aria-[current=page]:bg-white/15"
            >
              {label}
            </Link>
          ))}
        </nav>
      </aside>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
