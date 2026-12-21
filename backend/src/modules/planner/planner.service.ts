import prisma from '../../config/database';
import { AppError } from '../../middleware/error.middleware';
import { Prisma } from '@prisma/client';
import { sendHighPriorityTaskAlert } from '../../services/telegram.service';
import * as redis from '../../services/redis.service';

const ALLOWED_TASK_FIELDS = [
  'title', 'description', 'priority', 'status', 'scope', 'category',
  'dueDate', 'reminderAt', 'isRecurring', 'recurrRule', 'estimatedTime',
  'actualTime', 'tags', 'completedAt', 'sortOrder', 'priorityId',
] as const;

async function invalidateDashboardStatsCache(userId: string) {
  try {
    await redis.del(`cache:dashboard:stats:${userId}`);
  } catch {
    // non-fatal if Redis is unavailable
  }
}

function sanitizeTaskPayload(data: Record<string, any>): Record<string, any> {
  const clean: Record<string, any> = {};
  for (const key of ALLOWED_TASK_FIELDS) {
    if (key in data && data[key] !== undefined) clean[key] = data[key];
  }
  if (clean.status === 'COMPLETED') {
    clean.status = 'DONE';
  }
  return clean;
}

export const createTask = async (userId: string, data: any) => {
  const clean = sanitizeTaskPayload(data || {});
  const requestedId = typeof data?.id === 'string' && /^offline_[a-z0-9-]{16,64}$/i.test(data.id) ? data.id : undefined;
  if (clean.priorityId) {
    const ownedPriority = await prisma.priority.findFirst({
      where: { id: String(clean.priorityId), userId },
      select: { id: true },
    });
    if (!ownedPriority) throw new AppError('Referenced priority not found.', 404);
  }
  const payload: Record<string, any> = { ...clean, userId };
  if (!payload.dueDate) {
    const now = new Date();
    // If before 4:00 AM, task belongs to the ongoing planner day (yesterday's date)
    if (now.getHours() < 4) {
      now.setDate(now.getDate() - 1);
    }
    payload.dueDate = now;
  }
  if (payload.status === 'DONE' && !payload.completedAt) {
    payload.completedAt = new Date();
  }
  let task;
  try {
    task = await prisma.task.create({ data: { ...payload, ...(requestedId ? { id: requestedId } : {}) } as any });
  } catch (error) {
    if (requestedId && (error as Prisma.PrismaClientKnownRequestError).code === 'P2002') {
      const existing = await prisma.task.findFirst({ where: { id: requestedId, userId } });
      if (existing) return existing;
    }
    throw error;
  }
  await invalidateDashboardStatsCache(userId);
  
  // Send Telegram alert for high/critical priority tasks
  if (data.priority === 'HIGH' || data.priority === 'CRITICAL') {
    try {
      const profile = await prisma.profile.findUnique({
        where: { userId },
        select: { telegramChatId: true, notifTelegram: true }
      });
      
      if (profile?.telegramChatId && profile?.notifTelegram) {
        await sendHighPriorityTaskAlert(
          profile.telegramChatId,
          task.title,
          data.priority
        );
      }
    } catch (error) {
      console.error('Failed to send high priority task alert:', error);
      // Don't fail task creation if notification fails
    }
  }
  
  return task;
};

export const getTasks = async (
  userId: string,
  query: { scope?: string; status?: string; category?: string; search?: string; page: number; limit: number; date?: string }
) => {
  const where: Prisma.TaskWhereInput = { userId };
  if (query.scope) where.scope = query.scope as any;
  if (query.status) where.status = query.status as any;
  if (query.category) where.category = query.category;
  if (query.search) where.title = { contains: query.search, mode: 'insensitive' };

  if (query.date) {
    const start = new Date(query.date);
    start.setHours(0, 0, 0, 0);
    const end = new Date(query.date);
    end.setHours(23, 59, 59, 999);
    where.OR = [
      { dueDate: { gte: start, lte: end } },
      { dueDate: null, createdAt: { gte: start, lte: end } }
    ];
  }

  const [tasks, total] = await Promise.all([
    prisma.task.findMany({ where, orderBy: [{ sortOrder: 'asc' }, { priority: 'desc' }, { dueDate: 'asc' }], skip: (query.page - 1) * query.limit, take: query.limit }),
    prisma.task.count({ where }),
  ]);
  return { tasks, pagination: { total, page: query.page, limit: query.limit, pages: Math.ceil(total / query.limit) } };
};

