import { HttpException } from '@nestjs/common';
import { CurrentUserData, INTERNAL_SECRET_HEADER, USER_ID_HEADER, USER_ROLE_HEADER } from './roles';

/**
 * Service-to-service REST call: adds the internal secret (and the user, if given), unwraps `data`,
 * and rethrows the other service's error with the same status and message.
 *   const car = await internalRequest<Car>('GET', `${process.env.FLEET_SERVICE_URL}/vehicles/${id}`);
 */
export async function internalRequest<T = unknown>(
  method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
  url: string,
  opts: { body?: unknown; user?: CurrentUserData; timeoutMs?: number } = {},
): Promise<T> {
  const headers: Record<string, string> = { 'content-type': 'application/json', [INTERNAL_SECRET_HEADER]: process.env.INTERNAL_SECRET ?? '' };
  if (opts.user) Object.assign(headers, { [USER_ID_HEADER]: opts.user.userId, [USER_ROLE_HEADER]: opts.user.role });
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      signal: AbortSignal.timeout(opts.timeoutMs ?? 5000),
    });
  } catch {
    throw new HttpException({ code: 'SERVICE_UNAVAILABLE', message: `Cannot reach ${new URL(url).host}` }, 503);
  }
  const json: any = await res.json().catch(() => null);
  if (!res.ok) {
    throw new HttpException({ code: json?.error?.code ?? 'UPSTREAM_ERROR', message: json?.error?.message ?? res.statusText }, res.status);
  }
  return (json?.data ?? json) as T;
}
