import {
  Briefcase,
  CalendarCheck,
  Check,
  Code2,
  FolderKanban,
  GraduationCap,
  Plus,
  Repeat,
  Sparkles,
  Target,
} from 'lucide-react';
import type { Task } from '../../types';
import { cn } from '../../lib/utils';
import { usePwaStore } from '../../stores/pwaStore';

interface MobilePlannerTimelineProps {
  tasks: Task[];
  loading: boolean;
  selectedDate: string;
  onSelectDate: (isoDate: string) => void;
  onToggleTask: (task: Task) => void;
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
  const dayOfWeek = base.getDay(); // 0=Sun..6=Sat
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
  onEditTask,
  onAddTask,
}: MobilePlannerTimelineProps) {
  const { openAssistant } = usePwaStore();
  const weekDays = getWeekDaysAround(selectedDate);
  const pendingTasks = tasks.filter((t) => t.status !== 'DONE' && t.status !== 'CANCELLED');
  const firstPriorityTask = pendingTasks[0];

  const recommendationCopy = firstPriorityTask
    ? `Start with "${firstPriorityTask.title}" (${firstPriorityTask.estimatedTime || 45}m estimated). ${pendingTasks.length} pending item${pendingTasks.length === 1 ? '' : 's'} left today.`
    : 'Your timeline for this day is clear. Add a focused task or ask DevOS AI to plan tomorrow.';

  return (
    <div className="space-y-4 pb-20">
      {/* 7-Day Horizontal Date Strip matching Reference Screen 3 */}
      <div className="grid grid-cols-7 gap-1 pt-0.5">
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
      ) : tasks.length === 0 ? (
        <div className="mobile-frosted-card rounded-[22px] p-7 text-center space-y-3">
          <p className="font-editorial-serif italic text-2xl text-[#F5F3EE]">No tasks for this day</p>
          <p className="text-xs text-stone-400">Tap the + button below to schedule a focused block.</p>
        </div>
      ) : (
        <div className="relative pl-1">
          {/* Vertical Spine line connecting timeline nodes */}
          <div
            className="absolute left-[58px] top-6 bottom-6 w-px bg-white/[0.1]"
            aria-hidden="true"
          />

          <div className="space-y-4">
            {tasks.map((task, idx) => {
              const isDone = task.status === 'DONE';
              const isInProgress = task.status === 'IN_PROGRESS';
              const slotTime = formatSlotTime(task, idx);
              const { Icon, ring, iconColor } = getCategoryMedallion(task.category);
              const durationText = task.estimatedTime ? `(${task.estimatedTime} min)` : '';

              return (
                <div key={task.id} className="relative flex items-center gap-3 min-h-[60px]">
                  {/* Left Time Label */}
                  <span className="w-10 text-[11px] text-stone-400 tabular-nums shrink-0 text-right">
                    {slotTime}
                  </span>

                  {/* Circular Category Medallion */}
                  <div
                    className={cn(
                      'relative z-10 w-10 h-10 rounded-full border flex items-center justify-center shrink-0 shadow-inner',
                      ring
                    )}
                    aria-hidden="true"
                  >
                    <Icon className={cn('w-4 h-4', iconColor)} />
                  </div>

                  {/* Center Task Details (tappable to edit) */}
                  <button
                    type="button"
                    onClick={() => onEditTask(task)}
                    className="flex-1 min-w-0 text-left py-1.5 pr-1 focus-visible:rounded-lg"
                  >
                    <div className="flex items-center gap-1.5 text-[11px] text-stone-400">
                      <span className="tabular-nums">{slotTime}</span>
                      {durationText && <span>{durationText}</span>}
                      {task.isRecurring && <Repeat className="w-3 h-3 text-stone-400" />}
                    </div>
                    <p
                      className={cn(
                        'text-[14px] font-medium truncate mt-0.5',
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

                  {/* Right Accessible 44x44px Touch Checkbox matching Screen 3 */}
                  <button
                    type="button"
                    onClick={() => onToggleTask(task)}
                    aria-label={
                      isDone
                        ? `Mark "${task.title}" to-do`
                        : `Advance status for "${task.title}"`
                    }
                    className="w-11 h-11 flex items-center justify-center shrink-0 rounded-xl active:scale-95 transition-transform"
                  >
                    <span
                      className={cn(
                        'w-6 h-6 rounded-[7px] border flex items-center justify-center transition-colors',
                        isDone
                          ? 'bg-[#6DB36A] border-[#7FD17C] text-[#0D0D0C]'
                          : isInProgress
                          ? 'bg-violet-500/75 border-violet-400 text-white'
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

      {/* Floating Warm-Glow Circular "+" Button matching Screen 3 */}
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
