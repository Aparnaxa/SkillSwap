import { config } from '../config.js';

/**
 * Apply baseline HTTP security headers for API and SPA responses.
 */
export function applySecurityHeaders(res, { isApi = false } = {}) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

  if (!isApi) {
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"
    );
  }
}

export function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'local';
}

/**
 * Fixed-window in-memory rate limiter for sensitive auth endpoints.
 */
export class RateLimiter {
  constructor({
    windowMs = config.authRateLimitWindowMs,
    max = config.authRateLimitMax
  } = {}) {
    this.windowMs = windowMs;
    this.max = max;
    this.hits = new Map();
  }

  check(key) {
    const now = Date.now();
    const record = this.hits.get(key);
    if (!record || now >= record.resetAt) {
      const next = { count: 1, resetAt: now + this.windowMs };
      this.hits.set(key, next);
      return { allowed: true, remaining: Math.max(0, this.max - 1), retryAfterSeconds: 0 };
    }

    record.count += 1;
    if (record.count > this.max) {
      const retryAfterSeconds = Math.max(1, Math.ceil((record.resetAt - now) / 1000));
      return { allowed: false, remaining: 0, retryAfterSeconds };
    }

    return {
      allowed: true,
      remaining: Math.max(0, this.max - record.count),
      retryAfterSeconds: 0
    };
  }

  reset() {
    this.hits.clear();
  }
}
