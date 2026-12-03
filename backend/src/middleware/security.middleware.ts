import crypto from 'crypto';
import { Request, Response, NextFunction } from 'express';
import { env } from '../config/env';
import { sendError } from '../utils/response';
import { recordAuditEvent } from '../services/audit.service';

function addNormalizedOrigins(origins: Set<string>, rawValue: string | undefined) {
  if (!rawValue) return;
  for (const part of rawValue.split(',')) {
    const cleaned = part.trim().replace(/^['"]|['"]$/g, '').replace(/\/+$/, '');
    if (!cleaned) continue;
    try {
      origins.add(new URL(cleaned).origin);
    } catch {
      origins.add(cleaned);
    }
  }
}

export function getAllowedFrontendOrigins(): string[] {
  const origins = new Set<string>([
    // Primary production Vercel frontend origin (exact match only)
    'https://my-planner-frontend.vercel.app',
  ]);

  addNormalizedOrigins(origins, env.FRONTEND_URL);
  addNormalizedOrigins(origins, env.CORS_ORIGINS);

  if (env.NODE_ENV !== 'production') {
    origins.add('http://localhost:5173');
    origins.add('http://localhost:5174');
    origins.add('http://localhost:3000');
    origins.add('http://127.0.0.1:5173');
    origins.add('http://127.0.0.1:3000');
  }

  return Array.from(origins);
}

export function isAllowedCorsOrigin(origin: string | undefined): boolean {
  if (!origin) return true; // non-browser / server-to-server / same-origin

  const allowed = getAllowedFrontendOrigins();
  if (allowed.includes(origin)) return true;

  // In non-production, allow any localhost port for Vite dev fallback
  if (
    env.NODE_ENV !== 'production' &&
    /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
  ) {
    return true;
  }

  // Allow Chrome Extension origins (API calls use X-Extension-Token; CSRF guard blocks cookies from extensions)
  if (origin.startsWith('chrome-extension://')) {
    return true;
  }

  return false;
}

export const requestCorrelation = (req: Request, res: Response, next: NextFunction) => {
  const incoming = req.headers['x-request-id'];
  const requestId =
    typeof incoming === 'string' && /^[a-zA-Z0-9_-]{8,64}$/.test(incoming)
      ? incoming
      : crypto.randomUUID();
  res.setHeader('X-Request-Id', requestId);
  (req as Request & { requestId?: string }).requestId = requestId;
  next();
};

/**
 * CSRF & Origin verification for cookie-authenticated state-changing requests.
 * Protects production deployments using SameSite=None cookies across frontend/backend origins.
 */
export const csrfOriginGuard = (req: Request, res: Response, next: NextFunction) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return next();
  }

  // Extension token or explicit Bearer header requests are not vulnerable to ambient cookie CSRF
  if (req.headers['x-extension-token'] || req.headers.authorization?.startsWith('Bearer ')) {
    return next();
  }

  // Only enforce Origin check when an auth cookie is present on the request
  if (!req.cookies?.access_token) {
    return next();
  }

  const originHeader = req.headers.origin;
  const refererHeader = req.headers.referer;

  let requestOrigin: string | null = null;
  if (typeof originHeader === 'string' && originHeader) {
    requestOrigin = originHeader;
  } else if (typeof refererHeader === 'string' && refererHeader) {
    try {
      requestOrigin = new URL(refererHeader).origin;
    } catch {
      requestOrigin = null;
    }
  }

  const allowedFrontend = getAllowedFrontendOrigins();
  const isDevLocalhost =
    env.NODE_ENV !== 'production' &&
    requestOrigin !== null &&
    /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(requestOrigin);

  // Reject chrome-extension:// or unknown origins attempting to ride ambient cookies
  if (!requestOrigin || (!allowedFrontend.includes(requestOrigin) && !isDevLocalhost)) {
    if (req.user?.userId) {
      void recordAuditEvent({
        userId: req.user.userId,
        action: 'security.csrf_origin_blocked',
        resourceType: 'request',
        status: 'DENIED',
        metadata: { method: req.method, path: req.originalUrl, origin: requestOrigin },
        ip: req.ip,
        userAgent: req.headers['user-agent'],
      });
    }
    return sendError(res, 'Forbidden — cross-origin request rejected by CSRF protection', 403);
  }

  return next();
};
