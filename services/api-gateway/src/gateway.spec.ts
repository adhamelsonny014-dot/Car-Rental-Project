import { Role } from '@app/common';
import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { sign } from 'jsonwebtoken';
import { JwtAuthGuard, RolesGuard } from './guards';
import { rewritePath } from './proxy';
import { isPublic, isRateLimited } from './routes';

process.env.JWT_ACCESS_SECRET = 'test-secret';
const ctx = (req: any): any => ({ switchToHttp: () => ({ getRequest: () => req }) });
const token = (p: object, secret = 'test-secret', opts = {}) => sign(p, secret, opts);
const req = (method: string, url: string, headers: Record<string, string> = {}) => ({ method, url, headers });

describe('JwtAuthGuard', () => {
  const guard = new JwtAuthGuard();

  it('strips spoofed identity headers on every request', () => {
    const r = req('POST', '/api/auth/login', { 'x-user-id': 'hacker', 'x-user-role': 'admin', 'x-internal-secret': 'x' });
    expect(guard.canActivate(ctx(r))).toBe(true);
    expect(r.headers).toEqual({});
  });

  it('rejects missing, forged, expired and unknown-role tokens on protected routes', () => {
    expect(() => guard.canActivate(ctx(req('GET', '/api/bookings')))).toThrow(UnauthorizedException);
    for (const t of [
      token({ sub: 'u1', role: 'customer' }, 'wrong'),
      token({ sub: 'u1', role: 'customer' }, 'test-secret', { expiresIn: -10 }),
      token({ sub: 'u1', role: 'superuser' }),
    ]) {
      expect(() => guard.canActivate(ctx(req('GET', '/api/bookings', { authorization: `Bearer ${t}` })))).toThrow(UnauthorizedException);
    }
  });

  it('replaces the token with verified headers', () => {
    const r: any = req('GET', '/api/bookings', { authorization: `Bearer ${token({ sub: 'u1', role: 'staff' })}`, 'x-user-id': 'fake' });
    guard.canActivate(ctx(r));
    expect(r.headers).toEqual({ 'x-user-id': 'u1', 'x-user-role': 'staff' });
  });

  it('accepts ?token= only for SSE streams', () => {
    const t = token({ sub: 'u1', role: 'customer' });
    expect(() => guard.canActivate(ctx(req('GET', `/api/bookings?token=${t}`)))).toThrow(UnauthorizedException);
    const sse: any = req('GET', `/api/bookings/1/status?token=${t}`, { accept: 'text/event-stream' });
    expect(guard.canActivate(ctx(sse))).toBe(true);
    expect(sse.headers['x-user-id']).toBe('u1');
  });

  it('lets guests and logged-in users through public catalog routes', () => {
    expect(guard.canActivate(ctx(req('GET', '/api/vehicles/42')))).toBe(true);
    const r: any = req('GET', '/api/vehicles', { authorization: `Bearer ${token({ sub: 'u1', role: 'customer' })}` });
    guard.canActivate(ctx(r));
    expect(r.headers['x-user-id']).toBe('u1');
  });
});

describe('RolesGuard', () => {
  const guard = new RolesGuard();
  it('keeps /api/users admin-only', () => {
    expect(guard.canActivate(ctx({ url: '/api/users?page=1', user: { role: Role.ADMIN } }))).toBe(true);
    expect(() => guard.canActivate(ctx({ url: '/api/users', user: { role: Role.STAFF } }))).toThrow(ForbiddenException);
  });
});

describe('routing helpers', () => {
  it('rewrites paths and never forwards the token', () => {
    expect(rewritePath('/api/vehicles/7?x=1&token=abc')).toBe('/vehicles/7?x=1');
    expect(rewritePath('/api/vehicles/health')).toBe('/health');
    expect(rewritePath('/api/webhooks/payments')).toBe('/webhooks/payments');
  });
  it('public routes and rate limits', () => {
    expect(isPublic('POST', '/api/webhooks/payments')).toBe(true);
    expect(isPublic('POST', '/api/vehicles')).toBe(false);
    expect(isPublic('GET', '/api/invoices/tax-rates')).toBe(true);
    expect(isPublic('GET', '/api/invoices/123')).toBe(false);
    expect(isPublic('GET', '/api/maintenance/public/fleet-health?x=1')).toBe(true);
    expect(isPublic('GET', '/api/maintenance/publicity')).toBe(false);
    expect(isPublic('POST', '/api/maintenance/public/x')).toBe(false);
    expect(isRateLimited('/api/auth/login')).toBe(true);
    expect(isRateLimited('/api/auth/refresh')).toBe(false);
  });
});

describe('unknown routes', () => {
  it('answer 404 before any login check', () => {
    expect(() => new JwtAuthGuard().canActivate(ctx(req('GET', '/api/nothing')))).toThrow('No service for /api/nothing');
  });
});
