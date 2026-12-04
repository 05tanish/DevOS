import { useState } from 'react';
import {
  Bell,
  Briefcase,
  CalendarCheck,
  Check,
  Code2,
  FolderKanban,
  GraduationCap,
  Play,
  Plus,
  Repeat,
  Sparkles,
  Target,
} from 'lucide-react';
import type { Task, TaskStatus } from '../../types';
import { cn } from '../../lib/utils';
import { usePwaStore } from '../../stores/pwaStore';

type MobileFilter = 'ALL' | 'PENDING' | 'IN_PROGRESS' | 'DONE';

interface MobilePlannerTimelineProps {
  tasks: Task[];
  loading: boolean;
  selectedDate: string;
  onSelectDate: (isoDate: string) => void;
  onToggleTask: (task: Task) => void;
  onSetStatus: (task: Task, status: TaskStatus) => void;
  onEditTask: (task: Task) => void;
  onAddTask: () => void;
}

function formatIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getWeekDaysAround(centerIso: string) {
  const base = new Date(`${centerIso}T12:00:00`);
  const dayOfWeek = base.getDay();
  const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const monday = new Date(base);
  monday.setDate(base.getDate() + mondayOffset);

  return Array.from({ length: 7 }).map((_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return {
      iso: formatIso(d),
      weekday: d.toLocaleDateString('en-US', { weekday: 'short' }),
      dayNum: d.getDate(),
    };
  });
}

function getCategoryMedallion(category?: string | null) {
  const lower = (category || '').toLowerCase();
  if (lower.includes('dsa')) {
    return {
      Icon: Code2,
      ring: 'bg-gradient-to-br from-sky-400/25 via-slate-700/40 to-amber-500/20 border-sky-400/30',
      iconColor: 'text-sky-300',
    };
  }
  if (lower.includes('job') || lower.includes('placement')) {
    return {
      Icon: lower.includes('placement') ? GraduationCap : Briefcase,
      ring: 'bg-gradient-to-br from-amber-400/25 via-stone-800/50 to-orange-500/20 border-amber-400/30',
      iconColor: 'text-amber-300',
    };
  }
  if (lower.includes('project')) {
    return {
      Icon: FolderKanban,
      ring: 'bg-gradient-to-br from-violet-400/25 via-stone-800/50 to-rose-400/20 border-violet-400/30',
      iconColor: 'text-violet-300',
    };
  }
  if (lower.includes('backend') || lower.includes('devops')) {
    return {
      Icon: Target,
      ring: 'bg-gradient-to-br from-emerald-400/25 via-stone-800/50 to-teal-500/20 border-emerald-400/30',
      iconColor: 'text-emerald-300',
    };
  }
  return {
    Icon: CalendarCheck,
    ring: 'bg-gradient-to-br from-stone-400/20 via-stone-800/60 to-amber-500/15 border-white/15',
    iconColor: 'text-stone-200',
  };
}

function formatSlotTime(task: Task, index: number): string {
  if (task.reminderAt) {
    const d = new Date(task.reminderAt);
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
    }
  }
  const hour = Math.min(22, 8 + index * 2);
  return `${String(hour).padStart(2, '0')}:00`;
}

