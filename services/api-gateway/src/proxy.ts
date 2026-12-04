import { INTERNAL_SECRET_HEADER } from '@app/common';
import { createProxyMiddleware } from 'http-proxy-middleware';
import { findService, serviceUrl } from './routes';

/** /api/<prefix>/rest -> /<prefix>/rest, /api/<prefix>/health -> /health, and the ?token= is never forwarded. */
export function rewritePath(url: string) {
  const u = new URL(url, 'http://x');
  u.searchParams.delete('token');
  const path = u.pathname.replace(/^\/api/, '');
  return (/^\/[^/]+\/health$/.test(path) ? '/health' : path) + u.search;
}

const setSecret = (proxyReq: { setHeader(k: string, v: string): void }) =>
  proxyReq.setHeader(INTERNAL_SECRET_HEADER, process.env.INTERNAL_SECRET ?? '');

/**
 * One streaming reverse proxy for everything: JSON, file uploads, webhooks (raw body untouched),
 * SSE (streamed as it arrives) and WebSockets (ws: true). No body parser runs before it.
 */
export const proxy = createProxyMiddleware({
  target: 'http://unused', // chosen per request by `router`
  router: (req) => serviceUrl(findService(req.url!)!),
  pathRewrite: (path) => rewritePath(path),
  changeOrigin: true,
  ws: true,
  // Idle time before the gateway gives up. Long polls must answer within it (hold <= 25 s); SSE streams send a
  // heartbeat comment at least every 20 s.
  proxyTimeout: 60_000,
  on: {
    proxyReq: setSecret,
    proxyReqWs: setSecret,
    error: (err, _req, res: any) => {
      if (typeof res.writeHead !== 'function') return res.destroy?.(); // a WebSocket socket
      if (!res.headersSent) res.writeHead(502, { 'content-type': 'application/json' });
      res.end(JSON.stringify({
        success: false,
        error: { code: 'BAD_GATEWAY', message: `Service unavailable: ${err.message || (err as any).code}` },
        timestamp: new Date().toISOString(),
      }));
    },
  },
});
