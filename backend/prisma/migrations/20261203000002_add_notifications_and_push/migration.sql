-- Migration: Add Notifications, PushSubscription, NotificationPreference, and Profile notification settings

ALTER TABLE "Profile"
  ADD COLUMN IF NOT EXISTS "timezone" TEXT NOT NULL DEFAULT 'UTC',
  ADD COLUMN IF NOT EXISTS "quietHoursStart" TEXT,
  ADD COLUMN IF NOT EXISTS "quietHoursEnd" TEXT,
  ADD COLUMN IF NOT EXISTS "notifPush" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "voiceLanguage" TEXT NOT NULL DEFAULT 'en-IN',
  ADD COLUMN IF NOT EXISTS "dataRetentionDays" INTEGER;

CREATE TYPE "NotificationSource" AS ENUM (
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
  'SYSTEM'
);

CREATE TYPE "NotificationPriority" AS ENUM ('LOW', 'NORMAL', 'HIGH', 'URGENT');
CREATE TYPE "PushDeliveryStatus" AS ENUM ('NONE', 'PENDING', 'SENT', 'SKIPPED_QUIET_HOURS', 'FAILED');

CREATE TABLE "PushSubscription" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "endpoint" TEXT NOT NULL,
    "p256dh" TEXT NOT NULL,
    "auth" TEXT NOT NULL,
    "deviceLabel" TEXT,
    "userAgent" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "failureCount" INTEGER NOT NULL DEFAULT 0,
    "lastSuccessAt" TIMESTAMP(3),
    "lastFailureAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PushSubscription_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "source" "NotificationSource" NOT NULL,
    "priority" "NotificationPriority" NOT NULL DEFAULT 'NORMAL',
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "actionUrl" TEXT,
    "dedupeKey" TEXT,
    "channelsAttempted" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "pushStatus" "PushDeliveryStatus" NOT NULL DEFAULT 'NONE',
    "pushAttempts" INTEGER NOT NULL DEFAULT 0,
    "readAt" TIMESTAMP(3),
    "dismissedAt" TIMESTAMP(3),
    "snoozedUntil" TIMESTAMP(3),
    "scheduledFor" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "NotificationPreference" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "source" "NotificationSource" NOT NULL,
    "inAppEnabled" BOOLEAN NOT NULL DEFAULT true,
    "pushEnabled" BOOLEAN NOT NULL DEFAULT true,
    "telegramEnabled" BOOLEAN NOT NULL DEFAULT true,
    "emailEnabled" BOOLEAN NOT NULL DEFAULT false,
    "minPriority" "NotificationPriority" NOT NULL DEFAULT 'LOW',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NotificationPreference_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PushSubscription_endpoint_key" ON "PushSubscription"("endpoint");
CREATE INDEX "PushSubscription_userId_isActive_idx" ON "PushSubscription"("userId", "isActive");
CREATE UNIQUE INDEX "Notification_userId_dedupeKey_key" ON "Notification"("userId", "dedupeKey");
CREATE INDEX "Notification_userId_createdAt_idx" ON "Notification"("userId", "createdAt");
CREATE INDEX "Notification_userId_readAt_dismissedAt_idx" ON "Notification"("userId", "readAt", "dismissedAt");
CREATE UNIQUE INDEX "NotificationPreference_userId_source_key" ON "NotificationPreference"("userId", "source");

ALTER TABLE "PushSubscription" ADD CONSTRAINT "PushSubscription_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "NotificationPreference" ADD CONSTRAINT "NotificationPreference_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
