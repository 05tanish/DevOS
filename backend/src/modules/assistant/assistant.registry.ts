import { z } from 'zod';
import prisma from '../../config/database';
import * as plannerService from '../planner/planner.service';
import * as jobsService from '../jobs/jobs.service';
import * as dsaService from '../dsa/dsa.service';
import * as notesService from '../notes/notes.service';
import * as remindersService from '../reminders/reminders.service';
import * as dashboardService from '../dashboard/dashboard.service';
import { addDays, startOfDay, subDays } from 'date-fns';

export type ToolRiskLevel = 'READ' | 'WRITE_LOW' | 'WRITE_HIGH';

export interface AssistantToolDefinition<TInput extends z.ZodTypeAny = z.ZodTypeAny> {
  name: string;
  description: string;
  riskLevel: ToolRiskLevel;
  requiresConfirmation: boolean;
  inputSchema: TInput;
  describeAction: (args: z.infer<TInput>) => string;
  execute: (userId: string, args: z.infer<TInput>) => Promise<unknown>;
}

const listTasksSchema = z.object({
  status: z.enum(['TODO', 'IN_PROGRESS', 'DONE', 'CANCELLED']).optional(),
  scope: z.enum(['DAILY', 'WEEKLY', 'MONTHLY']).optional(),
  search: z.string().max(120).optional(),
  limit: z.number().int().min(1).max(20).optional().default(10),
});

const createTaskSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().max(1500).optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).optional().default('MEDIUM'),
  scope: z.enum(['DAILY', 'WEEKLY', 'MONTHLY']).optional().default('DAILY'),
  dueDate: z.string().max(60).optional(),
  category: z.string().max(60).optional(),
});

const updateTaskSchema = z.object({
  id: z.string().min(1).max(64),
  status: z.enum(['TODO', 'IN_PROGRESS', 'DONE', 'CANCELLED']).optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).optional(),
  title: z.string().min(1).max(200).optional(),
});

const deleteTaskSchema = z.object({
  id: z.string().min(1).max(64),
});

const listJobsSchema = z.object({
  status: z.enum(['WISHLIST', 'APPLIED', 'OA', 'INTERVIEW', 'REJECTED', 'OFFER', 'SELECTED']).optional(),
  limit: z.number().int().min(1).max(30).optional().default(15),
});

const createJobDraftSchema = z.object({
  company: z.string().trim().min(1).max(200),
  role: z.string().trim().min(1).max(200),
  location: z.string().max(200).optional(),
  jobUrl: z.string().max(500).optional(),
  notes: z.string().max(2000).optional(),
});

const updateJobStageSchema = z.object({
  id: z.string().min(1).max(64),
  status: z.enum(['WISHLIST', 'APPLIED', 'OA', 'INTERVIEW', 'REJECTED', 'OFFER', 'SELECTED']),
  notes: z.string().max(2000).optional(),
});

const getDsaRevisionsSchema = z.object({
  limit: z.number().int().min(1).max(25).optional().default(15),
});

const completeDsaRevisionSchema = z.object({
  revisionId: z.string().min(1).max(64),
});

const createNoteSchema = z.object({
  title: z.string().trim().min(1).max(200),
  content: z.string().max(10000).default(''),
  category: z.string().max(100).optional(),
});

const createReminderSchema = z.object({
  message: z.string().trim().min(1).max(500),
  type: z
    .enum(['DSA', 'SYSTEM_DESIGN', 'BACKEND_LEARNING', 'GITHUB_PUSH', 'JOB_APPLICATION', 'BOOK_READING', 'CUSTOM'])
    .optional()
    .default('CUSTOM'),
  cronExpr: z.string().max(60).optional().default('0 9 * * *'),
});

const getDashboardSummarySchema = z.object({
  includeWeeklyProductivity: z.boolean().optional().default(true),
});

const searchWorkspaceSchema = z.object({
  query: z.string().trim().min(1).max(120),
});

