import type { NextFunction, Request, Response } from 'express';

export function buildAllowedCorsOrigins(env: NodeJS.ProcessEnv = process.env): Set<string> {
  const raw = [env.CORS_ORIGINS, env.FRONTEND_URL]
    .filter(Boolean)
    .join(',');
  const origins = raw
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  return new Set(origins);
}

export function isCorsOriginAllowed(
  origin: string | undefined,
  allowedOrigins: Set<string>,
  nodeEnv: string | undefined = process.env.NODE_ENV,
): boolean {
  // Peticiones sin Origin (apps móviles nativas, health checks, server-to-server)
  if (!origin) return true;
  const normalized = origin.trim().replace(/\/+$/, '');
  if (allowedOrigins.has(normalized)) return true;
  if (nodeEnv !== 'production') {
    if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(normalized)) {
      return true;
    }
  }
  return false;
}

export function securityHeadersMiddleware(req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '0');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  // Cámara para vestidor AR y micrófono para reportes por voz; sin geolocalización.
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=()');
  if (process.env.NODE_ENV === 'production' || req.secure || req.headers['x-forwarded-proto'] === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
}

export interface RateLimitRule {
  name: string;
  pathPattern: RegExp;
  method?: string;
  maxRequests: number;
  windowMs: number;
}

export function createRateLimiterMiddleware(rules: RateLimitRule[]) {
  const buckets = new Map<string, number[]>();
  const MAX_BUCKETS = 10_000;

  return (req: Request, res: Response, next: NextFunction): void => {
    const reqPath = (req.path || req.url || '').split('?')[0];
    const reqMethod = (req.method || 'GET').toUpperCase();
    const matched = rules.find(
      (rule) =>
        rule.pathPattern.test(reqPath) &&
        (!rule.method || rule.method.toUpperCase() === reqMethod),
    );
    if (!matched) {
      next();
      return;
    }

    const now = Date.now();
    const ip =
      (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() ||
      req.ip ||
      req.socket?.remoteAddress ||
      'unknown';
    const key = `${matched.name}:${ip}`;
    const cutoff = now - matched.windowMs;
    const timestamps = (buckets.get(key) || []).filter((ts) => ts > cutoff);

    if (timestamps.length >= matched.maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((timestamps[0]! + matched.windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        statusCode: 429,
        message: 'Demasiadas solicitudes. Intenta nuevamente en unos segundos.',
      });
      return;
    }

    timestamps.push(now);
    buckets.set(key, timestamps);

    // Evita crecimiento ilimitado de memoria en procesos de larga duración
    if (buckets.size > MAX_BUCKETS) {
      for (const [bucketKey, vals] of buckets.entries()) {
        if (!vals.length || vals[vals.length - 1]! <= cutoff) {
          buckets.delete(bucketKey);
        }
      }
    }

    next();
  };
}