export const updateTask = async (userId: string, id: string, data: any) => {
  const task = await prisma.task.findFirst({ where: { id, userId } });
  if (!task) throw new AppError('Task not found.', 404);
  if (data?.expectedUpdatedAt) {
    const claimed = await prisma.task.updateMany({
      where: { id, userId, updatedAt: new Date(data.expectedUpdatedAt) },
      data: { updatedAt: new Date(Math.max(Date.now(), task.updatedAt.getTime() + 1)) },
    });
    if (claimed.count !== 1) throw new AppError('Task changed on another device.', 409);
  }
  const payload = sanitizeTaskPayload(data || {});
  if (payload.priorityId) {
    const ownedPriority = await prisma.priority.findFirst({
      where: { id: String(payload.priorityId), userId },
      select: { id: true },
    });
    if (!ownedPriority) throw new AppError('Referenced priority not found.', 404);
  }
  
  if (payload.status === 'DONE' && task.status !== 'DONE') {
    if (!payload.completedAt) {
      payload.completedAt = new Date();
    }
    
    // Auto-update linked priority progress (scoped strictly to userId)
    if (task.priorityId) {
      const priority = await prisma.priority.findFirst({ where: { id: task.priorityId, userId } });
      if (priority) {
        // use task estimatedTime in hours, or default to priority's daily alloc
        const hoursToAdd = task.estimatedTime ? (task.estimatedTime / 60) : priority.dailyHoursAlloc;
        const newCompleted = Math.min(priority.hoursCompleted + hoursToAdd, priority.estimatedTotalHours);
        const progress = Math.min(Math.round((newCompleted / Math.max(priority.estimatedTotalHours, 1)) * 100), 100);
        
        await prisma.priority.update({
          where: { id: priority.id },
          data: { 
            hoursCompleted: newCompleted,
            progress,
            ...(progress >= 100 ? { status: 'COMPLETED', isActive: false, completedAt: new Date() } : {})
          }
        });
      }
    }
  }
  
  if (payload.status && payload.status !== 'DONE' && task.status === 'DONE') {
    payload.completedAt = null;
  }

  const updated = await prisma.task.update({ where: { id }, data: payload });
  await invalidateDashboardStatsCache(userId);
  return updated;
};

export const deleteTask = async (userId: string, id: string) => {
  const task = await prisma.task.findFirst({ where: { id, userId } });
  if (!task) throw new AppError('Task not found.', 404);
  await prisma.task.delete({ where: { id } });
  await invalidateDashboardStatsCache(userId);
};

export const getTodayTasks = async (userId: string) => {
  const now = new Date();
  // If before 4:00 AM, today's planner scope is the ongoing day starting yesterday
  if (now.getHours() < 4) {
    now.setDate(now.getDate() - 1);
  }
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  return prisma.task.findMany({
    where: {
      userId,
      scope: 'DAILY',
      OR: [
        { dueDate: { gte: today, lt: tomorrow } },
        { dueDate: null, createdAt: { gte: today, lt: tomorrow } }
      ]
    },
    orderBy: [{ sortOrder: 'asc' }, { priority: 'desc' }, { createdAt: 'asc' }],
  });
};

export const moveTaskToNextDay = async (userId: string, id: string) => {
  const task = await prisma.task.findFirst({ where: { id, userId } });
  if (!task) throw new AppError('Task not found.', 404);

  const currentDue = task.dueDate ? new Date(task.dueDate) : new Date();
  currentDue.setHours(0, 0, 0, 0);
  const nextDay = new Date(currentDue);
  nextDay.setDate(nextDay.getDate() + 1);

  const moved = await prisma.task.update({ where: { id }, data: { dueDate: nextDay } });
  await invalidateDashboardStatsCache(userId);
  return moved;
};

export const bulkMoveTasksToNextDay = async (userId: string, ids: string[]) => {
  // Verify all tasks belong to user
  const tasks = await prisma.task.findMany({ where: { id: { in: ids }, userId } });
  if (tasks.length !== ids.length) throw new AppError('Some tasks not found.', 404);

  const results = await Promise.all(
    tasks.map(task => {
      const currentDue = task.dueDate ? new Date(task.dueDate) : new Date();
      currentDue.setHours(0, 0, 0, 0);
      const nextDay = new Date(currentDue);
      nextDay.setDate(nextDay.getDate() + 1);
      return prisma.task.update({ where: { id: task.id }, data: { dueDate: nextDay } });
    })
  );

  await invalidateDashboardStatsCache(userId);
  return { moved: results.length };
};

export const bulkDeleteTasks = async (userId: string, ids: string[]) => {
  const result = await prisma.task.deleteMany({
    where: { id: { in: ids }, userId },
  });
  await invalidateDashboardStatsCache(userId);
  return { deleted: result.count };
};

export const reorderTasks = async (userId: string, items: { id: string; sortOrder: number }[]) => {
  await prisma.$transaction(
    items.map(({ id, sortOrder }) =>
      prisma.task.updateMany({ where: { id, userId }, data: { sortOrder } })
    )
  );
  return { updated: items.length };
};

