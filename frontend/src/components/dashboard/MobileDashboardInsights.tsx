import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Briefcase,
  CalendarCheck,
  Camera,
  Check,
  ChevronRight,
  Download,
  FolderKanban,
  Mail,
  Plus,
  Smartphone,
  Sparkles,
  Target,
} from 'lucide-react';
import { api } from '../../lib/api';
import { cn } from '../../lib/utils';
import { installOrShowInstructions } from '../../lib/pwa';
import { navigateWithTransition } from '../../lib/viewTransition';
import { usePwaStore } from '../../stores/pwaStore';
import type { EmailEnquiry, Task } from '../../types';
import {
  MobileAmbientBanner,
  MobileEmptyState,
  MobileMetricStrip,
  MobileSectionHeader,
} from '../mobile/LivingPrimitives';
import { toast } from 'sonner';

export interface MobileDashStats {
  priority?: {
    active: {
      id: string;
      title: string;
      progress: number;
      estimatedTotalHours: number;
      hoursCompleted: number;
      dailyHoursAlloc: number;
    } | null;
    next: { id: string; title: string; priorityLevel: string } | null;
  };
  tasks: { dueToday: number; completedToday: number; pending: number };
  dsa: { totalSolved: number; dueRevisions: number };
  github: {
    currentStreak: number;
    longestStreak: number;
    totalCommits: number;
    todayCommits: number;
    hasCommittedToday: boolean;
  };
  learning: { minutesToday: number };
  jobs: Record<string, number>;
  totalJobApplications?: number;
  emailEnquiries?: {
    total: number;
    repliesReceived: number;
    followUpsRequired: number;
  };
  notes: { pinned: number; total: number };
  reminders?: { active: number };
}

interface ProjectSummary {
  id: string;
  name: string;
  status: string;
  completionPercentage: number;
  nextMilestone?: string | null;
}

interface MobileDashboardInsightsProps {
  stats: MobileDashStats;
  onRefreshStats?: () => Promise<void> | void;
}

const PRIORITY_WEIGHT: Record<string, number> = {
  URGENT: 4,
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1,
};