export const ASSISTANT_TOOLS: Record<string, AssistantToolDefinition<any>> = {
  list_tasks: {
    name: 'list_tasks',
    description: 'List the authenticated user tasks filtered by status, scope, or search term.',
    riskLevel: 'READ',
    requiresConfirmation: false,
    inputSchema: listTasksSchema,
    describeAction: (args) => `List tasks${args.status ? ` (${args.status})` : ''}`,
    execute: async (userId, args) => {
      return plannerService.getTasks(userId, {
        status: args.status,
        scope: args.scope,
        search: args.search,
        page: 1,
        limit: args.limit ?? 10,
      });
    },
  },
  create_task: {
    name: 'create_task',
    description: 'Create a task in the user planner.',
    riskLevel: 'WRITE_LOW',
    requiresConfirmation: false,
    inputSchema: createTaskSchema,
    describeAction: (args) =>
      `Create task "${args.title}" (${args.priority || 'MEDIUM'}${args.dueDate ? `, due ${args.dueDate}` : ''})`,
    execute: async (userId, args) => {
      const dueDate =
        args.dueDate && !Number.isNaN(Date.parse(args.dueDate))
          ? new Date(args.dueDate)
          : undefined;
      return plannerService.createTask(userId, {
        title: args.title,
        description: args.description,
        priority: args.priority || 'MEDIUM',
        scope: args.scope || 'DAILY',
        category: args.category,
        ...(dueDate ? { dueDate } : {}),
      });
    },
  },
  update_task: {
    name: 'update_task',
    description: 'Update an existing task status, priority, or title.',
    riskLevel: 'WRITE_LOW',
    requiresConfirmation: false,
    inputSchema: updateTaskSchema,
    describeAction: (args) => `Update task ${args.id}${args.status ? ` to ${args.status}` : ''}`,
    execute: async (userId, args) => {
      const { id, ...rest } = args;
      return plannerService.updateTask(userId, id, rest);
    },
  },
  delete_task: {
    name: 'delete_task',
    description: 'Permanently delete a task by ID. High-impact action requiring confirmation.',
    riskLevel: 'WRITE_HIGH',
    requiresConfirmation: true,
    inputSchema: deleteTaskSchema,
    describeAction: (args) => `Delete task ${args.id}`,
    execute: async (userId, args) => {
      await plannerService.deleteTask(userId, args.id);
      return { deleted: true, id: args.id };
    },
  },
  list_jobs: {
    name: 'list_jobs',
    description: 'List user job applications, optionally filtered by stage status.',
    riskLevel: 'READ',
    requiresConfirmation: false,
    inputSchema: listJobsSchema,
    describeAction: (args) => `List job applications${args.status ? ` in ${args.status}` : ''}`,
    execute: async (userId, args) => {
      return jobsService.list(userId, { status: args.status, limit: args.limit ?? 15, page: 1 });
    },
  },
  create_job_draft: {
    name: 'create_job_draft',
    description: 'Create a new WISHLIST job draft in Job Tracker.',
    riskLevel: 'WRITE_LOW',
    requiresConfirmation: false,
    inputSchema: createJobDraftSchema,
    describeAction: (args) => `Create job draft for ${args.role} at ${args.company}`,
    execute: async (userId, args) => {
      return jobsService.create(userId, {
        company: args.company,
        role: args.role,
        location: args.location,
        jobUrl: args.jobUrl,
        notes: args.notes,
        status: 'WISHLIST',
      });
    },
  },
  update_job_stage: {
    name: 'update_job_stage',
    description: 'Change a job application stage (e.g. APPLIED -> INTERVIEW). Requires confirmation.',
    riskLevel: 'WRITE_HIGH',
    requiresConfirmation: true,
    inputSchema: updateJobStageSchema,
    describeAction: (args) => `Update job ${args.id} stage to ${args.status}`,
    execute: async (userId, args) => {
      return jobsService.update(userId, args.id, {
        status: args.status,
        ...(args.notes ? { notes: args.notes } : {}),
      });
    },
  },
  get_dsa_revisions: {
    name: 'get_dsa_revisions',
    description: 'Get DSA spaced-repetition revisions currently due for the user.',
    riskLevel: 'READ',
    requiresConfirmation: false,
    inputSchema: getDsaRevisionsSchema,
    describeAction: () => 'Fetch due DSA revisions',
    execute: async (userId, args) => {
      const revisions = await dsaService.getDueRevisions(userId);
      return {
        totalDue: revisions.length,
        revisions: revisions.slice(0, args.limit ?? 15),
      };
    },
  },
  complete_dsa_revision: {
    name: 'complete_dsa_revision',
    description: 'Mark a DSA spaced-repetition revision as completed.',
    riskLevel: 'WRITE_LOW',
    requiresConfirmation: false,
    inputSchema: completeDsaRevisionSchema,
    describeAction: (args) => `Complete DSA revision ${args.revisionId}`,
    execute: async (userId, args) => {
      return dsaService.completeRevision(userId, args.revisionId);
    },
  },
  create_note: {
    name: 'create_note',
    description: 'Create a note in the Notes workspace.',
    riskLevel: 'WRITE_LOW',
    requiresConfirmation: false,
    inputSchema: createNoteSchema,
    describeAction: (args) => `Create note "${args.title}"`,
    execute: async (userId, args) => {
      return notesService.create(userId, {
        title: args.title,
        content: args.content || '',
        category: args.category || 'Assistant',
      });
    },
  },
  create_reminder: {
    name: 'create_reminder',
    description: 'Create a scheduled reminder.',
    riskLevel: 'WRITE_LOW',
    requiresConfirmation: false,
    inputSchema: createReminderSchema,
    describeAction: (args) => `Create reminder: "${args.message}"`,
    execute: async (userId, args) => {
      return remindersService.create(userId, {
        message: args.message,
        type: args.type || 'CUSTOM',
        cronExpr: args.cronExpr || '0 9 * * *',
        channels: ['EMAIL'],
        isActive: true,
      });
    },
  },
  get_dashboard_summary: {
    name: 'get_dashboard_summary',
    description: 'Fetch user-scoped summary of tasks, DSA, GitHub, jobs, books, and weekly productivity.',
    riskLevel: 'READ',
    requiresConfirmation: false,
    inputSchema: getDashboardSummarySchema,
    describeAction: () => 'Get DevOS workspace summary',
    execute: async (userId, args) => {
      const stats = await dashboardService.getStats(userId);
      if (!args.includeWeeklyProductivity) return stats;

      const weekAgo = startOfDay(subDays(new Date(), 7));
      const [weeklyLogs, completedTasksWeek, dsaSolvedWeek] = await Promise.all([
        prisma.productivityLog.findMany({
          where: { userId, date: { gte: weekAgo } },
          orderBy: { date: 'desc' },
          take: 7,
        }),
        prisma.task.count({
          where: { userId, status: 'DONE', completedAt: { gte: weekAgo } },
        }),
        prisma.dsaProblem.count({
          where: { userId, solvedAt: { gte: weekAgo } },
        }),
      ]);

      return {
        stats,
        weekly: {
          completedTasks: completedTasksWeek,
          dsaSolved: dsaSolvedWeek,
          logsCount: weeklyLogs.length,
        },
      };
    },
  },
  search_workspace: {
    name: 'search_workspace',
    description: 'Search scoped across the user tasks, jobs, notes, DSA problems, and projects.',
    riskLevel: 'READ',
    requiresConfirmation: false,
    inputSchema: searchWorkspaceSchema,
    describeAction: (args) => `Search workspace for "${args.query}"`,
    execute: async (userId, args) => {
      const q = args.query;
      const [tasks, jobs, notes, dsaProblems, projects] = await Promise.all([
        prisma.task.findMany({
          where: { userId, title: { contains: q, mode: 'insensitive' } },
          select: { id: true, title: true, status: true, priority: true, dueDate: true },
          take: 5,
        }),
        prisma.job.findMany({
          where: {
            userId,
            OR: [
              { company: { contains: q, mode: 'insensitive' } },
              { role: { contains: q, mode: 'insensitive' } },
            ],
          },
          select: { id: true, company: true, role: true, status: true },
          take: 5,
        }),
        prisma.note.findMany({
          where: {
            userId,
            OR: [
              { title: { contains: q, mode: 'insensitive' } },
              { content: { contains: q, mode: 'insensitive' } },
            ],
          },
          select: { id: true, title: true, category: true, updatedAt: true },
          take: 5,
        }),
        prisma.dsaProblem.findMany({
          where: { userId, name: { contains: q, mode: 'insensitive' } },
          select: { id: true, name: true, platform: true, difficulty: true },
          take: 5,
        }),
        prisma.project.findMany({
          where: { userId, name: { contains: q, mode: 'insensitive' } },
          select: { id: true, name: true, status: true, completionPercentage: true },
          take: 5,
        }),
      ]);

      return { tasks, jobs, notes, dsaProblems, projects };
    },
  },
};

export function getTomorrowIsoDate(): string {
  return addDays(startOfDay(new Date()), 1).toISOString();
}
