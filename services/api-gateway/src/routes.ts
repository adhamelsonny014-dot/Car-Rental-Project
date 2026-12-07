import { Role } from '@app/common';

/**
 * THE routing table (docs/contracts.md). /api/<prefix>/... goes to <service>/<prefix>/... (the /api part is dropped).
 * Each service URL comes from its env var (set on Render); the local port is the fallback.
 */
export interface ServiceRoute {
  name: string;
  prefixes: string[];
  urlEnv: string;
  port: number;
}

export const SERVICES: ServiceRoute[] = [
  { name: 'auth', prefixes: ['auth', 'users'], urlEnv: 'AUTH_SERVICE_URL', port: 3001 },
  { name: 'fleet', prefixes: ['vehicles'], urlEnv: 'FLEET_SERVICE_URL', port: 3002 },
  { name: 'branches', prefixes: ['branches'], urlEnv: 'BRANCHES_SERVICE_URL', port: 3003 },
  { name: 'booking', prefixes: ['bookings'], urlEnv: 'BOOKING_SERVICE_URL', port: 3004 },
  { name: 'pricing', prefixes: ['pricing'], urlEnv: 'PRICING_SERVICE_URL', port: 3005 },
  { name: 'payments', prefixes: ['payments', 'webhooks'], urlEnv: 'PAYMENTS_SERVICE_URL', port: 3006 },
  { name: 'invoices', prefixes: ['invoices'], urlEnv: 'INVOICES_SERVICE_URL', port: 3007 },
  { name: 'maintenance', prefixes: ['maintenance'], urlEnv: 'MAINTENANCE_SERVICE_URL', port: 3008 },
  { name: 'telemetry', prefixes: ['telemetry'], urlEnv: 'TELEMETRY_SERVICE_URL', port: 3009 },
  { name: 'insurance', prefixes: ['insurance'], urlEnv: 'INSURANCE_SERVICE_URL', port: 3010 },
  { name: 'claims', prefixes: ['claims'], urlEnv: 'CLAIMS_SERVICE_URL', port: 3011 },
  { name: 'reviews', prefixes: ['reviews'], urlEnv: 'REVIEWS_SERVICE_URL', port: 3012 },
  { name: 'loyalty', prefixes: ['loyalty'], urlEnv: 'LOYALTY_SERVICE_URL', port: 3013 },
];

export const serviceUrl = (s: ServiceRoute) => process.env[s.urlEnv] ?? `http://localhost:${s.port}`;

/** Path part of a URL, without the query string. */
export const pathOf = (url: string) => url.split('?')[0];

export function findService(url: string) {
  const prefix = pathOf(url).split('/')[2]; // /api/<prefix>/...
  return SERVICES.find((s) => s.prefixes.includes(prefix));
}

/**
 * Routes that work without a token. A valid token there is still read, so services know who the guest is if logged in.
 * Catalog GETs are public so Next.js can build SSG / ISR pages (no user at build time). Members: edit as you need.
 */
export const PUBLIC_ROUTES: [method: string, path: RegExp][] = [
  ['POST', /^\/api\/auth\/(signup|login|refresh|logout)$/],
  ['GET', /^\/api\/[^/]+\/health$/],
  ['POST', /^\/api\/webhooks\//], // payment provider callbacks: Payments verifies the signature
  ['GET', /^\/api\/(vehicles|branches|pricing|insurance|reviews)(\/|$)/],
  ['GET', /^\/api\/invoices\/tax-rates$/], // Member 3's ISR page
  ['GET', /^\/api\/maintenance\/public(\/|$)/], // Member 4's public pages
];

/** First matching rule wins. Paths not listed: any logged-in user (services do finer checks). */
export const ROLE_RULES: { path: RegExp; roles: Role[] }[] = [
  { path: /^\/api\/users(\/|$)/, roles: [Role.ADMIN] },
  // e.g. { path: /^\/api\/maintenance(\/|$)/, roles: [Role.STAFF, Role.ADMIN] }
];

export const isPublic = (method: string, url: string) => PUBLIC_ROUTES.some(([m, re]) => m === method && re.test(pathOf(url)));

/** Only login/signup count toward AUTH_RATE_LIMIT_PER_MINUTE (brute-force protection). Polling is never limited. */
export const isRateLimited = (url: string) => /^\/api\/auth\/(login|signup)$/.test(pathOf(url));
