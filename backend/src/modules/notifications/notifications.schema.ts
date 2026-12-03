import { z } from 'zod';

export const PushSubscriptionSchema = z.object({
  endpoint: z.string().url().max(2000),
  keys: z.object({
    p256dh: z.string().min(10).max(500),
    auth: z.string().min(6).max(200),
  }),
  deviceLabel: z.string().max(100).optional(),
});

export const NotificationSourceSchema = z.enum([
  'DSA_REVISION',
  'TASK_DUE',
  'JOB_FOLLOWUP',
  'INTERVIEW_DATE',
  'CUSTOM_REMINDER',
  'PROJECT_DEADLINE',
  'READING_GOAL',
  'JOB_UPDATE',
  'DAILY_SUMMARY',
  'WEEKLY_REVIEW',
  'SYSTEM',
]);

export const NotificationPreferenceItemSchema = z.object({
  source: NotificationSourceSchema,
  inAppEnabled: z.boolean().optional(),
  pushEnabled: z.boolean().optional(),
  telegramEnabled: z.boolean().optional(),
  emailEnabled: z.boolean().optional(),
  minPriority: z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']).optional(),
});

export const UpdateNotificationSettingsSchema = z.object({
  timezone: z.string().min(1).max(100).optional(),
  quietHoursStart: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
  quietHoursEnd: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
  notifPush: z.boolean().optional(),
  preferences: z.array(NotificationPreferenceItemSchema).optional(),
});

export const SnoozeSchema = z.object({
  minutes: z.number().int().min(5).max(10080).default(60),
});
