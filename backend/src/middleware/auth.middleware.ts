import { Response, NextFunction } from 'express';
import { Request } from 'express';
import { hashToken, verifyToken } from '../utils/jwt';
import { sendError } from '../utils/response';
import prisma from '../config/database';

export interface AuthRequest extends Request {
  user?: {
    userId: string;
    email: string;
    role: string;
  };
}

// Augment Express Request to match AuthRequest
declare global {
  namespace Express {
    interface Request {
      user?: {
        userId: string;
        email: string;
        role: string;
      };
    }
  }
}

export const authenticate = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    // 1. Extract token — from Authorization header OR from httpOnly cookie
    let token: string | undefined;

    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith('Bearer ')) {
      token = authHeader.slice(7);
    } else if (req.cookies?.access_token) {
      token = req.cookies.access_token;
    }

    if (!token) {
      return sendError(res, 'Unauthorized — no token provided', 401);
    }

    // 2. Verify JWT signature
    let payload: { userId: string; email: string };
    try {
      payload = verifyToken(token);
    } catch {
      return sendError(res, 'Unauthorized — invalid token', 401);
    }

    // Always validate the persisted session so logout, password changes, and
    // account deletion take effect across devices even if Redis eviction fails.
    const session = await prisma.session.findUnique({ where: { token: hashToken(token) } });

    if (!session || session.expiresAt < new Date()) {
      return sendError(res, 'Session expired or invalid', 401);
    }

    // 5. Fetch user role (not in JWT payload)
    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      select: { id: true, email: true, role: true },
    });

    if (!user) {
      return sendError(res, 'User not found', 401);
    }

    req.user = { userId: user.id, email: user.email, role: user.role };
    return next();
  } catch (error) {
    // Preserve infrastructure failures as server errors instead of turning them
    // into a false session revocation on the client.
    return next(error);
  }
};

export const authorize = (roles: string[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return sendError(res, 'Forbidden — insufficient permissions', 403);
    }
    return next();
  };
};
