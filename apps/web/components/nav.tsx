'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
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

// Brand mark styled like an Egyptian licence plate: blue band on top, plate characters below.
export function PlateMark() {
  return (
    <span
      aria-hidden
      className="inline-flex h-7 w-10 flex-col overflow-hidden rounded-[5px] border border-foreground/70 bg-white text-[#16181d]"
    >
      <span className="h-2 bg-accent" />
      <span className="flex flex-1 items-center justify-center font-mono text-[10px] font-bold leading-none">CR</span>
    </span>
  );
}

export function Nav() {
  const { user, loading, logout } = useAuth();
  const path = usePathname();

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-background/80 backdrop-blur-md">
      <nav className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-1 gap-y-2 px-4 py-2.5">
        <Link href="/" className="mr-4 flex items-center gap-2.5 font-semibold tracking-tight">
          <PlateMark />
          Car Rental
        </Link>
        {LINKS.map(([href, label]) => {
          const active = path === href || path.startsWith(href + '/');
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? 'page' : undefined}
              className={`rounded-md px-2.5 py-1.5 text-sm transition-colors ${
                active
                  ? 'bg-foreground/[0.06] font-medium text-accent-text'
                  : 'text-muted hover:bg-foreground/[0.05] hover:text-foreground'
              }`}
            >
              {label}
            </Link>
          );
        })}
        <div className="ml-auto flex items-center gap-2 text-sm">
          {loading ? null : user ? (
            <>
              <Link
                href="/dashboard"
                aria-current={path.startsWith('/dashboard') ? 'page' : undefined}
                className="flex items-center gap-2 rounded-md px-2.5 py-1.5 hover:bg-foreground/[0.05]"
              >
                <span
                  aria-hidden
                  className="flex h-6 w-6 items-center justify-center rounded-full bg-accent text-xs font-semibold text-white"
                >
                  {user.name.charAt(0).toUpperCase()}
                </span>
                <span>{user.name}</span>
                <span className="rounded-full border border-line px-1.5 py-px text-xs text-muted">{user.role}</span>
              </Link>
              <button
                className="rounded-md border border-line px-3 py-1.5 transition-colors hover:bg-foreground/[0.05]"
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
              <Link
                href="/login"
                className="rounded-md px-3 py-1.5 text-muted hover:bg-foreground/[0.05] hover:text-foreground"
              >
                Log in
              </Link>
              <Link href="/signup" className="rounded-md bg-accent px-3 py-1.5 font-medium text-white shadow-sm hover:opacity-90">
                Sign up
              </Link>
            </>
          )}
        </div>
      </nav>
    </header>
  );
}
