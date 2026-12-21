import webpush from 'web-push';
import prisma from '../../config/database';
import { env } from '../../config/env';
import { AppError } from '../../middleware/error.middleware';
import { sendTelegramMessage } from '../../services/telegram.service';
import {
  buildGenericPushPayload,
  getUserLocalDateTimeParts,
  isValidTimeZone,
  isWithinQuietHours,
} from './timezone.util';
import { NotificationPriority, NotificationSource, Prisma } from '@prisma/client';
import { addDays, addMinutes } from 'date-fns';

const PRIORITY_RANK: Record<NotificationPriority, number> = {
  LOW: 1,
  NORMAL: 2,
  HIGH: 3,
  URGENT: 4,
};

let vapidConfigured = false;

function ensureVapidConfigured(): boolean {
  if (vapidConfigured) return true;
  if (env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY) {
    webpush.setVapidDetails(
      env.VAPID_SUBJECT || 'mailto:admin@devos.local',
      env.VAPID_PUBLIC_KEY,
      env.VAPID_PRIVATE_KEY
    );
    vapidConfigured = true;
    return true;
  }
  return false;
}

export function getVapidPublicConfig() {
  return {
    configured: Boolean(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY),
    publicKey: env.VAPID_PUBLIC_KEY || null,
  };
}

