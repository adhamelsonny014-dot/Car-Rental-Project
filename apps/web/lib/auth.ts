/**
 * Token storage and refresh (browser only). Pages use useAuth() from components/auth-provider.tsx instead.
 *
 * SSE / WebSocket need the token in the URL (browsers can't set headers there):
 *   const token = await getFreshAccessToken();
 *   new EventSource(`${GATEWAY}/api/bookings/${id}/status?token=${token}`);
 */
import { GATEWAY } from './api';

export type Role = 'customer' | 'staff' | 'admin';
export interface User { id: string; email: string; name: string; role: Role; status: 'active' | 'disabled' }
interface Tokens { accessToken: string; refreshToken: string }

// shortcut: localStorage is readable by any script on the page (XSS); move the refresh token to an httpOnly cookie if this goes beyond the course.
const ACCESS = 'accessToken';
const REFRESH = 'refreshToken';

export const getAccessToken = () => (typeof window === 'undefined' ? null : localStorage.getItem(ACCESS));
const getRefreshToken = () => (typeof window === 'undefined' ? null : localStorage.getItem(REFRESH));

export function saveTokens(t: Tokens) {
  localStorage.setItem(ACCESS, t.accessToken);
  localStorage.setItem(REFRESH, t.refreshToken);
}

export function clearTokens() {
  localStorage.removeItem(ACCESS);
  localStorage.removeItem(REFRESH);
}

let refreshing: Promise<boolean> | null = null;

/**
 * Swaps the refresh token for new tokens. One refresh at a time: the server treats a reused refresh token as stolen
 * and logs the user out everywhere, so parallel 401s must share this single call.
 */
export function refreshTokens(): Promise<boolean> {
  refreshing ??= (async () => {
    const refreshToken = getRefreshToken();
    if (!refreshToken) return false;
    try {
      const res = await fetch(`${GATEWAY}/api/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      if (!res.ok) {
        if (res.status === 401) clearTokens(); // expired or revoked: log in again
        return false;
      }
      saveTokens((await res.json()).data);
      return true;
    } catch {
      return false; // network error: keep the tokens, try again later
    }
  })().finally(() => (refreshing = null));
  return refreshing;
}

/** The access token, refreshed first if it expires within 30 s. For SSE / WebSocket URLs. */
export async function getFreshAccessToken() {
  const token = getAccessToken();
  if (!token) return null;
  try {
    const { exp } = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    if (exp * 1000 - Date.now() > 30_000) return token;
  } catch {}
  return (await refreshTokens()) ? getAccessToken() : null;
}