export function MobilePlannerTimeline({
  tasks,
  loading,
  selectedDate,
  onSelectDate,
  onToggleTask,
  onSetStatus,
  onEditTask,
  onAddTask,
}: MobilePlannerTimelineProps) {
  const { openAssistant } = usePwaStore();
  const [filter, setFilter] = useState<MobileFilter>('ALL');

  const weekDays = getWeekDaysAround(selectedDate);
  const pendingCount = tasks.filter((t) => t.status === 'TODO' || t.status === 'IN_PROGRESS').length;
  const inProgressCount = tasks.filter((t) => t.status === 'IN_PROGRESS').length;
  const completedCount = tasks.filter((t) => t.status === 'DONE').length;

  const visibleTasks = tasks.filter((t) => {
    if (filter === 'PENDING') return t.status === 'TODO' || t.status === 'IN_PROGRESS';
    if (filter === 'IN_PROGRESS') return t.status === 'IN_PROGRESS';
    if (filter === 'DONE') return t.status === 'DONE';
    return true;
  });

  const firstPending = tasks.find((t) => t.status !== 'DONE' && t.status !== 'CANCELLED');
  const recommendationCopy = firstPending
    ? `Next priority: "${firstPending.title}" (${firstPending.estimatedTime || 45}m estimated). Tap to ask DevOS AI for help.`
    : 'Your timeline for this day is clear. Tap + Add Task to plan a focused block.';

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  return (
    <div className="space-y-4 pb-20">
      {/* Top Action Strip: Date summary + Quick New Task CTA */}
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-stone-400">
          {completedCount}/{tasks.length} completed
        </p>
        <button
          type="button"
          onClick={onAddTask}
          className="min-h-[40px] px-3.5 rounded-full bg-[#E5A23C] text-[#0D0D0C] text-xs font-semibold inline-flex items-center gap-1.5 active:scale-95 transition-transform"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Task</span>
        </button>
      </div>

      {/* 7-Day Horizontal Date Strip */}
      <div className="grid grid-cols-7 gap-1">
        {weekDays.map((day) => {
          const isSelected = day.iso === selectedDate;
          return (
            <button
              key={day.iso}
              type="button"
              onClick={() => onSelectDate(day.iso)}
              aria-pressed={isSelected}
              className={cn(
                'min-h-[58px] rounded-2xl flex flex-col items-center justify-center gap-1 transition-all',
                isSelected
                  ? 'bg-white/[0.11] border border-white/[0.14] text-[#F5F3EE] shadow-sm'
                  : 'text-stone-400 hover:bg-white/[0.04]'
              )}
            >
              <span className="text-[10px] font-medium">{day.weekday}</span>
              <span className={cn('text-sm font-semibold tabular-nums', isSelected ? 'text-white' : 'text-stone-300')}>
                {day.dayNum}
              </span>
              <span className="flex items-center gap-0.5 h-1.5" aria-hidden="true">
                {isSelected && (
                  <>
                    <span className="w-1 h-1 rounded-full bg-[#E5A23C]" />
                    <span className="w-1 h-1 rounded-full bg-emerald-400" />
                  </>
                )}
              </span>
            </button>
          );
        })}
      </div>

      {/* Status Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {(
          [
            { key: 'ALL', label: `All (${tasks.length})` },
            { key: 'PENDING', label: `Active (${pendingCount})` },
            { key: 'IN_PROGRESS', label: `In Progress (${inProgressCount})` },
            { key: 'DONE', label: `Completed (${completedCount})` },
          ] as { key: MobileFilter; label: string }[]
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilter(tab.key)}
            aria-pressed={filter === tab.key}
            className={cn(
              'min-h-[38px] px-3 rounded-full text-xs font-medium border whitespace-nowrap transition-all',
              filter === tab.key
                ? 'bg-amber-500/20 border-amber-400/50 text-[#E5A23C]'
                : 'bg-white/[0.04] border-white/[0.08] text-stone-400'
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* AI Recommendation Card */}
      <button
        type="button"
        onClick={openAssistant}
        className="w-full text-left mobile-ai-banner rounded-[20px] p-4 transition-transform active:scale-[0.99]"
      >
        <div className="flex items-center gap-2 mb-1.5">
          <span className="w-5 h-5 rounded-md bg-gradient-to-br from-emerald-400/25 via-sky-400/25 to-amber-400/30 border border-white/15 flex items-center justify-center">
            <Sparkles className="w-3 h-3 text-amber-300" />
          </span>
          <span className="text-xs font-semibold text-[#F5F3EE]">AI Recommendation</span>
        </div>
        <p className="text-xs text-stone-300 leading-relaxed">{recommendationCopy}</p>
      </button>

      {/* Vertical Timeline Feed */}
      {loading ? (
        <div className="mobile-frosted-card rounded-[20px] p-8 text-center text-xs text-stone-400">
          Loading your schedule...
        </div>
      ) : visibleTasks.length === 0 ? (
        <div className="mobile-frosted-card rounded-[22px] p-7 text-center space-y-3">
          <p className="font-editorial-serif italic text-2xl text-[#F5F3EE]">
            {tasks.length === 0 ? 'No tasks for this day' : 'No matching tasks'}
          </p>
          <p className="text-xs text-stone-400">
            {tasks.length === 0
              ? 'Tap Add Task to create a task with priority, reminder, and estimate.'
              : 'Switch the status filter above or create a new task.'}
          </p>
        </div>
      ) : (
        <div className="relative pl-1">
          <div
            className="absolute left-[58px] top-6 bottom-6 w-px bg-white/[0.1]"
            aria-hidden="true"
          />

          <div className="space-y-4">
            {visibleTasks.map((task, idx) => {
              const isDone = task.status === 'DONE';
              const isInProgress = task.status === 'IN_PROGRESS';
              const isOverdue =
                !isDone &&
                task.status !== 'CANCELLED' &&
                Boolean(task.dueDate) &&
                new Date(task.dueDate as string) < startOfToday;
              const slotTime = formatSlotTime(task, idx);
              const { Icon, ring, iconColor } = getCategoryMedallion(task.category);
              const durationText = task.estimatedTime ? `(${task.estimatedTime}m)` : '';

              return (
                <div key={task.id} className="relative flex items-start gap-3 min-h-[64px]">
                  {/* Left Time Label */}
                  <span className="w-10 pt-2.5 text-[11px] text-stone-400 tabular-nums shrink-0 text-right">
                    {slotTime}
                  </span>

                  {/* Circular Category Medallion */}
                  <div
                    className={cn(
                      'relative z-10 mt-0.5 w-10 h-10 rounded-full border flex items-center justify-center shrink-0 shadow-inner',
                      ring
                    )}
                    aria-hidden="true"
                  >
                    <Icon className={cn('w-4 h-4', iconColor)} />
                  </div>

                  {/* Center Task Details */}
                  <div className="flex-1 min-w-0">
                    <button
                      type="button"
                      onClick={() => onEditTask(task)}
                      className="w-full text-left py-1 pr-1 focus-visible:rounded-lg"
                    >
                      <div className="flex items-center gap-1.5 text-[11px] text-stone-400 flex-wrap">
                        <span className="tabular-nums">{slotTime}</span>
                        {durationText && <span>{durationText}</span>}
                        {task.reminderAt && <Bell className="w-3 h-3 text-[#E5A23C]" />}
                        {task.isRecurring && <Repeat className="w-3 h-3 text-stone-400" />}
                        {isDone && (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 text-[10px] font-semibold">
                            Completed
                          </span>
                        )}
                        {isInProgress && (
                          <span className="px-1.5 py-0.5 rounded bg-violet-500/15 text-violet-300 border border-violet-400/30 text-[10px] font-semibold">
                            In Progress
                          </span>
                        )}
                        {isOverdue && (
                          <span className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/30 text-[10px] font-semibold">
                            Overdue
                          </span>
                        )}
                      </div>
                      <p
                        className={cn(
                          'text-[14px] font-medium mt-0.5 leading-snug break-words',
                          isDone ? 'text-stone-400 line-through' : 'text-[#F5F3EE]'
                        )}
                      >
                        {task.title}
                      </p>
                      <div className="flex items-center gap-2 mt-0.5 text-[10px] text-stone-400">
                        {task.category && <span>{task.category}</span>}
                        {task.priority !== 'LOW' && (
                          <span
                            className={cn(
                              task.priority === 'URGENT'
                                ? 'text-rose-400'
                                : task.priority === 'HIGH'
                                ? 'text-[#E5A23C]'
                                : 'text-stone-400'
                            )}
                          >
                            · {task.priority.toLowerCase()}
                          </span>
                        )}
                      </div>
                    </button>

                    {/* Explicit "Start / In Progress" toggle separate from completion */}
                    {!isDone && task.status !== 'CANCELLED' && (
                      <button
                        type="button"
                        onClick={() => onSetStatus(task, isInProgress ? 'TODO' : 'IN_PROGRESS')}
                        className={cn(
                          'mt-1 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-medium border transition-colors',
                          isInProgress
                            ? 'bg-violet-500/20 border-violet-400/40 text-violet-200'
                            : 'bg-white/[0.04] border-white/[0.08] text-stone-400 hover:text-stone-200'
                        )}
                      >
                        <Play className="w-2.5 h-2.5" />
                        <span>{isInProgress ? 'Working on it' : 'Mark In Progress'}</span>
                      </button>
                    )}
                  </div>

                  {/* Right Accessible 44x44px Completion Checkbox (toggles DONE / Completed vs TODO) */}
                  <button
                    type="button"
                    onClick={() => onToggleTask(task)}
                    aria-label={
                      isDone
                        ? `Mark "${task.title}" incomplete`
                        : `Mark "${task.title}" completed`
                    }
                    className="w-11 h-11 flex items-center justify-center shrink-0 rounded-xl active:scale-95 transition-transform"
                  >
                    <span
                      className={cn(
                        'w-6 h-6 rounded-[7px] border flex items-center justify-center transition-colors',
                        isDone
                          ? 'bg-[#6DB36A] border-[#7FD17C] text-[#0D0D0C]'
                          : 'bg-white/[0.04] border-white/[0.16] text-transparent'
                      )}
                    >
                      <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Floating Warm-Glow Circular "+" Button */}
      <button
        type="button"
        onClick={onAddTask}
        aria-label="Create new task"
        className="mobile-fab-glow fixed right-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] z-30 w-14 h-14 rounded-full flex items-center justify-center text-[#F5F3EE] active:scale-95 transition-transform"
      >
        <Plus className="w-6 h-6" />
      </button>
    </div>
  );
}