export async function subscribePush(
  userId: string,
  dto: { endpoint: string; keys: { p256dh: string; auth: string }; deviceLabel?: string },
  userAgent?: string
) {
  const existing = await prisma.pushSubscription.findUnique({
    where: { endpoint: dto.endpoint },
  });

  if (existing) {
    const updated = await prisma.pushSubscription.update({
      where: { id: existing.id },
      data: {
        userId,
        p256dh: dto.keys.p256dh,
        auth: dto.keys.auth,
        deviceLabel: dto.deviceLabel || existing.deviceLabel || 'Browser Device',
        userAgent: userAgent ? userAgent.slice(0, 300) : existing.userAgent,
        isActive: true,
        failureCount: 0,
      },
      select: {
        id: true,
        deviceLabel: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    await prisma.profile.updateMany({
      where: { userId },
      data: { notifPush: true },
    });
    return updated;
  }

  const created = await prisma.pushSubscription.create({
    data: {
      userId,
      endpoint: dto.endpoint,
      p256dh: dto.keys.p256dh,
      auth: dto.keys.auth,
      deviceLabel: dto.deviceLabel || 'Browser Device',
      userAgent: userAgent ? userAgent.slice(0, 300) : null,
      isActive: true,
    },
    select: {
      id: true,
      deviceLabel: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  await prisma.profile.updateMany({
    where: { userId },
    data: { notifPush: true },
  });

  return created;
}

export async function listSubscriptions(userId: string) {
  return prisma.pushSubscription.findMany({
    where: { userId },
    orderBy: { updatedAt: 'desc' },
    select: {
      id: true,
      deviceLabel: true,
      userAgent: true,
      isActive: true,
      failureCount: true,
      lastSuccessAt: true,
      lastFailureAt: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

export async function removeSubscription(userId: string, subscriptionId: string) {
  const sub = await prisma.pushSubscription.findFirst({
    where: { id: subscriptionId, userId },
  });
  if (!sub) throw new AppError('Push subscription not found', 404);
  await prisma.pushSubscription.delete({ where: { id: sub.id } });
}

export async function removeSubscriptionByEndpoint(userId: string, endpoint: string) {
  await prisma.pushSubscription.deleteMany({
    where: { userId, endpoint },
  });
}

async function sendWebPushToUser(
  userId: string,
  payload: { title: string; body: string; url: string; tag: string }
): Promise<{ attempted: number; delivered: number; failed: number }> {
  if (!ensureVapidConfigured()) {
    return { attempted: 0, delivered: 0, failed: 0 };
  }

  const subs = await prisma.pushSubscription.findMany({
    where: { userId, isActive: true },
  });

  if (subs.length === 0) {
    return { attempted: 0, delivered: 0, failed: 0 };
  }

  let delivered = 0;
  let failed = 0;

  for (const sub of subs) {
    try {
      await webpush.sendNotification(
        {
          endpoint: sub.endpoint,
          keys: { p256dh: sub.p256dh, auth: sub.auth },
        },
        JSON.stringify(payload),
        { TTL: 3600 }
      );
      delivered += 1;
      await prisma.pushSubscription.update({
        where: { id: sub.id },
        data: { lastSuccessAt: new Date(), failureCount: 0 },
      });
    } catch (err: any) {
      failed += 1;
      const statusCode = err?.statusCode;
      // Expired/unsubscribed endpoint cleanup (HTTP 404 or 410)
      if (statusCode === 404 || statusCode === 410) {
        await prisma.pushSubscription.delete({ where: { id: sub.id } }).catch(() => undefined);
      } else {
        const nextCount = sub.failureCount + 1;
        await prisma.pushSubscription.update({
          where: { id: sub.id },
          data: {
            failureCount: nextCount,
            lastFailureAt: new Date(),
            isActive: nextCount < 5,
          },
        }).catch(() => undefined);
      }
    }
  }

  return { attempted: subs.length, delivered, failed };
}

export async function dispatchNotification(params: {
  userId: string;
  source: NotificationSource;
  priority?: NotificationPriority;
  title: string;
  message: string;
  actionUrl?: string;
  dedupeKey: string;
  sendTelegram?: boolean;
}) {
  const priority = params.priority || 'NORMAL';

  // Deduplication check
  const existing = await prisma.notification.findUnique({
    where: {
      userId_dedupeKey: {
        userId: params.userId,
        dedupeKey: params.dedupeKey,
      },
    },
  });
  if (existing) {
    return { notification: existing, deduplicated: true };
  }

  const [profile, pref] = await Promise.all([
    prisma.profile.findUnique({ where: { userId: params.userId } }),
    prisma.notificationPreference.findUnique({
      where: { userId_source: { userId: params.userId, source: params.source } },
    }),
  ]);

  if (pref && PRIORITY_RANK[priority] < PRIORITY_RANK[pref.minPriority]) {
    return { notification: null, skipped: 'below_min_priority' };
  }

  const inAppEnabled = pref ? pref.inAppEnabled : true;
  const pushEnabled = (profile?.notifPush ?? false) && (pref ? pref.pushEnabled : true);
  const telegramEnabled =
    Boolean(params.sendTelegram) &&
    Boolean(profile?.notifTelegram && profile?.telegramChatId) &&
    (pref ? pref.telegramEnabled : true);

  const quiet = isWithinQuietHours(
    new Date(),
    profile?.timezone,
    profile?.quietHoursStart,
    profile?.quietHoursEnd
  );

  const pushQueued = pushEnabled && (!quiet || priority === 'URGENT');
  const telegramQueued = telegramEnabled && Boolean(profile?.telegramChatId) && (!quiet || priority === 'URGENT');
  if (!inAppEnabled && !pushQueued && !telegramQueued) {
    return { notification: null, skipped: 'channels_disabled' };
  }

  // Persist the dedupe record and pending deliveries before any external side effect.
  // A crash after this point leaves durable work for the retry sweep.
  let notification;
  try {
    notification = await prisma.notification.create({
      data: {
        userId: params.userId,
        source: params.source,
        priority,
        title: params.title,
        message: params.message,
        actionUrl: params.actionUrl || null,
        dedupeKey: params.dedupeKey,
        channelsAttempted: [
          ...(inAppEnabled ? ['IN_APP'] : []),
          ...(pushQueued ? ['WEB_PUSH_PENDING'] : []),
          ...(telegramQueued ? ['TELEGRAM_PENDING'] : []),
        ],
        pushStatus: pushQueued ? 'PENDING' : pushEnabled ? 'SKIPPED_QUIET_HOURS' : 'NONE',
        pushAttempts: 0,
      },
    });
  } catch (err) {
    if ((err as Prisma.PrismaClientKnownRequestError)?.code === 'P2002') {
      const dupe = await prisma.notification.findUnique({
        where: { userId_dedupeKey: { userId: params.userId, dedupeKey: params.dedupeKey } },
      });
      return { notification: dupe, deduplicated: true };
    }
    throw err;
  }

  if (pushQueued) {
    const result = await sendWebPushToUser(
      params.userId,
      buildGenericPushPayload(params.source, params.actionUrl)
    );
    await prisma.notification.update({
      where: { id: notification.id },
      data: {
        pushStatus: result.delivered > 0 ? 'SENT' : result.attempted > 0 ? 'FAILED' : 'PENDING',
        pushAttempts: result.attempted > 0 ? 1 : 0,
        channelsAttempted: [
          ...(inAppEnabled ? ['IN_APP'] : []),
          ...(result.attempted > 0 ? ['WEB_PUSH'] : ['WEB_PUSH_PENDING']),
          ...(telegramQueued ? ['TELEGRAM_PENDING'] : []),
        ],
      },
    });
  }

  if (telegramQueued && profile?.telegramChatId) {
    try {
      await sendTelegramMessage(
        profile.telegramChatId,
        `🔔 <b>${params.title}</b>\n\n${params.message}`
      );
      await prisma.notification.update({
        where: { id: notification.id },
        data: { channelsAttempted: [...(inAppEnabled ? ['IN_APP'] : []), ...(pushQueued ? ['WEB_PUSH'] : []), 'TELEGRAM'] },
      });
    } catch (error) {
      console.error('Notification Telegram delivery failed', error);
    }
  }

  return { notification, deduplicated: false };
}

/**
 * Retry failed Web Push notifications up to 3 attempts (respecting quiet hours).
 */
export async function retryFailedPushNotifications(): Promise<number> {
  if (!ensureVapidConfigured()) return 0;

  const pendingRetries = await prisma.notification.findMany({
    where: {
      pushStatus: { in: ['FAILED', 'PENDING'] },
      pushAttempts: { lt: 3 },
      dismissedAt: null,
      createdAt: { gte: addDays(new Date(), -2), lte: addMinutes(new Date(), -2) },
    },
    take: 50,
  });

  let retried = 0;
  for (const notif of pendingRetries) {
    const profile = await prisma.profile.findUnique({ where: { userId: notif.userId } });
    if (!profile?.notifPush) continue;
    if (
      isWithinQuietHours(new Date(), profile.timezone, profile.quietHoursStart, profile.quietHoursEnd) &&
      notif.priority !== 'URGENT'
    ) {
      continue;
    }

    const res = await sendWebPushToUser(
      notif.userId,
      buildGenericPushPayload(notif.source, notif.actionUrl)
    );
    retried += 1;
    await prisma.notification.update({
      where: { id: notif.id },
      data: {
        pushAttempts: { increment: 1 },
        pushStatus: res.delivered > 0 ? 'SENT' : 'FAILED',
        ...(res.attempted > 0
          ? { channelsAttempted: [...notif.channelsAttempted.filter((channel) => channel !== 'WEB_PUSH_PENDING'), 'WEB_PUSH'] }
          : {}),
      },
    });
  }

  return retried;
}

async function retryPendingTelegramNotifications(): Promise<number> {
  const pending = await prisma.notification.findMany({
    where: {
      channelsAttempted: { has: 'TELEGRAM_PENDING' },
      dismissedAt: null,
      createdAt: { gte: addDays(new Date(), -2), lte: addMinutes(new Date(), -2) },
    },
    take: 50,
  });

  let delivered = 0;
  for (const notification of pending) {
    const profile = await prisma.profile.findUnique({ where: { userId: notification.userId } });
    if (!profile?.notifTelegram || !profile.telegramChatId) continue;
    if (
      isWithinQuietHours(new Date(), profile.timezone, profile.quietHoursStart, profile.quietHoursEnd) &&
      notification.priority !== 'URGENT'
    ) continue;

    try {
      await sendTelegramMessage(profile.telegramChatId, `🔔 <b>${notification.title}</b>\n\n${notification.message}`);
      await prisma.notification.update({
        where: { id: notification.id },
        data: { channelsAttempted: notification.channelsAttempted.filter((channel) => channel !== 'TELEGRAM_PENDING').concat('TELEGRAM') },
      });
      delivered += 1;
    } catch (error) {
      console.error('Pending Telegram notification delivery failed', error);
    }
  }
  return delivered;
}

/**
 * Scan real DevOS data for a user and create timezone-scoped, deduplicated notifications.
 */
export async function syncDueNotificationsForUser(userId: string) {
  const profile = await prisma.profile.findUnique({ where: { userId } });
  const tz = profile?.timezone || 'UTC';
  const now = new Date();
  const { dateKey } = getUserLocalDateTimeParts(now, tz);
  const in48Hours = addDays(now, 2);

  const [dueDsaCount, overdueTasksCount, upcomingInterviews, upcomingProjectDeadlines] =
    await Promise.all([
      prisma.dsaRevision.count({
        where: {
          problem: { userId },
          completedAt: null,
          dueDate: { lte: now },
        },
      }),
      prisma.task.count({
        where: {
          userId,
          status: { in: ['TODO', 'IN_PROGRESS'] },
          dueDate: { lte: now },
        },
      }),
      prisma.job.findMany({
        where: {
          userId,
          track: 'CAMPUS',
          interviewDate: { gte: now, lte: in48Hours },
        },
        select: { id: true, company: true, role: true, interviewDate: true },
        take: 5,
      }),
      prisma.project.findMany({
        where: {
          userId,
          status: 'ACTIVE',
          endDate: { gte: now, lte: in48Hours },
        },
        select: { id: true, name: true, endDate: true },
        take: 5,
      }),
    ]);

  if (dueDsaCount > 0) {
    await dispatchNotification({
      userId,
      source: 'DSA_REVISION',
      priority: dueDsaCount >= 5 ? 'HIGH' : 'NORMAL',
      title: `${dueDsaCount} DSA revision${dueDsaCount > 1 ? 's' : ''} due`,
      message: `You have ${dueDsaCount} spaced-repetition DSA problem${dueDsaCount > 1 ? 's' : ''} due today.`,
      actionUrl: '/dsa',
      dedupeKey: `dsa-due:${dateKey}`,
    });
  }

  if (overdueTasksCount > 0) {
    await dispatchNotification({
      userId,
      source: 'TASK_DUE',
      priority: overdueTasksCount >= 5 ? 'HIGH' : 'NORMAL',
      title: `${overdueTasksCount} task${overdueTasksCount > 1 ? 's' : ''} due`,
      message: `You have ${overdueTasksCount} pending task${overdueTasksCount > 1 ? 's' : ''} due in your planner.`,
      actionUrl: '/planner',
      dedupeKey: `task-due:${dateKey}`,
    });
  }

  for (const drive of upcomingInterviews) {
    await dispatchNotification({
      userId,
      source: 'INTERVIEW_DATE',
      priority: 'URGENT',
      title: `Upcoming interview: ${drive.company}`,
      message: `${drive.role} interview is scheduled within 48 hours.`,
      actionUrl: '/jobs',
      dedupeKey: `interview:${drive.id}:${dateKey}`,
    });
  }

  for (const project of upcomingProjectDeadlines) {
    await dispatchNotification({
      userId,
      source: 'PROJECT_DEADLINE',
      priority: 'HIGH',
      title: `Project deadline soon: ${project.name}`,
      message: `Project "${project.name}" deadline is within 48 hours.`,
      actionUrl: '/projects',
      dedupeKey: `project-deadline:${project.id}:${dateKey}`,
    });
  }
}

export async function runGlobalNotificationSweep() {
  const users = await prisma.user.findMany({ select: { id: true } });
  for (const u of users) {
    await syncDueNotificationsForUser(u.id).catch((err) =>
      console.error(`Notification sync error for user ${u.id}:`, err)
    );
  }
  await retryFailedPushNotifications().catch((err) =>
    console.error('Push retry sweep error:', err)
  );
  await retryPendingTelegramNotifications().catch((err) =>
    console.error('Telegram retry sweep error:', err)
  );
}

export async function listUserNotifications(userId: string, includeDismissed = false, limit = 30) {
  const now = new Date();
  const where: Prisma.NotificationWhereInput = {
    userId,
    ...(includeDismissed ? {} : { dismissedAt: null }),
    OR: [{ snoozedUntil: null }, { snoozedUntil: { lte: now } }],
  };

  const [items, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: Math.min(limit, 100),
    }),
    prisma.notification.count({
      where: {
        userId,
        dismissedAt: null,
        readAt: null,
        OR: [{ snoozedUntil: null }, { snoozedUntil: { lte: now } }],
      },
    }),
  ]);

  return { notifications: items, unreadCount };
}

export async function markNotificationRead(userId: string, id: string) {
  const notif = await prisma.notification.findFirst({ where: { id, userId } });
  if (!notif) throw new AppError('Notification not found', 404);
  return prisma.notification.update({
    where: { id },
    data: { readAt: new Date() },
  });
}

export async function markAllNotificationsRead(userId: string) {
  await prisma.notification.updateMany({
    where: { userId, readAt: null, dismissedAt: null },
    data: { readAt: new Date() },
  });
}

export async function dismissNotification(userId: string, id: string) {
  const notif = await prisma.notification.findFirst({ where: { id, userId } });
  if (!notif) throw new AppError('Notification not found', 404);
  return prisma.notification.update({
    where: { id },
    data: { dismissedAt: new Date(), readAt: notif.readAt ?? new Date() },
  });
}

export async function snoozeNotification(userId: string, id: string, minutes: number) {
  const notif = await prisma.notification.findFirst({ where: { id, userId } });
  if (!notif) throw new AppError('Notification not found', 404);
  return prisma.notification.update({
    where: { id },
    data: { snoozedUntil: addMinutes(new Date(), minutes) },
  });
}

export async function getNotificationSettings(userId: string) {
  const [profile, preferences, subscriptions] = await Promise.all([
    prisma.profile.findUnique({
      where: { userId },
      select: {
        timezone: true,
        quietHoursStart: true,
        quietHoursEnd: true,
        notifPush: true,
        notifEmail: true,
        notifTelegram: true,
        voiceLanguage: true,
        dataRetentionDays: true,
      },
    }),
    prisma.notificationPreference.findMany({ where: { userId } }),
    listSubscriptions(userId),
  ]);

  return {
    vapid: getVapidPublicConfig(),
    profile,
    preferences,
    subscriptions,
  };
}

export async function updateNotificationSettings(
  userId: string,
  dto: {
    timezone?: string;
    quietHoursStart?: string | null;
    quietHoursEnd?: string | null;
    notifPush?: boolean;
    preferences?: Array<{
      source: NotificationSource;
      inAppEnabled?: boolean;
      pushEnabled?: boolean;
      telegramEnabled?: boolean;
      emailEnabled?: boolean;
      minPriority?: NotificationPriority;
    }>;
  }
) {
  if (dto.timezone && !isValidTimeZone(dto.timezone)) {
    throw new AppError('Invalid IANA timezone identifier', 400);
  }

  await prisma.profile.update({
    where: { userId },
    data: {
      ...(dto.timezone !== undefined ? { timezone: dto.timezone } : {}),
      ...(dto.quietHoursStart !== undefined ? { quietHoursStart: dto.quietHoursStart } : {}),
      ...(dto.quietHoursEnd !== undefined ? { quietHoursEnd: dto.quietHoursEnd } : {}),
      ...(dto.notifPush !== undefined ? { notifPush: dto.notifPush } : {}),
    },
  });

  if (dto.preferences?.length) {
    for (const pref of dto.preferences) {
      await prisma.notificationPreference.upsert({
        where: { userId_source: { userId, source: pref.source } },
        create: {
          userId,
          source: pref.source,
          inAppEnabled: pref.inAppEnabled ?? true,
          pushEnabled: pref.pushEnabled ?? true,
          telegramEnabled: pref.telegramEnabled ?? true,
          emailEnabled: pref.emailEnabled ?? false,
          minPriority: pref.minPriority ?? 'LOW',
        },
        update: {
          ...(pref.inAppEnabled !== undefined ? { inAppEnabled: pref.inAppEnabled } : {}),
          ...(pref.pushEnabled !== undefined ? { pushEnabled: pref.pushEnabled } : {}),
          ...(pref.telegramEnabled !== undefined ? { telegramEnabled: pref.telegramEnabled } : {}),
          ...(pref.emailEnabled !== undefined ? { emailEnabled: pref.emailEnabled } : {}),
          ...(pref.minPriority !== undefined ? { minPriority: pref.minPriority } : {}),
        },
      });
    }
  }

  return getNotificationSettings(userId);
}

export async function sendTestNotification(userId: string) {
  const stamp = Date.now();
  return dispatchNotification({
    userId,
    source: 'SYSTEM',
    priority: 'URGENT',
    title: 'DevOS Notification Test',
    message: 'In-app and Web Push notifications are working properly.',
    actionUrl: '/settings',
    dedupeKey: `test:${stamp}`,
  });
}
