import prisma from '../config/database';
import { Prisma } from '@prisma/client';
import { subDays, subMonths } from 'date-fns';
import { purgeOldLogs } from '../services/activity-log.service';
import { recordAuditEvent } from '../services/audit.service';
import * as redis from '../services/redis.service';
import { deleteFile } from '../services/storage.service';

function groupIdsByUser<T extends { id: string; userId: string }>(rows: T[]): Map<string, string[]> {
  const grouped = new Map<string, string[]>();
  for (const row of rows) {
    const existing = grouped.get(row.userId);
    if (existing) {
      existing.push(row.id);
    } else {
      grouped.set(row.userId, [row.id]);
    }
  }
  return grouped;
}

async function clearUserDashboardCache(userId: string) {
  await redis.del(`cache:dashboard:stats:${userId}`).catch(() => {});
}

/**
 * Clean up tasks strictly older than 1 week (7 days) from Postgres and Redis cache,
 * scoped per user with audit logging. Tasks due within 7 days or recently updated are untouched.
 */
export const cleanupOldTasks = async (referenceDate: Date = new Date()) => {
  const oneWeekAgo = subDays(referenceDate, 7);

  const where: Prisma.TaskWhereInput = {
    updatedAt: { lt: oneWeekAgo },
    OR: [
      { dueDate: { lt: oneWeekAgo } },
      { dueDate: null, createdAt: { lt: oneWeekAgo } },
    ],
  };

  const staleTasks = await prisma.task.findMany({
    where,
    select: { id: true, userId: true },
  });

  if (staleTasks.length === 0) {
    return { deletedCount: 0, affectedUsers: 0 };
  }

  const byUser = groupIdsByUser(staleTasks);
  let deletedCount = 0;

  for (const [userId, taskIds] of byUser.entries()) {
    const result = await prisma.task.deleteMany({
      where: {
        id: { in: taskIds },
        userId,
      },
    });
    deletedCount += result.count;

    await clearUserDashboardCache(userId);
    await recordAuditEvent({
      userId,
      action: 'system.tasks_weekly_cleanup',
      resourceType: 'task',
      metadata: {
        deletedCount: result.count,
        cutoffDate: oneWeekAgo.toISOString(),
      },
    });
  }

  return { deletedCount, affectedUsers: byUser.size };
};

/**
 * Lifecycle cleanup for Job Tracker:
 * 1) Jobs older than 3 months (appliedDate < 3 months ago) transition to EXPIRED (setting expiredAt).
 * 2) Jobs in EXPIRED status for 4+ days are permanently deleted from Postgres, Redis, and storage (Cloudinary/Supabase/local).
 */
export const cleanupExpiredJobs = async (referenceDate: Date = new Date()) => {
  const threeMonthsAgo = subMonths(referenceDate, 3);
  const fourDaysAgo = subDays(referenceDate, 4);

  // Phase 1: Move jobs older than 3 months to EXPIRED
  const jobsToExpire = await prisma.job.findMany({
    where: {
      status: { not: 'EXPIRED' },
      appliedDate: { lt: threeMonthsAgo },
    },
    select: { id: true, userId: true },
  });

  let expiredCount = 0;
  if (jobsToExpire.length > 0) {
    const expireByUser = groupIdsByUser(jobsToExpire);
    for (const [userId, jobIds] of expireByUser.entries()) {
      const updated = await prisma.job.updateMany({
        where: {
          id: { in: jobIds },
          userId,
          status: { not: 'EXPIRED' },
        },
        data: {
          status: 'EXPIRED',
          expiredAt: referenceDate,
        },
      });
      expiredCount += updated.count;
      await clearUserDashboardCache(userId);
      await recordAuditEvent({
        userId,
        action: 'system.jobs_expired',
        resourceType: 'job',
        metadata: {
          expiredCount: updated.count,
          cutoffDate: threeMonthsAgo.toISOString(),
        },
      });
    }
  }

  // Phase 2: Delete jobs that have been EXPIRED for at least 4 days (+ Cloudinary/storage files)
  const jobsToDelete = await prisma.job.findMany({
    where: {
      status: 'EXPIRED',
      OR: [
        { expiredAt: { lt: fourDaysAgo } },
        { expiredAt: null, updatedAt: { lt: fourDaysAgo } },
      ],
    },
    select: {
      id: true,
      userId: true,
      resumePath: true,
      screenshotUrl: true,
    },
  });

  let deletedCount = 0;
  if (jobsToDelete.length > 0) {
    for (const job of jobsToDelete) {
      if (job.resumePath) {
        try {
          await deleteFile(job.resumePath);
        } catch (err) {
          console.error(`Failed to delete resume asset for expired job ${job.id}:`, err);
        }
      }
      if (job.screenshotUrl) {
        try {
          await deleteFile(job.screenshotUrl);
        } catch (err) {
          console.error(`Failed to delete screenshot asset for expired job ${job.id}:`, err);
        }
      }
    }

    const deleteByUser = groupIdsByUser(jobsToDelete);
    for (const [userId, jobIds] of deleteByUser.entries()) {
      const result = await prisma.job.deleteMany({
        where: {
          id: { in: jobIds },
          userId,
          status: 'EXPIRED',
        },
      });
      deletedCount += result.count;
      await clearUserDashboardCache(userId);
      await recordAuditEvent({
        userId,
        action: 'system.expired_jobs_deleted',
        resourceType: 'job',
        metadata: {
          deletedCount: result.count,
          cutoffDate: fourDaysAgo.toISOString(),
        },
      });
    }
  }

  return { expiredCount, deletedCount };
};

