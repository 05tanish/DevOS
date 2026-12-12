import prisma from '../../config/database';
import { AppError } from '../../middleware/error.middleware';
import { startOfDay, endOfDay, subDays } from 'date-fns';
import { fetchLeetcodeDailySolved } from '../dsa/dsa.service';

export const logProductivity = async (userId: string, data: any) => {
  const targetDate = startOfDay(data.date ? new Date(data.date) : new Date());

  return prisma.productivityLog.upsert({
    where: {
      userId_date: {
        userId,
        date: targetDate,
      },
    },
    update: {
      studyMinutes: data.studyMinutes !== undefined ? data.studyMinutes : undefined,
      codingMinutes: data.codingMinutes !== undefined ? data.codingMinutes : undefined,
      projectMinutes: data.projectMinutes !== undefined ? data.projectMinutes : undefined,
      readingMinutes: data.readingMinutes !== undefined ? data.readingMinutes : undefined,
      notes: data.notes,
    },
    create: {
      userId,
      date: targetDate,
      studyMinutes: data.studyMinutes !== undefined ? data.studyMinutes : 0,
      codingMinutes: data.codingMinutes !== undefined ? data.codingMinutes : 0,
      projectMinutes: data.projectMinutes !== undefined ? data.projectMinutes : 0,
      readingMinutes: data.readingMinutes !== undefined ? data.readingMinutes : 0,
      notes: data.notes,
    },
  });
};

export const getProductivityLogs = async (userId: string, startDate?: string, endDate?: string) => {
  const where: any = { userId };

  if (startDate || endDate) {
    where.date = {};
    if (startDate) where.date.gte = startOfDay(new Date(startDate));
    if (endDate) where.date.lte = startOfDay(new Date(endDate));
  }

  return prisma.productivityLog.findMany({
    where,
    orderBy: { date: 'asc' },
  });
};

const toCalendarDateKey = (date: Date): Date =>
  new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));

const parseQueryDate = (raw: string): Date => {
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [y, m, d] = raw.split('-').map(Number);
    return new Date(y, m - 1, d);
  }
  return new Date(raw);
};

export const getAnalyticsSnapshots = async (userId: string, startDate?: string, endDate?: string) => {
  const where: any = { userId };

  const today = new Date();
  const parsedEnd = endDate ? parseQueryDate(endDate) : null;
  const rangeIncludesToday = !parsedEnd || toCalendarDateKey(parsedEnd) >= toCalendarDateKey(today);

  if (rangeIncludesToday) {
    try {
      await generateDailySnapshot(userId, today);
    } catch {
      // Fall back to stored snapshots if live refresh fails
    }
  }

  if (startDate || endDate) {
    where.date = {};
    if (startDate) where.date.gte = toCalendarDateKey(parseQueryDate(startDate));
    if (endDate) where.date.lte = toCalendarDateKey(parseQueryDate(endDate));
  }

  return prisma.analyticsSnapshot.findMany({
    where,
    orderBy: { date: 'asc' },
  });
};

// Generate snapshot for a specific date (typically yesterday, or today)
export const generateDailySnapshot = async (
  userId: string,
  date: Date,
  options?: { leetcodeDailySolved?: number | null }
) => {
  const targetDate = toCalendarDateKey(date);
  const start = startOfDay(date);
  const end = endOfDay(date);

  // 1. DSA problems solved on this day (DevOS tracker + optional LeetCode daily AC count, never cumulative totals)
  const localDsaSolved = await prisma.dsaProblem.count({
    where: {
      userId,
      solvedAt: { gte: start, lte: end },
    },
  });

  let lcDailySolved: number | null = options?.leetcodeDailySolved ?? null;
  if (options?.leetcodeDailySolved === undefined && process.env.NODE_ENV !== 'test') {
    const profile = await prisma.profile.findUnique({
      where: { userId },
      select: { leetcodeUsername: true },
    });
    if (profile?.leetcodeUsername) {
      lcDailySolved = await fetchLeetcodeDailySolved(profile.leetcodeUsername, date, true);
    }
  }

  const dsaSolved = Math.max(localDsaSolved, lcDailySolved && lcDailySolved > 0 ? lcDailySolved : 0);

  // 2. DSA revisions completed today
  const revisionsCount = await prisma.dsaRevision.count({
    where: {
      problem: { userId },
      completedAt: { gte: start, lte: end },
    },
  });

  // 3. Learning minutes today (Removed Learning Hub)
  const learningMinutes = 0;

  // 4. Github commits today (match both UTC date key and local startOfDay for legacy compatibility)
  const githubActivity = await prisma.githubActivity.findFirst({
    where: {
      userId,
      date: {
        in: [targetDate, start],
      },
    },
    orderBy: { commits: 'desc' },
  });
  const githubCommits = githubActivity?.commits || 0;

  // 5. Tasks completed today
  const tasksCompleted = await prisma.task.count({
    where: {
      userId,
      status: 'DONE',
      updatedAt: { gte: start, lte: end },
    },
  });

  // 6. Jobs applied today
  const jobsApplied = await prisma.job.count({
    where: {
      userId,
      status: 'APPLIED',
      appliedDate: { gte: start, lte: end },
    },
  });

  // Upsert the snapshot
  return prisma.analyticsSnapshot.upsert({
    where: {
      userId_date: {
        userId,
        date: targetDate,
      },
    },
    update: {
      dsaSolved,
      revisionsCount,
      learningMinutes,
      githubCommits,
      tasksCompleted,
      jobsApplied,
    },
    create: {
      userId,
      date: targetDate,
      dsaSolved,
      revisionsCount,
      learningMinutes,
      githubCommits,
      tasksCompleted,
      jobsApplied,
    },
  });
};
