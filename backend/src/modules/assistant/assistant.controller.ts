import { Response, NextFunction } from 'express';
import { z } from 'zod';
import { AuthRequest } from '../../middleware/auth.middleware';
import { sendError, sendSuccess } from '../../utils/response';
import * as service from './assistant.service';
import { ASSISTANT_TOOLS } from './assistant.registry';

const SendMessageSchema = z.object({
  idempotencyKey: z.string().min(16).max(128).optional(),
  conversationId: z.string().max(64).optional(),
  content: z.string().trim().min(1, 'Message is required').max(4000),
  inputMode: z.enum(['TEXT', 'VOICE']).optional().default('TEXT'),
});

const ResolveActionSchema = z.object({
  decision: z.enum(['CONFIRM', 'REJECT']),
});

export const listTools = async (_req: AuthRequest, res: Response) => {
  const tools = Object.values(ASSISTANT_TOOLS).map((t) => ({
    name: t.name,
    description: t.description,
    riskLevel: t.riskLevel,
    requiresConfirmation: t.requiresConfirmation,
  }));
  return sendSuccess(res, tools);
};

export const listConversations = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const data = await service.listConversations(req.user!.userId);
    return sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
};

export const getConversation = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const data = await service.getConversation(req.user!.userId, String(req.params.id));
    return sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
};

export const deleteConversation = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    await service.deleteConversation(req.user!.userId, String(req.params.id));
    return sendSuccess(res, null, 'Conversation deleted');
  } catch (err) {
    next(err);
  }
};

export const sendMessage = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = SendMessageSchema.safeParse(req.body);
    if (!parsed.success) {
      return sendError(res, 'Invalid message payload', 400);
    }

    const result = await service.sendAssistantMessage({
      userId: req.user!.userId,
      conversationId: parsed.data.conversationId,
      content: parsed.data.content,
      idempotencyKey: parsed.data.idempotencyKey,
      inputMode: parsed.data.inputMode,
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });
    return sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
};

export const resolveAction = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = ResolveActionSchema.safeParse(req.body);
    if (!parsed.success) {
      return sendError(res, 'Decision must be CONFIRM or REJECT', 400);
    }

    const result = await service.resolvePendingAction({
      userId: req.user!.userId,
      actionId: String(req.params.actionId),
      decision: parsed.data.decision,
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });
    return sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
};

export const listActions = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const data = await service.listAssistantAuditActions(req.user!.userId);
    return sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
};