export function MobileDashboardInsights({ stats, onRefreshStats }: MobileDashboardInsightsProps) {
  const navigate = useNavigate();
  const { openCaptureModal, openAssistant, isStandalone, deferredPrompt } = usePwaStore();

  const [tasks, setTasks] = useState<Task[]>([]);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [overdueEnquiriesCount, setOverdueEnquiriesCount] = useState(0);
  const [dismissedInsightKey, setDismissedInsightKey] = useState<string | null>(null);

  const loadMobileDetails = useCallback(async () => {
    if (typeof window !== 'undefined' && !window.matchMedia('(max-width: 767px)').matches) {
      return;
    }
    const [taskRes, projRes, enqRes] = await Promise.allSettled([
      api.get('/planner?page=1&limit=60'),
      api.get('/projects?status=ACTIVE'),
      api.get('/email-enquiries?overdue=true&limit=10'),
    ]);

    if (taskRes.status === 'fulfilled') {
      setTasks(taskRes.value.data?.data?.tasks || []);
    }
    if (projRes.status === 'fulfilled') {
      setProjects(Array.isArray(projRes.value.data?.data) ? projRes.value.data.data : []);
    }
    if (enqRes.status === 'fulfilled') {
      const list = (enqRes.value.data?.data?.enquiries || []) as EmailEnquiry[];
      setOverdueEnquiriesCount(list.length);
    }
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined' && !window.matchMedia('(max-width: 767px)').matches) {
      return;
    }
    let active = true;
    Promise.allSettled([
      api.get('/planner?page=1&limit=60'),
      api.get('/projects?status=ACTIVE'),
      api.get('/email-enquiries?overdue=true&limit=10'),
    ]).then(([taskRes, projRes, enqRes]) => {
      if (!active) return;
      if (taskRes.status === 'fulfilled') {
        setTasks(taskRes.value.data?.data?.tasks || []);
      }
      if (projRes.status === 'fulfilled') {
        setProjects(Array.isArray(projRes.value.data?.data) ? projRes.value.data.data : []);
      }
      if (enqRes.status === 'fulfilled') {
        const list = (enqRes.value.data?.data?.enquiries || []) as EmailEnquiry[];
        setOverdueEnquiriesCount(list.length);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const handleToggleDashboardTask = async (task: Task) => {
    const nextStatus = task.status === 'DONE' ? 'TODO' : 'DONE';
    const prev = tasks;
    setTasks((cur) => cur.map((t) => (t.id === task.id ? { ...t, status: nextStatus } : t)));
    try {
      await api.patch(`/planner/${task.id}`, { status: nextStatus });
      toast.success(nextStatus === 'DONE' ? 'Task completed' : 'Task reopened');
      await Promise.all([loadMobileDetails(), onRefreshStats?.()]);
    } catch {
      setTasks(prev);
      toast.error('Failed to update task');
    }
  };

  const todayStart = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }, []);

  const openTasks = useMemo(
    () => tasks.filter((t) => t.status === 'TODO' || t.status === 'IN_PROGRESS'),
    [tasks]
  );

  const overdueTasks = useMemo(
    () => openTasks.filter((t) => t.dueDate && new Date(t.dueDate) < todayStart),
    [openTasks, todayStart]
  );

  const timelineTasks = useMemo(() => {
    return [...openTasks]
      .sort((a, b) => {
        const aOver = a.dueDate && new Date(a.dueDate) < todayStart ? 1 : 0;
        const bOver = b.dueDate && new Date(b.dueDate) < todayStart ? 1 : 0;
        if (aOver !== bOver) return bOver - aOver;
        const aInProg = a.status === 'IN_PROGRESS' ? 1 : 0;
        const bInProg = b.status === 'IN_PROGRESS' ? 1 : 0;
        if (aInProg !== bInProg) return bInProg - aInProg;
        const aP = PRIORITY_WEIGHT[a.priority] || 0;
        const bP = PRIORITY_WEIGHT[b.priority] || 0;
        if (aP !== bP) return bP - aP;
        const aDue = a.dueDate ? new Date(a.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
        const bDue = b.dueDate ? new Date(b.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
        return aDue - bDue;
      })
      .slice(0, 4);
  }, [openTasks, todayStart]);

  const activePriority = stats.priority?.active || null;
  const leadTask = timelineTasks[0] || null;
  const activeProject = projects[0] || null;

  // Ambient intelligence (strictly grounded in live API state)
  const ambientInsight = useMemo(() => {
    if (overdueEnquiriesCount > 0) {
      return {
        key: `enq-${overdueEnquiriesCount}`,
        title: 'Outreach Follow-up',
        message: `${overdueEnquiriesCount} company email ${overdueEnquiriesCount === 1 ? 'enquiry has' : 'enquiries have'} an overdue follow-up date.`,
        actionLabel: 'Review Enquiries',
        tone: 'rose' as const,
        onAction: () => navigateWithTransition(navigate, '/email-enquiries'),
      };
    }
    if (stats.dsa.dueRevisions > 0) {
      return {
        key: `dsa-${stats.dsa.dueRevisions}`,
        title: 'Spaced Revision Ready',
        message: `${stats.dsa.dueRevisions} DSA ${stats.dsa.dueRevisions === 1 ? 'problem is' : 'problems are'} due for review today.`,
        actionLabel: 'Start Revision',
        tone: 'sky' as const,
        onAction: () => navigateWithTransition(navigate, '/dsa'),
      };
    }
    if (overdueTasks.length > 0) {
      return {
        key: `tasks-${overdueTasks.length}`,
        title: 'Schedule Attention',
        message: `${overdueTasks.length} overdue ${overdueTasks.length === 1 ? 'task needs' : 'tasks need'} rescheduling or completion.`,
        actionLabel: 'Open Timeline',
        tone: 'amber' as const,
        onAction: () => navigateWithTransition(navigate, '/planner'),
      };
    }
    if (activeProject?.nextMilestone) {
      return {
        key: `proj-${activeProject.id}`,
        title: 'Project Momentum',
        message: `Next milestone for ${activeProject.name}: "${activeProject.nextMilestone}".`,
        actionLabel: 'Open Project',
        tone: 'emerald' as const,
        onAction: () => navigateWithTransition(navigate, '/projects'),
      };
    }
    return {
      key: 'ai-brief',
      title: 'Ambient Intelligence',
      message: 'Ask DevOS AI to review your pipeline, plan today, or capture a quick note.',
      actionLabel: 'Open AI',
      tone: 'amber' as const,
      onAction: openAssistant,
    };
  }, [overdueEnquiriesCount, stats.dsa.dueRevisions, overdueTasks.length, activeProject, navigate, openAssistant]);

  const totalJobs =
    stats.totalJobApplications ??
    Object.values(stats.jobs || {}).reduce((sum, n) => sum + (Number(n) || 0), 0);
  const activeJobCount =
    (stats.jobs?.APPLIED || 0) + (stats.jobs?.OA || 0) + (stats.jobs?.INTERVIEW || 0);
  const totalEnquiries = stats.emailEnquiries?.total || 0;
  const repliesReceived = stats.emailEnquiries?.repliesReceived || 0;
  const followUpsRequired = stats.emailEnquiries?.followUpsRequired || 0;

  return (
    <div className="space-y-6 pb-4">
      {/* 1. FOCUS AREA — Composed Hero Spotlight */}
      <section aria-label="Current Focus" className="os-surface-elevated rounded-[22px] p-4 space-y-3.5">
        {activePriority ? (
          <>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#E4A84B]">
                <Target className="w-3.5 h-3.5" aria-hidden="true" />
                Active Focus Pillar
              </span>
              <span className="text-xs font-mono font-semibold text-[#E4A84B] tabular-nums">
                {Math.round(activePriority.progress)}%
              </span>
            </div>

            <div>
              <h2 className="text-[19px] leading-snug font-semibold text-[#F3F1EC]">
                {activePriority.title}
              </h2>
              <p className="text-xs text-[#9B9993] mt-1">
                {Math.max(activePriority.estimatedTotalHours - activePriority.hoursCompleted, 0).toFixed(1)}h remaining · {activePriority.dailyHoursAlloc}h/day pace
              </p>
            </div>

            <div className="h-1.5 rounded-full bg-white/[0.07] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#E4A84B] transition-[width] duration-300"
                style={{ width: `${Math.min(100, Math.round(activePriority.progress))}%` }}
              />
            </div>

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => navigateWithTransition(navigate, '/priority')}
                className="min-h-[42px] px-4 rounded-full bg-[#E4A84B] text-[#0E0F11] text-xs font-semibold inline-flex items-center gap-1.5 active:scale-[0.98] transition-transform"
              >
                <span>Continue Focus</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              {stats.priority?.next && (
                <span className="text-[11px] text-[#8C8A84] truncate max-w-[48%]">
                  Next: {stats.priority.next.title}
                </span>
              )}
            </div>
          </>
        ) : leadTask ? (
          <>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#E4A84B]">
                <CalendarCheck className="w-3.5 h-3.5" aria-hidden="true" />
                Up Next
              </span>
              <span className="text-[11px] font-mono text-[#9B9993]">{leadTask.priority}</span>
            </div>
            <div>
              <h2 className="text-[19px] leading-snug font-semibold text-[#F3F1EC]">{leadTask.title}</h2>
              <p className="text-xs text-[#9B9993] mt-1">
                {leadTask.dueDate
                  ? `Due ${new Date(leadTask.dueDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`
                  : 'No active priority pillar set — working from your task queue.'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => navigateWithTransition(navigate, '/planner')}
                className="min-h-[42px] px-4 rounded-full bg-[#E4A84B] text-[#0E0F11] text-xs font-semibold inline-flex items-center gap-1.5 active:scale-[0.98] transition-transform"
              >
                <span>Open Timeline</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => navigateWithTransition(navigate, '/priority')}
                className="min-h-[42px] px-3.5 rounded-full bg-white/[0.05] border border-white/[0.08] text-xs font-medium text-[#C7C4BC]"
              >
                Set Pillar
              </button>
            </div>
          </>
        ) : (
          <div className="py-2 space-y-3">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#9B9993]">
              <Target className="w-3.5 h-3.5 text-[#E4A84B]" aria-hidden="true" />
              Clear Focus Canvas
            </span>
            <p className="text-sm text-[#D7D4CC]">
              No active priority pillar or pending task is demanding attention right now.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => navigateWithTransition(navigate, '/priority')}
                className="min-h-[42px] px-4 rounded-full bg-[#E4A84B] text-[#0E0F11] text-xs font-semibold inline-flex items-center gap-1.5"
              >
                Set Focus Pillar
              </button>
              <button
                type="button"
                onClick={() => navigateWithTransition(navigate, '/planner?action=new')}
                className="min-h-[42px] px-3.5 rounded-full bg-white/[0.05] border border-white/[0.08] text-xs font-medium text-[#F3F1EC]"
              >
                + Add Task
              </button>
            </div>
          </div>
        )}
      </section>

      {/* 2. AMBIENT INTELLIGENCE — Dismissible Real Signal */}
      {dismissedInsightKey !== ambientInsight.key && (
        <MobileAmbientBanner
          title={ambientInsight.title}
          message={ambientInsight.message}
          actionLabel={ambientInsight.actionLabel}
          onAction={ambientInsight.onAction}
          tone={ambientInsight.tone}
          onDismiss={() => setDismissedInsightKey(ambientInsight.key)}
        />
      )}

      {/* 3. DAILY TIMELINE — Architectural Hairline List */}
      <section aria-label="Daily Timeline" className="space-y-2.5">
        <MobileSectionHeader
          title="Daily Timeline"
          meta={overdueTasks.length > 0 ? `${overdueTasks.length} overdue` : `${openTasks.length} open`}
          action={
            <Link
              to="/planner"
              className="text-xs font-medium text-[#E4A84B] inline-flex items-center gap-0.5"
            >
              <span>Timeline</span>
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          }
        />

        {timelineTasks.length === 0 ? (
          <MobileEmptyState
            icon={CalendarCheck}
            title="Nothing blocking today"
            description="Your active task timeline is clear. Plan a task or use Smart Capture."
            actionLabel="Add Task"
            onAction={() => navigateWithTransition(navigate, '/planner?action=new')}
          />
        ) : (
          <div className="os-surface rounded-2xl overflow-hidden os-hairline-list">
            {timelineTasks.map((task) => {
              const isOverdue = Boolean(task.dueDate && new Date(task.dueDate) < todayStart);
              const isDone = task.status === 'DONE';
              const isInProgress = task.status === 'IN_PROGRESS';

              return (
                <div
                  key={task.id}
                  className="px-3.5 py-3 flex items-center gap-3"
                >
                  <button
                    type="button"
                    onClick={() => handleToggleDashboardTask(task)}
                    aria-label={isDone ? `Reopen ${task.title}` : `Complete ${task.title}`}
                    className={cn(
                      'w-10 h-10 -ml-1 rounded-full flex items-center justify-center shrink-0 transition-colors',
                      isDone ? 'text-emerald-400' : 'text-[#9B9993]'
                    )}
                  >
                    <span
                      className={cn(
                        'w-5 h-5 rounded-full border flex items-center justify-center',
                        isDone
                          ? 'bg-emerald-400/20 border-emerald-400 text-emerald-300'
                          : isInProgress
                          ? 'border-[#E4A84B] bg-[#E4A84B]/15'
                          : 'border-white/[0.25]'
                      )}
                    >
                      {isDone && <Check className="w-3 h-3" aria-hidden="true" />}
                      {isInProgress && !isDone && (
                        <span className="w-2 h-2 rounded-full bg-[#E4A84B]" aria-hidden="true" />
                      )}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => navigateWithTransition(navigate, '/planner')}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p
                      className={cn(
                        'text-sm font-medium truncate',
                        isDone ? 'line-through text-[#6D6C68]' : 'text-[#F3F1EC]'
                      )}
                    >
                      {task.title}
                    </p>
                    <div className="flex items-center gap-2 text-[11px] text-[#8C8A84] mt-0.5">
                      {task.category && <span>{task.category}</span>}
                      {task.dueDate && (
                        <span className={cn(isOverdue && 'text-rose-400 font-medium')}>
                          {isOverdue ? 'Overdue · ' : ''}
                          {new Date(task.dueDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                        </span>
                      )}
                    </div>
                  </button>

                  <span
                    className={cn(
                      'text-[10px] font-mono uppercase px-2 py-0.5 rounded-full border shrink-0',
                      task.priority === 'URGENT'
                        ? 'border-rose-400/30 text-rose-300 bg-rose-500/10'
                        : task.priority === 'HIGH'
                        ? 'border-[#E4A84B]/30 text-[#E4A84B] bg-[#E4A84B]/10'
                        : 'border-white/[0.08] text-[#8C8A84]'
                    )}
                  >
                    {task.priority}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 4. PROGRESS PULSE & SEPARATE CAREER SIGNALS */}
      <section aria-label="Progress and Career Pulse" className="space-y-3">
        <MobileSectionHeader title="System Pulse" />

        <MobileMetricStrip
          items={[
            {
              label: 'Tasks Done',
              value: `${stats.tasks.completedToday}/${Math.max(stats.tasks.dueToday, stats.tasks.completedToday)}`,
              tone: stats.tasks.completedToday > 0 ? 'emerald' : 'default',
            },
            {
              label: 'DSA Solved',
              value: stats.dsa.totalSolved,
              tone: stats.dsa.dueRevisions > 0 ? 'amber' : 'sky',
            },
            {
              label: 'GH Streak',
              value: `${stats.github.currentStreak}d`,
              tone: stats.github.hasCommittedToday ? 'emerald' : 'default',
            },
          ]}
        />

        {/* Separate Career Signals (Applications vs Email Enquiries never merged) */}
        <div className="os-surface rounded-2xl overflow-hidden os-hairline-list">
          <Link
            to="/jobs"
            className="px-3.5 py-3 flex items-center justify-between gap-3 active:bg-white/[0.04]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-[#E4A84B]/12 border border-[#E4A84B]/25 flex items-center justify-center shrink-0">
                <Briefcase className="w-4 h-4 text-[#E4A84B]" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#F3F1EC]">Job Applications</p>
                <p className="text-[11px] text-[#8C8A84] truncate">
                  {activeJobCount} active pipeline · {(stats.jobs?.INTERVIEW || 0)} interview
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-base font-semibold font-mono text-[#F3F1EC] tabular-nums">{totalJobs}</span>
              <ChevronRight className="w-4 h-4 text-[#6D6C68]" aria-hidden="true" />
            </div>
          </Link>

          <Link
            to="/email-enquiries"
            className="px-3.5 py-3 flex items-center justify-between gap-3 active:bg-white/[0.04]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-sky-500/12 border border-sky-400/25 flex items-center justify-center shrink-0">
                <Mail className="w-4 h-4 text-sky-300" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#F3F1EC]">Email Enquiries</p>
                <p className="text-[11px] text-[#8C8A84] truncate">
                  {repliesReceived} replied · {followUpsRequired} follow-up required
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-base font-semibold font-mono text-[#F3F1EC] tabular-nums">{totalEnquiries}</span>
              <ChevronRight className="w-4 h-4 text-[#6D6C68]" aria-hidden="true" />
            </div>
          </Link>

          {activeProject && (
            <Link
              to="/projects"
              className="px-3.5 py-3 flex items-center justify-between gap-3 active:bg-white/[0.04]"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-violet-500/12 border border-violet-400/25 flex items-center justify-center shrink-0">
                  <FolderKanban className="w-4 h-4 text-violet-300" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#F3F1EC] truncate">{activeProject.name}</p>
                  <p className="text-[11px] text-[#8C8A84] truncate">
                    {activeProject.nextMilestone ? `Next: ${activeProject.nextMilestone}` : activeProject.status}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs font-semibold font-mono text-[#9B9993] tabular-nums">
                  {activeProject.completionPercentage}%
                </span>
                <ChevronRight className="w-4 h-4 text-[#6D6C68]" aria-hidden="true" />
              </div>
            </Link>
          )}
        </div>
      </section>

      {/* 5. QUICK CAPTURE STRIP */}
      <section aria-label="Quick Capture Actions" className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => navigateWithTransition(navigate, '/planner?action=new')}
          className="min-h-[48px] px-3 rounded-2xl bg-[#151619] border border-white/[0.08] flex items-center justify-center gap-1.5 text-xs font-medium text-[#F3F1EC] active:scale-[0.98] transition-transform"
        >
          <Plus className="w-3.5 h-3.5 text-[#E4A84B]" aria-hidden="true" />
          <span>New Task</span>
        </button>
        <button
          type="button"
          onClick={openCaptureModal}
          className="min-h-[48px] px-3 rounded-2xl bg-[#151619] border border-white/[0.08] flex items-center justify-center gap-1.5 text-xs font-medium text-[#F3F1EC] active:scale-[0.98] transition-transform"
        >
          <Camera className="w-3.5 h-3.5 text-[#E4A84B]" aria-hidden="true" />
          <span>Capture</span>
        </button>
        <button
          type="button"
          onClick={openAssistant}
          className="min-h-[48px] px-3 rounded-2xl bg-[#151619] border border-white/[0.08] flex items-center justify-center gap-1.5 text-xs font-medium text-[#F3F1EC] active:scale-[0.98] transition-transform"
        >
          <Sparkles className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
          <span>Voice / AI</span>
        </button>
      </section>

      {/* 6. PWA INSTALL BAR (Hidden once installed standalone) */}
      {!isStandalone && (
        <div className="os-surface rounded-2xl p-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-full bg-[#E4A84B]/12 border border-[#E4A84B]/25 flex items-center justify-center shrink-0">
              <Smartphone className="w-4 h-4 text-[#E4A84B]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#F3F1EC] truncate">Install DevOS PWA</p>
              <p className="text-[11px] text-[#8C8A84] truncate">
                {deferredPrompt ? 'One-tap standalone install ready' : 'Offline shell & push notifications'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void installOrShowInstructions()}
            className="min-h-[42px] px-3.5 rounded-full bg-[#E4A84B] text-[#0E0F11] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 active:scale-95 transition-transform"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Install</span>
          </button>
        </div>
      )}
    </div>
  );
}
