'use client';

import Link from 'next/link';
import { useAuth } from './auth-provider';

// Every member's public pages are linked already (docs/CS425_Work_Order.pdf), so nobody needs to edit this file.
const LINKS = [
  ['/cars', 'Cars'], // Member 1
  ['/search', 'Search'], // Member 2
  ['/deals', 'Deals'], // Member 2
  ['/insurance/plans', 'Insurance'], // Member 5
  ['/reviews/top', 'Top rated'], // Member 6
  ['/fleet-health', 'Fleet health'], // Member 4
];

export function Nav() {
  const { user, loading, logout } = useAuth();

  return (
    <header className="border-b border-black/10 dark:border-white/15">
      <nav className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3">
        <Link href="/" className="mr-2 text-lg font-semibold">
          Car Rental
        </Link>
        {LINKS.map(([href, label]) => (
          <Link key={href} href={href} className="text-sm hover:underline">
            {label}
          </Link>
        ))}
        <div className="ml-auto flex items-center gap-3 text-sm">
          {loading ? null : user ? (
            <>
              <Link href="/dashboard" className="hover:underline">
                {user.name} ({user.role})
              </Link>
              <button
                className="rounded border border-current px-3 py-1"
                onClick={async () => {
                  await logout();
                  // Full page load: a soft push loses the race with the dashboard's "guests go to /login" redirect.
                  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
                  window.location.assign('/');
                }}
              >
                Log out
              </button>
            </>
          ) : (
            <>
              <Link href="/login" className="hover:underline">
                Log in
              </Link>
              <Link href="/signup" className="rounded bg-foreground px-3 py-1 text-background">
                Sign up
              </Link>
            </>
          )}
        </div>
      </nav>
    </header>
  );
}
