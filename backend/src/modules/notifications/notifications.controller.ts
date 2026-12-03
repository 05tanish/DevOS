import { Response, NextFunction } from 'express';
import { AuthRequest } from '../../middleware/auth.middleware';
import { sendCreated, sendError, sendSuccess } from '../../utils/response';
import {
  PushSubscriptionSchema,
  SnoozeSchema,
  UpdateNotificationSettingsSchema,
} from './notifications.schema';
import * as service from './notifications.service';

export const getVapidKey = async (_req: AuthRequest, res: Response) => {
  return sendSuccess(res, service.getVapidPublicConfig());
};

export const list = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const includeDismissed = req.query.includeDismissed === 'true';
    const limit = Number(req.query.limit || 30);
    if (req.query.sync === 'true') {
      await service.syncDueNotificationsForUser(req.user!.userId);
    }
    const data = await service.listUserNotifications(req.user!.userId, includeDismissed, limit);
    return sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
};

export const markRead = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const updated = await service.markNotificationRead(req.user!.userId, String(req.params.id));
    return sendSuccess(res, updated);
  } catch (err) {
    next(err);
  }
};

export const markAllRead = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    await service.markAllNotificationsRead(req.user!.userId);
    return sendSuccess(res, null, 'All notifications marked as read');
  } catch (err) {
    next(err);
  }
};

export const dismiss = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const updated = await service.dismissNotification(req.user!.userId, String(req.params.id));
    return sendSuccess(res, updated);
  } catch (err) {
    next(err);
  }
};

export const snooze = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = SnoozeSchema.safeParse(req.body || {});
    if (!parsed.success) return sendError(res, 'Invalid snooze duration', 400);
    const updated = await service.snoozeNotification(
      req.user!.userId,
      String(req.params.id),
      parsed.data.minutes
    );
    return sendSuccess(res, updated, 'Notification snoozed');
  } catch (err) {
    next(err);
  }
};

export const subscribe = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = PushSubscriptionSchema.safeParse(req.body);
    if (!parsed.success) {
      return sendError(res, 'Invalid push subscription payload', 400);
    }
    const sub = await service.subscribePush(
      req.user!.userId,
      parsed.data,
      req.headers['user-agent']
    );
    return sendCreated(res, sub, 'Push subscription saved');
  } catch (err) {
    next(err);
  }
};

export const unsubscribeByEndpoint = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const endpoint = typeof req.body?.endpoint === 'string' ? req.body.endpoint : '';
    if (!endpoint) return sendError(res, 'endpoint is required', 400);
    await service.removeSubscriptionByEndpoint(req.user!.userId, endpoint);
    return sendSuccess(res, null, 'Push subscription removed');
  } catch (err) {
    next(err);
  }
};

export const removeSubscription = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    await service.removeSubscription(req.user!.userId, String(req.params.id));
    return sendSuccess(res, null, 'Device subscription removed');
  } catch (err) {
    next(err);
  }
};

export const getSettings = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const settings = await service.getNotificationSettings(req.user!.userId);
    return sendSuccess(res, settings);
  } catch (err) {
    next(err);
  }
};

export const updateSettings = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = UpdateNotificationSettingsSchema.safeParse(req.body);
    if (!parsed.success) {
      return sendError(res, 'Invalid notification settings', 400);
    }
    const updated = await service.updateNotificationSettings(req.user!.userId, parsed.data);
    return sendSuccess(res, updated, 'Notification settings updated');
  } catch (err) {
    next(err);
  }
};

export const sendTest = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await service.sendTestNotification(req.user!.userId);
    return sendSuccess(res, result, 'Test notification dispatched');
  } catch (err) {
    next(err);
  }
};
