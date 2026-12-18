import { describe, expect, it, vi } from 'vitest';
import {
  buildAllowedCorsOrigins,
  createRateLimiterMiddleware,
  isCorsOriginAllowed,
  securityHeadersMiddleware,
} from './http-hardening.js';

describe('http-hardening (SEC-05, SEC-06, SEC-14)', () => {
  it('enforces CORS allowlist in production and permits localhost only outside production', () => {
    const allowed = buildAllowedCorsOrigins({
      CORS_ORIGINS: 'https://dressly.azurestaticapps.net/, https://admin.dressly.bo',
      FRONTEND_URL: 'https://app.dressly.bo',
    } as NodeJS.ProcessEnv);

    expect(isCorsOriginAllowed(undefined, allowed, 'production')).toBe(true);
    expect(isCorsOriginAllowed('https://dressly.azurestaticapps.net', allowed, 'production')).toBe(true);
    expect(isCorsOriginAllowed('https://app.dressly.bo', allowed, 'production')).toBe(true);
    expect(isCorsOriginAllowed('https://evil.example.com', allowed, 'production')).toBe(false);
    expect(isCorsOriginAllowed('http://localhost:5173', allowed, 'production')).toBe(false);
    expect(isCorsOriginAllowed('http://localhost:5173', allowed, 'development')).toBe(true);
  });

  it('sets defensive HTTP security headers', () => {
    const headers = new Map<string, string>();
    const req = { secure: true, headers: {} } as any;
    const res = {
      setHeader: (k: string, v: string) => headers.set(k.toLowerCase(), v),
    } as any;
    const next = vi.fn();

    securityHeadersMiddleware(req, res, next);

    expect(headers.get('x-content-type-options')).toBe('nosniff');
    expect(headers.get('x-frame-options')).toBe('DENY');
    expect(headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
    expect(headers.get('strict-transport-security')).toContain('max-age=');
    expect(next).toHaveBeenCalledOnce();
  });

  it('rate-limits repeated requests to sensitive paths', () => {
    const middleware = createRateLimiterMiddleware([
      { name: 'login', pathPattern: /^\/auth\/login$/, method: 'POST', maxRequests: 2, windowMs: 60_000 },
    ]);

    const makeReq = () => ({ path: '/auth/login', method: 'POST', headers: {}, ip: '1.2.3.4' }) as any;
    const makeRes = () => {
      const res: any = { statusCode: 200, headers: {} as Record<string, string> };
      res.setHeader = (k: string, v: string) => { res.headers[k] = v; };
      res.status = (code: number) => { res.statusCode = code; return res; };
      res.json = vi.fn((body: any) => { res.body = body; return res; });
      return res;
    };

    const next = vi.fn();
    middleware(makeReq(), makeRes(), next);
    middleware(makeReq(), makeRes(), next);
    const blockedRes = makeRes();
    middleware(makeReq(), blockedRes, next);

    expect(next).toHaveBeenCalledTimes(2);
    expect(blockedRes.statusCode).toBe(429);
    expect(blockedRes.headers['Retry-After']).toBeDefined();
  });
});