/**
 * Returns true once every 3 weeks (21 days) anchored to local calendar Sundays,
 * so scheduled cleanup runs strictly once per 3-week interval regardless of timezone or restarts.
 */
export const isTriWeeklyCleanupDue = (date: Date = new Date()): boolean => {
  const localEpochDay = Math.floor(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000
  );
  // 1970-01-04 (epochDay 3) was a Sunday; subtracting getDay() aligns any day to its Sunday week
  const sundayEpochDay = localEpochDay - date.getDay();
  const weekIndex = Math.round((sundayEpochDay - 3) / 7);
  return ((weekIndex % 3) + 3) % 3 === 0;
};

/**
 * Weekly Task Cleanup Job — runs once a week (Sunday at 3:00 AM)
 * - Removes tasks older than 1 week (7 days) from DB + Redis cache
 */
export const runWeeklyTaskCleanupJob = async () => {
  console.log('🧹 Running weekly task cleanup job...');
  try {
    const taskResult = await cleanupOldTasks();
    if (taskResult.deletedCount > 0) {
      console.log(`  🗑️ Deleted ${taskResult.deletedCount} task(s) older than 1 week across ${taskResult.affectedUsers} user(s).`);
    }
    console.log('✅ Weekly task cleanup job completed');
  } catch (error) {
    console.error('❌ Weekly task cleanup job failed:', error);
  }
};

/**
 * Database Cleanup Job — scheduled every 3 weeks (Sunday at 3:00 AM when isTriWeeklyCleanupDue is true)
 * - Transitions jobs older than 3 months to EXPIRED, and deletes them 4 days later (including Cloudinary resumes)
 * - Removes expired Session records
 * - Purges activity logs older than 3 weeks
 */
export const runDatabaseCleanupJob = async () => {
  console.log('🧹 Running database cleanup job...');

  try {
    // 1. Expire 3-month-old jobs & delete jobs expired for 4+ days (including Cloudinary resumes)
    const jobResult = await cleanupExpiredJobs();
    if (jobResult.expiredCount > 0) {
      console.log(`  ⏳ Marked ${jobResult.expiredCount} job(s) older than 3 months as EXPIRED.`);
    }
    if (jobResult.deletedCount > 0) {
      console.log(`  🗑️ Deleted ${jobResult.deletedCount} expired job(s) older than 4 days (with storage assets).`);
    }

    // 2. Delete expired sessions
    const deletedSessions = await prisma.session.deleteMany({
      where: {
        expiresAt: { lt: new Date() },
      },
    });

    if (deletedSessions.count > 0) {
      console.log(`  🗑️ Deleted ${deletedSessions.count} expired sessions.`);
    }

    // 3. Purge activity logs older than 3 weeks
    const purgedLogs = await purgeOldLogs();
    if (purgedLogs > 0) {
      console.log(`  🗑️ Purged ${purgedLogs} activity logs older than 3 weeks.`);
    }

    console.log('✅ Database cleanup job completed');
  } catch (error) {
    console.error('❌ Database cleanup job failed:', error);
  }
};
