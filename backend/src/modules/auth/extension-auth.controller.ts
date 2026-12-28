import { Response, NextFunction } from 'express';
import { AuthRequest } from '../../middleware/auth.middleware';
import { sendSuccess, sendError } from '../../utils/response';
import prisma from '../../config/database';
import crypto from 'crypto';
import { hashToken } from '../../utils/jwt';
import { recordAuditEvent } from '../../services/audit.service';

/**
 * POST /api/auth/extension-token
 * Generate a token for the Chrome Extension (requires authenticated session).
 */
export const generateExtensionToken = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const userId = req.user!.userId;

    const name = req.body.name || 'Chrome Extension';

    // Generate a secure random token and store its SHA-256 hash at rest
    const token = crypto.randomBytes(48).toString('hex');
    const tokenHash = hashToken(token);

    // Create new token — expires in 90 days
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 90);

    const created = await prisma.extensionToken.create({
      data: {
        userId,
        token: tokenHash,
        name,
        expiresAt,
      },
      select: { id: true, name: true, expiresAt: true },
    });

    await recordAuditEvent({
      userId,
      action: 'auth.extension_token_created',
      resourceType: 'extension_token',
      resourceId: created.id,
      metadata: { name: created.name, expiresAt: created.expiresAt.toISOString() },
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });

    return sendSuccess(
      res,
      { id: created.id, name: created.name, token, expiresAt: expiresAt.toISOString() },
      'Extension token generated'
    );
  } catch (err) {
    next(err);
  }
};

/**
 * POST /api/auth/extension-verify
 * Verify an extension token (used by extension to check if connected).
 */
export const verifyExtensionToken = async (
  req: AuthRequest & { body: { token: string } },
  res: Response,
  next: NextFunction
) => {
  try {
    const { token } = req.body;
    if (!token) {
      return sendError(res, 'Token is required', 400);
    }

    const tokenHash = hashToken(token);
    const record = await prisma.extensionToken.findFirst({
      where: {
        OR: [{ token: tokenHash }, { token }],
      },
      include: {
        user: {
          select: { id: true, email: true, role: true },
        },
      },
    });

    if (!record || record.expiresAt < new Date()) {
      return sendError(res, 'Invalid or expired token', 401);
    }

    // Update last used
    await prisma.extensionToken.update({
      where: { id: record.id },
      data: { lastUsed: new Date() },
    });

    return sendSuccess(res, {
      userId: record.user.id,
      email: record.user.email,
    }, 'Token verified');
  } catch (err) {
    next(err);
  }
};

/**
 * DELETE /api/auth/extension-token
 * Revoke extension token (disconnect extension).
 */
export const revokeExtensionToken = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const userId = req.user!.userId;
    const result = await prisma.extensionToken.deleteMany({ where: { userId } });
    await recordAuditEvent({
      userId,
      action: 'auth.extension_tokens_revoked_all',
      resourceType: 'extension_token',
      metadata: { revokedCount: result.count },
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });
    return sendSuccess(res, null, 'Extension disconnected');
  } catch (err) {
    next(err);
  }
};

/**
 * GET /api/auth/extension-status
 * Check if user has an active extension connection.
 */
export const getExtensionStatus = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const userId = req.user!.userId;
    const tokens = await prisma.extensionToken.findMany({
      where: { userId, expiresAt: { gt: new Date() } },
      select: { id: true, name: true, lastUsed: true, expiresAt: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    });

    return sendSuccess(res, {
      connected: tokens.length > 0,
      tokens,
    });
  } catch (err) {
    next(err);
  }
};

/**
 * DELETE /api/auth/extension-token/:id
 * Revoke a specific extension token.
 */
export const revokeSpecificExtensionToken = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const userId = req.user!.userId;
    const tokenId = req.params.id;
    const result = await prisma.extensionToken.deleteMany({ where: { userId, id: String(tokenId) } });
    if (result.count > 0) {
      await recordAuditEvent({
        userId,
        action: 'auth.extension_token_revoked',
        resourceType: 'extension_token',
        resourceId: String(tokenId),
        ip: req.ip,
        userAgent: req.headers['user-agent'],
      });
    }
    return sendSuccess(res, null, 'Extension disconnected');
  } catch (err) {
    next(err);
  }
};

/**
 * PATCH /api/auth/extension-token/:id
 * Rename a specific extension token.
 */
export const renameExtensionToken = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const userId = req.user!.userId;
    const tokenId = req.params.id;
    const { name } = req.body;
    
    if (!name || typeof name !== 'string') {
      return res.status(400).json({ success: false, message: 'Name is required' });
    }

    const token = await prisma.extensionToken.updateMany({ 
      where: { userId, id: String(tokenId) },
      data: { name: name.trim() }
    });
    
    if (token.count === 0) {
       return res.status(404).json({ success: false, message: 'Token not found' });
    }
    
    return sendSuccess(res, null, 'Extension renamed');
  } catch (err) {
    next(err);
  }
};
