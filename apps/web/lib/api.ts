/**
 * Every call to the backend goes through here, to the API gateway.
 *
 *   Server components (SSG / ISR / SSR), public routes only:
 *     const cars = await api<Car[]>('/api/vehicles', { next: { revalidate: 60 } });
 *   Client components ('use client'), logged-in routes:
 *     const bookings = await api<Booking[]>('/api/bookings/mine');
 *     await api('/api/claims', { method: 'POST', body: { bookingId, description } });
 *   Paginated lists ({ data, meta }):
 *     const { data, meta } = await apiPage<Car>('/api/vehicles?page=2&limit=20');
 *
 * In the browser it adds the access token and, on a 401, refreshes it once and retries.
 * Errors throw ApiError with the gateway's { code, message } (show error.message to the user).
 */
import { getAccessToken, refreshTokens } from './auth';

export const GATEWAY = process.env.NEXT_PUBLIC_GATEWAY_URL ?? 'http://localhost:8080';

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: unknown) {
    super(message);
  }
}

export interface PageMeta { page: number; limit: number; total: number; totalPages: number }

type Options = Omit<RequestInit, 'body'> & { body?: unknown };

async function request(path: string, opts: Options = {}) {
  const send = (token: string | null) => {
    const headers = new Headers(opts.headers);
    if (opts.body !== undefined) headers.set('Content-Type', 'application/json');
    if (token) headers.set('Authorization', `Bearer ${token}`);
    return fetch(GATEWAY + path, { ...opts, headers, body: opts.body === undefined ? undefined : JSON.stringify(opts.body) });
  };

  const inBrowser = typeof window !== 'undefined';
  const token = inBrowser ? getAccessToken() : null;
  let res = await send(token);
  if (res.status === 401 && token && (await refreshTokens())) res = await send(getAccessToken());

  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.success) {
    const err = body?.error ?? {};
    throw new ApiError(res.status, err.code ?? 'HTTP_' + res.status, err.message ?? res.statusText ?? 'Request failed', err.details);
  }
  return body as { data: unknown; meta?: PageMeta };
}

export async function api<T = unknown>(path: string, opts?: Options): Promise<T> {
  return (await request(path, opts)).data as T;
}

export async function apiPage<T>(path: string, opts?: Options): Promise<{ data: T[]; meta: PageMeta }> {
  const body = await request(path, opts);
  return { data: body.data as T[], meta: body.meta as PageMeta };
}
