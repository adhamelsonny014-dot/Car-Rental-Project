import { INTERNAL_SECRET_HEADER, JwtPayload, Role, USER_ID_HEADER, USER_ROLE_HEADER } from '@app/common';
import { IncomingMessage } from 'http';
import { verify } from 'jsonwebtoken';
import { pathOf, ROLE_RULES } from './routes';

/**
 * The token: `Authorization: Bearer ...`, or `?token=...` for the two cases where browsers cannot send headers:
 * EventSource (SSE) and WebSocket handshakes. Kept out of other URLs so tokens don't land in logs.
 */
export function tokenOf(req: IncomingMessage): string | null {
  const auth = req.headers.authorization;
  if (typeof auth === 'string' && auth.startsWith('Bearer ')) return auth.slice(7);
  const streaming = req.headers.upgrade?.toLowerCase() === 'websocket' || String(req.headers.accept).includes('text/event-stream');
  return streaming ? new URL(req.url!, 'http://x').searchParams.get('token') : null;
}

export function verifyToken(token: string): JwtPayload | null {
  try {
    const p = verify(token, process.env.JWT_ACCESS_SECRET!, { algorithms: ['HS256'] }) as JwtPayload;
    return typeof p.sub === 'string' && Object.values(Role).includes(p.role) ? p : null;
  } catch {
    return null;
  }
}

/**
 * Removes every identity header the client sent (so nobody can fake x-user-id), then sets the verified one.
 * Returns the user, `null` for a guest, or 'invalid' for a bad / expired token.
 */
export function identify(req: IncomingMessage): JwtPayload | null | 'invalid' {
  const token = tokenOf(req);
  for (const h of [USER_ID_HEADER, USER_ROLE_HEADER, INTERNAL_SECRET_HEADER, 'authorization']) delete req.headers[h];
  if (!token) return null;
  const user = verifyToken(token);
  if (!user) return 'invalid';
  req.headers[USER_ID_HEADER] = user.sub;
  req.headers[USER_ROLE_HEADER] = user.role;
  return user;
}

/** Roles allowed on this path, or undefined when any logged-in user may call it. */
export const rolesFor = (url: string) => ROLE_RULES.find((r) => r.path.test(pathOf(url)))?.roles;
