import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Bell,
  Briefcase,
  CalendarCheck,
  Camera,
  Check,
  ChevronRight,
  Code2,
  Download,
  ExternalLink,
  Flame,
  FolderKanban,
  Plus,
  Smartphone,
  Sparkles,
  Target,
} from 'lucide-react';
import { api } from '../../lib/api';
import { cn } from '../../lib/utils';
import { installOrShowInstructions } from '../../lib/pwa';
import { usePwaStore } from '../../stores/pwaStore';
import type { Task } from '../../types';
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
  notes: { pinned: number; total: number };
  reminders?: { active: number };
  savedLinks?: { id: string; title: string; url: string | null; type: string; tags?: string[]; description?: string | null; createdAt?: string }[];
}

interface ProjectSummary {
  id: string;
  name: string;
  status: string;
  completionPercentage: number;
  nextMilestone?: string | null;
}

interface ReminderSummary {
  id: string;
  message: string;
  type: string;
  isActive: boolean;
}

interface MobileDashboardInsightsProps {
  stats: MobileDashStats;
  onRefreshStats?: () => Promise<void> | void;
}

function SegmentedArcGauge({ score }: { score: number }) {
  const totalTicks = 17;
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const activeTicks = Math.round((clamped / 100) * totalTicks);
  const cx = 70;
  const cy = 62;
  const rInner = 40;
  const rOuter = 52;

  return (
    <div className="relative flex flex-col items-center justify-center pt-1">
      <progress value={clamped} max={100} aria-label="Daily performance score" className="sr-only" />
      <svg viewBox="0 0 140 76" className="w-28 h-[62px] overflow-visible" aria-hidden="true">
        {Array.from({ length: totalTicks }).map((_, idx) => {
          const t = idx / (totalTicks - 1);
          const angleDeg = -180 + t * 180;
          const rad = (angleDeg * Math.PI) / 180;
          const x1 = cx + rInner * Math.cos(rad);
          const y1 = cy + rInner * Math.sin(rad);
          const x2 = cx + rOuter * Math.cos(rad);
          const y2 = cy + rOuter * Math.sin(rad);
          const isActive = idx < activeTicks;
          return (
            <line
              key={idx}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={isActive ? '#E5A23C' : 'rgba(255,255,255,0.16)'}
              strokeWidth="4.2"
              strokeLinecap="round"
            />
          );
        })}
      </svg>
      <span className="-mt-6 text-xl font-bold tracking-tight text-[#E5A23C] tabular-nums" aria-hidden="true">
        {clamped}
      </span>
    </div>
  );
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
  const [reminders, setReminders] = useState<ReminderSummary[]>([]);

  const loadMobileDetails = useCallback(async () => {
    if (typeof window !== 'undefined' && !window.matchMedia('(max-width: 767px)').matches) {
      return;
    }
    const [taskRes, projRes, remRes] = await Promise.allSettled([
      api.get('/planner?page=1&limit=60'),
      api.get('/projects?status=ACTIVE'),
      api.get('/reminders'),
    ]);

    if (taskRes.status === 'fulfilled') {
      setTasks(taskRes.value.data?.data?.tasks || []);
    }
    if (projRes.status === 'fulfilled') {
      setProjects(Array.isArray(projRes.value.data?.data) ? projRes.value.data.data : []);
    }
    if (remRes.status === 'fulfilled') {
      const list = Array.isArray(remRes.value.data?.data) ? remRes.value.data.data : [];
      setReminders(list.filter((r: ReminderSummary) => r.isActive));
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
      api.get('/reminders'),
    ]).then(([taskRes, projRes, remRes]) => {
      if (!active) return;
      if (taskRes.status === 'fulfilled') {
        setTasks(taskRes.value.data?.data?.tasks || []);
      }
      if (projRes.status === 'fulfilled') {
        setProjects(Array.isArray(projRes.value.data?.data) ? projRes.value.data.data : []);
      }
      if (remRes.status === 'fulfilled') {
        const list = Array.isArray(remRes.value.data?.data) ? remRes.value.data.data : [];
        setReminders(list.filter((r: ReminderSummary) => r.isActive));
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
      toast.success(nextStatus === 'DONE' ? 'Task marked as Completed' : 'Task reopened');
      await Promise.all([loadMobileDetails(), onRefreshStats?.()]);
    } catch {
      setTasks(prev);
      toast.error('Failed to update task');
    }
  };

  const totalDayTasks = Math.max(1, stats.tasks.completedToday + stats.tasks.pending);
  const taskRatio = Math.round((stats.tasks.completedToday / totalDayTasks) * 65);
  const streakBonus = stats.github.hasCommittedToday ? 20 : Math.min(15, stats.github.currentStreak * 3);
  const studyBonus = Math.min(15, Math.round((stats.learning.minutesToday / 90) * 15));
  const dailyPerformance = Math.min(100, Math.max(12, taskRatio + streakBonus + studyBonus));

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const endOfNextThreeDays = new Date(startOfToday);
  endOfNextThreeDays.setDate(endOfNextThreeDays.getDate() + 4);

  const openTasks = tasks.filter((t) => t.status === 'TODO' || t.status === 'IN_PROGRESS');
  const overdueTasks = openTasks.filter(
    (t) => t.dueDate && new Date(t.dueDate) < startOfToday
  );
  const upcomingDeadlinesCount = openTasks.filter(
    (t) =>
      t.dueDate &&
      new Date(t.dueDate) >= startOfToday &&
      new Date(t.dueDate) < endOfNextThreeDays
  ).length;

  const highlightedTasks = [...openTasks]
    .sort((a, b) => {
      const aOverdue = a.dueDate && new Date(a.dueDate) < startOfToday ? 1 : 0;
      const bOverdue = b.dueDate && new Date(b.dueDate) < startOfToday ? 1 : 0;
      if (aOverdue !== bOverdue) return bOverdue - aOverdue;
      const aP = PRIORITY_WEIGHT[a.priority] || 0;
      const bP = PRIORITY_WEIGHT[b.priority] || 0;
      if (aP !== bP) return bP - aP;
      const aDue = a.dueDate ? new Date(a.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
      const bDue = b.dueDate ? new Date(b.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
      return aDue - bDue;
    })
    .slice(0, 4);

  const totalJobs =
    stats.totalJobApplications ??
    Object.values(stats.jobs || {}).reduce((sum, n) => sum + (Number(n) || 0), 0);
  const activeJobCount =
    (stats.jobs?.APPLIED || 0) + (stats.jobs?.OA || 0) + (stats.jobs?.INTERVIEW || 0);
  const interviewCount = stats.jobs?.INTERVIEW || 0;

  const recommendationText = stats.priority?.active
    ? `Focus on "${stats.priority.active.title}" (${Math.round(stats.priority.active.progress)}% complete) with ${stats.tasks.pending} pending task${stats.tasks.pending === 1 ? '' : 's'}.`
    : stats.dsa.dueRevisions > 0
    ? `You have ${stats.dsa.dueRevisions} spaced-repetition DSA problem${stats.dsa.dueRevisions > 1 ? 's' : ''} due today. Ask AI to plan your session.`
    : overdueTasks.length > 0
    ? `${overdueTasks.length} overdue task${overdueTasks.length > 1 ? 's' : ''} need attention. Ask DevOS AI to reschedule or prioritize.`
    : `${stats.tasks.pending} pending task${stats.tasks.pending === 1 ? '' : 's'} left. Tap here to plan or capture a quick note.`;

  return (
    <div className="space-y-3.5 pb-4">
      {/* Row 1: Fast Thumb-Friendly Quick Actions (Zero Scrolling Needed) */}
      <div className="grid grid-cols-4 gap-2">
        <button
          type="button"
          onClick={() => navigate('/planner?action=new')}
          className="min-h-[60px] rounded-2xl bg-amber-500/15 border border-amber-400/35 flex flex-col items-center justify-center gap-1 text-[#E5A23C] active:scale-95 transition-transform"
        >
          <Plus className="w-4 h-4" />
          <span className="text-[11px] font-semibold">New Task</span>
        </button>
        <button
          type="button"
          onClick={openCaptureModal}
          className="min-h-[60px] rounded-2xl mobile-frosted-card flex flex-col items-center justify-center gap-1 text-[#F5F3EE] active:scale-95 transition-transform"
        >
          <Camera className="w-4 h-4 text-[#E5A23C]" />
          <span className="text-[11px] font-medium">Scan</span>
        </button>
        <button
          type="button"
          onClick={openAssistant}
          className="min-h-[60px] rounded-2xl mobile-frosted-card flex flex-col items-center justify-center gap-1 text-[#F5F3EE] active:scale-95 transition-transform"
        >
          <Sparkles className="w-4 h-4 text-emerald-400" />
          <span className="text-[11px] font-medium">Ask AI</span>
        </button>
        <Link
          to="/dsa"
          className="min-h-[60px] rounded-2xl mobile-frosted-card flex flex-col items-center justify-center gap-1 text-[#F5F3EE] active:scale-95 transition-transform"
        >
          <Code2 className="w-4 h-4 text-sky-300" />
          <span className="text-[11px] font-medium">DSA</span>
        </Link>
      </div>

      {/* Row 2: Daily Productivity Summary & Performance Dial */}
      <div className="grid grid-cols-2 gap-3">
        <Link
          to="/planner"
          className="mobile-frosted-card rounded-[22px] p-4 flex flex-col justify-between min-h-[154px] active:scale-[0.99] transition-transform"
        >
          <div className="flex items-center justify-between gap-1">
            <p className="text-[12px] font-medium text-stone-300">Today Summary</p>
            <CalendarCheck className="w-3.5 h-3.5 text-[#E5A23C]" />
          </div>
          <div className="grid grid-cols-3 gap-1 text-center my-2">
            <div>
              <p className="text-lg font-bold text-[#F5F3EE] tabular-nums">{stats.tasks.dueToday}</p>
              <p className="text-[10px] text-stone-400">Due</p>
            </div>
            <div>
              <p className="text-lg font-bold text-emerald-400 tabular-nums">{stats.tasks.completedToday}</p>
              <p className="text-[10px] text-stone-400">Done</p>
            </div>
            <div>
              <p className="text-lg font-bold text-[#E5A23C] tabular-nums">{stats.tasks.pending}</p>
              <p className="text-[10px] text-stone-400">Pending</p>
            </div>
          </div>
          <p className="text-[11px] text-stone-400 truncate">
            {overdueTasks.length > 0
              ? `${overdueTasks.length} overdue · ${upcomingDeadlinesCount} due soon`
              : `${upcomingDeadlinesCount} upcoming deadline${upcomingDeadlinesCount === 1 ? '' : 's'}`}
          </p>
        </Link>

        <Link
          to="/analytics"
          className="mobile-frosted-card rounded-[22px] p-4 flex flex-col justify-between min-h-[154px] active:scale-[0.99] transition-transform"
        >
          <p className="text-[12px] font-medium text-stone-300">Daily Score</p>
          <SegmentedArcGauge score={dailyPerformance} />
          <p className="text-[11px] text-stone-400 text-center">
            {stats.github.currentStreak}d GitHub streak
          </p>
        </Link>
      </div>

      {/* Row 3: Today's & Overdue Tasks (Interactive Completion -> COMPLETED/DONE) */}
      <div className="mobile-frosted-card rounded-[22px] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="text-xs font-semibold text-[#F5F3EE] uppercase tracking-wider">
              Focus Tasks & Deadlines
            </h2>
            {overdueTasks.length > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/15 border border-rose-500/30 text-[10px] font-semibold text-rose-300">
                <AlertCircle className="w-2.5 h-2.5" />
                {overdueTasks.length} overdue
              </span>
            )}
          </div>
          <Link
            to="/planner"
            className="text-xs font-medium text-[#E5A23C] inline-flex items-center gap-0.5 shrink-0"
          >
            <span>Open</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {highlightedTasks.length === 0 ? (
          <div className="py-3 flex items-center justify-between gap-3 text-xs text-stone-400">
            <span>All tracked tasks are completed.</span>
            <Link to="/planner?action=new" className="text-[#E5A23C] font-semibold shrink-0">
              + Add Task
            </Link>
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {highlightedTasks.map((task) => {
              const isOverdue = Boolean(task.dueDate && new Date(task.dueDate) < startOfToday);
              return (
                <div key={task.id} className="py-2 first:pt-0 last:pb-0 flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => void handleToggleDashboardTask(task)}
                    aria-label={`Mark "${task.title}" completed`}
                    className="w-10 h-10 -ml-1.5 flex items-center justify-center shrink-0 rounded-xl active:scale-95 transition-transform"
                  >
                    <span className="w-5 h-5 rounded-md border border-white/[0.22] bg-white/[0.04] flex items-center justify-center text-transparent hover:border-emerald-400">
                      <Check className="w-3 h-3" />
                    </span>
                  </button>
                  <Link to="/planner" className="flex-1 min-w-0">
                    <p className="text-[13px] font-medium text-[#F5F3EE] truncate">{task.title}</p>
                    <div className="flex items-center gap-2 text-[10px] text-stone-400 mt-0.5">
                      {isOverdue ? (
                        <span className="text-rose-300 font-medium">Overdue</span>
                      ) : task.dueDate ? (
                        <span>
                          Due {new Date(task.dueDate).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                        </span>
                      ) : (
                        <span>{task.scope.toLowerCase()}</span>
                      )}
                      {task.status === 'IN_PROGRESS' && (
                        <span className="text-violet-300 font-medium">· In Progress</span>
                      )}
                      {task.category && <span>· {task.category}</span>}
                    </div>
                  </Link>
                  <span
                    className={cn(
                      'text-[10px] px-2 py-0.5 rounded-full border shrink-0',
                      task.priority === 'URGENT'
                        ? 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                        : task.priority === 'HIGH'
                        ? 'bg-amber-500/15 border-amber-400/30 text-[#E5A23C]'
                        : 'bg-white/[0.04] border-white/[0.08] text-stone-400'
                    )}
                  >
                    {task.priority}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Row 4: DSA Practice & Job Application Activity */}
      <div className="grid grid-cols-2 gap-3">
        <Link
          to="/dsa"
          className="mobile-frosted-card rounded-[22px] p-4 space-y-2 active:scale-[0.99] transition-transform"
        >
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium text-stone-300">DSA Progress</span>
            <Code2 className="w-4 h-4 text-sky-300" />
          </div>
          <p className="text-2xl font-bold text-[#F5F3EE] tabular-nums">{stats.dsa.totalSolved}</p>
          <p className="text-[11px] text-stone-400">
            {stats.dsa.dueRevisions > 0 ? (
              <span className="text-[#E5A23C] font-medium">{stats.dsa.dueRevisions} revisions due</span>
            ) : (
              'Revisions up to date'
            )}
          </p>
        </Link>

        <Link
          to="/jobs"
          className="mobile-frosted-card rounded-[22px] p-4 space-y-2 active:scale-[0.99] transition-transform"
        >
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium text-stone-300">Job Applications</span>
            <Briefcase className="w-4 h-4 text-[#E5A23C]" />
          </div>
          <p className="text-2xl font-bold text-[#F5F3EE] tabular-nums">{totalJobs}</p>
          <p className="text-[11px] text-stone-400 truncate">
            {interviewCount > 0
              ? `${interviewCount} interview · ${activeJobCount} active`
              : `${activeJobCount} active pipeline`}
          </p>
        </Link>
      </div>


      {/* Saved Links from Extension & Vault */}
      <div className="mobile-frosted-card rounded-[22px] p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ExternalLink className="w-3.5 h-3.5 text-[#E5A23C]" />
            <span className="text-xs font-semibold text-[#F5F3EE]">
              Saved Links{stats.savedLinks && stats.savedLinks.length > 0 ? ` (${stats.savedLinks.length})` : ''}
            </span>
          </div>
          <Link to="/resources" className="text-[11px] text-[#E5A23C] font-medium">
            View All
          </Link>
        </div>
        {!stats.savedLinks || stats.savedLinks.length === 0 ? (
          <div className="py-2 flex items-center justify-between gap-2 text-xs text-stone-400">
            <span>No saved links yet. Save from extension or Resources.</span>
            <Link to="/resources" className="text-[#E5A23C] font-semibold shrink-0">
              Open
            </Link>
          </div>
        ) : (
          <div className="space-y-2">
            {stats.savedLinks.slice(0, 5).map((item) => {
              const catMatch = item.description?.match(/\[([^\]·]+?)(?:\s*·[^\]]+)?\]\s*$/);
              const cat = catMatch?.[1]?.trim() || item.type || 'Link';
              let href: string | null = null;
              if (item.url) {
                try {
                  const u = new URL(item.url);
                  if (u.protocol === 'http:' || u.protocol === 'https:') href = u.toString();
                } catch {
                  href = null;
                }
              }
              return (
                <div key={item.id} className="flex items-center justify-between gap-2 border-t border-white/10 pt-2 first:border-0 first:pt-0">
                  {href ? (
                    <a href={href} target="_blank" rel="noopener noreferrer" className="text-xs text-stone-200 hover:text-[#E5A23C] truncate flex-1 inline-flex items-center gap-1.5">
                      <ExternalLink className="w-3 h-3 shrink-0 text-stone-400" />
                      <span className="truncate">{item.title}</span>
                    </a>
                  ) : (
                    <span className="text-xs text-stone-200 truncate flex-1">{item.title}</span>
                  )}
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-stone-300 shrink-0">{cat}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Row 5: Important Projects & Active Priority Goal */}
      {(stats.priority?.active || projects.length > 0) && (
        <div className="mobile-frosted-card rounded-[22px] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-[#F5F3EE] uppercase tracking-wider">
              Goals & Important Projects
            </h2>
            <Link to="/projects" className="text-xs font-medium text-[#E5A23C] inline-flex items-center gap-0.5">
              <span>Projects</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {stats.priority?.active && (
            <Link
              to="/priority"
              className="block p-3 rounded-2xl bg-white/[0.04] border border-white/[0.08] space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="flex items-center gap-1.5 font-medium text-[#F5F3EE] truncate">
                  <Target className="w-3.5 h-3.5 text-[#E5A23C] shrink-0" />
                  <span className="truncate">{stats.priority.active.title}</span>
                </span>
                <span className="text-[#E5A23C] font-semibold tabular-nums shrink-0">
                  {Math.round(stats.priority.active.progress)}%
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#E5A23C]"
                  style={{ width: `${Math.min(100, Math.round(stats.priority.active.progress))}%` }}
                />
              </div>
            </Link>
          )}

          {projects.slice(0, 2).map((proj) => (
            <Link
              key={proj.id}
              to="/projects"
              className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-white/[0.03] border border-white/[0.06]"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <FolderKanban className="w-4 h-4 text-violet-300 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#F5F3EE] truncate">{proj.name}</p>
                  <p className="text-[10px] text-stone-400 truncate">
                    {proj.nextMilestone ? `Next: ${proj.nextMilestone}` : proj.status}
                  </p>
                </div>
              </div>
              <span className="text-xs font-semibold text-stone-300 tabular-nums shrink-0">
                {proj.completionPercentage}%
              </span>
            </Link>
          ))}
        </div>
      )}

      {/* Row 6: Reminders & GitHub Activity */}
      <div className="grid grid-cols-2 gap-3">
        <Link
          to="/settings?tab=notifications"
          className="mobile-frosted-card rounded-[22px] p-4 space-y-1.5 active:scale-[0.99] transition-transform"
        >
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium text-stone-300">Reminders</span>
            <Bell className="w-4 h-4 text-[#E5A23C]" />
          </div>
          <p className="text-xl font-bold text-[#F5F3EE] tabular-nums">
            {reminders.length || stats.reminders?.active || 0}
          </p>
          <p className="text-[10px] text-stone-400 truncate">
            {reminders[0]?.message || 'Active reminder schedules'}
          </p>
        </Link>

        <Link
          to="/github"
          className="mobile-frosted-card rounded-[22px] p-4 space-y-1.5 active:scale-[0.99] transition-transform"
        >
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium text-stone-300">GitHub Today</span>
            <Flame className="w-4 h-4 text-amber-400" />
          </div>
          <p className="text-xl font-bold text-[#F5F3EE] tabular-nums">{stats.github.todayCommits}</p>
          <p className="text-[10px] text-stone-400 truncate">
            {stats.github.totalCommits} total · Best {stats.github.longestStreak}d
          </p>
        </Link>
      </div>

      {/* Row 7: AI Recommendation */}
      <button
        type="button"
        onClick={openAssistant}
        className="w-full text-left mobile-ai-banner rounded-[22px] p-4 transition-transform active:scale-[0.99]"
      >
        <div className="flex items-center justify-between gap-2 mb-1">
          <div className="flex items-center gap-2">
            <span className="w-5 h-5 rounded-md bg-gradient-to-br from-emerald-400/25 via-sky-400/25 to-amber-400/30 border border-white/15 flex items-center justify-center">
              <Sparkles className="w-3 h-3 text-amber-300" />
            </span>
            <span className="text-xs font-semibold text-[#F5F3EE]">DevOS AI Assistant</span>
          </div>
          <ChevronRight className="w-4 h-4 text-stone-400" />
        </div>
        <p className="text-xs text-stone-300 leading-relaxed">{recommendationText}</p>
      </button>

      {/* Row 8: Install DevOS PWA Card (hidden once installed) */}
      {!isStandalone && (
        <div className="mobile-frosted-card rounded-[22px] p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full bg-amber-400/15 border border-amber-400/25 flex items-center justify-center shrink-0">
              <Smartphone className="w-4 h-4 text-[#E5A23C]" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#F5F3EE] truncate">Get DevOS Mobile App</p>
              <p className="text-[10px] text-stone-400 truncate">
                {deferredPrompt ? 'One-tap install available' : 'Install for offline & push alerts'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void installOrShowInstructions()}
            className="min-h-[44px] px-4 rounded-full bg-[#E5A23C] text-[#0D0D0C] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 active:scale-95 transition-transform"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download</span>
          </button>
        </div>
      )}
    </div>
  );
}
