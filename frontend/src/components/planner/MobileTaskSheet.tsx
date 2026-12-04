import { useEffect, useId, useRef, useState } from 'react';
import { AlertCircle, Bell, Calendar, Clock, Loader2, Target, X } from 'lucide-react';
import type { Task, TaskPriority, TaskScope, TaskStatus } from '../../types';
import { TASK_PRIORITIES, TASK_SCOPES } from '../../lib/constants';
import { cn } from '../../lib/utils';

export interface PriorityOption {
  id: string;
  title: string;
  isActive?: boolean;
}

interface MobileTaskSheetProps {
  open: boolean;
  onClose: () => void;
  editingTask: Task | null;
  title: string;
  setTitle: (val: string) => void;
  description: string;
  setDescription: (val: string) => void;
  priority: TaskPriority;
  setPriority: (val: TaskPriority) => void;
  status: TaskStatus;
  setStatus: (val: TaskStatus) => void;
  scope: TaskScope;
  setScope: (val: TaskScope) => void;
  category: string;
  setCategory: (val: string) => void;
  dueDate: string;
  setDueDate: (val: string) => void;
  reminderAt: string;
  setReminderAt: (val: string) => void;
  estimatedHours: string;
  setEstimatedHours: (val: string) => void;
  priorityId: string;
  setPriorityId: (val: string) => void;
  priorities: PriorityOption[];
  submitting: boolean;
  onSubmit: (e: React.FormEvent) => Promise<unknown> | void;
}

const QUICK_CATEGORIES = ['DSA', 'Backend', 'Placement', 'Project', 'Learning', 'Personal'];
const DURATION_PRESETS = [
  { label: '30m', value: '0.5' },
  { label: '1h', value: '1' },
  { label: '1.5h', value: '1.5' },
  { label: '2h', value: '2' },
];

const STATUS_OPTIONS: { value: TaskStatus; label: string }[] = [
  { value: 'TODO', label: 'To Do' },
  { value: 'IN_PROGRESS', label: 'In Progress' },
  { value: 'DONE', label: 'Completed' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

function toDateStr(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function MobileTaskSheet({
  open,
  onClose,
  editingTask,
  title,
  setTitle,
  description,
  setDescription,
  priority,
  setPriority,
  status,
  setStatus,
  scope,
  setScope,
  category,
  setCategory,
  dueDate,
  setDueDate,
  reminderAt,
  setReminderAt,
  estimatedHours,
  setEstimatedHours,
  priorityId,
  setPriorityId,
  priorities,
  submitting,
  onSubmit,
}: MobileTaskSheetProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const [titleTouched, setTitleTouched] = useState(false);
  const [submitAttempted, setSubmitAttempted] = useState(false);

  const headingId = useId();
  const titleId = useId();
  const titleErrId = useId();
  const descId = useId();
  const dueDateId = useId();
  const reminderId = useId();
  const hoursId = useId();
  const priorityGoalId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      setTitleTouched(false);
      setSubmitAttempted(false);
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const titleMissing = !title.trim();
  const showTitleError = (titleTouched || submitAttempted) && titleMissing;

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitAttempted(true);
    if (titleMissing) {
      titleInputRef.current?.focus();
      return;
    }
    if (submitting) return;
    void onSubmit(e);
  };

  const todayStr = toDateStr(0);
  const tomorrowStr = toDateStr(1);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={headingId}
      onClose={onClose}
      onPointerUp={(e) => {
        const dialog = dialogRef.current;
        if (!dialog || submitting) return;
        const r = dialog.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) {
          onClose();
        }
      }}
      className="md:hidden m-0 mt-auto mx-auto w-full max-w-lg max-h-[92svh] rounded-t-[26px] border-t border-white/[0.12] bg-[#141413] p-0 text-[#F5F3EE] shadow-2xl backdrop:bg-black/75"
    >
      <form onSubmit={handleFormSubmit} noValidate className="flex flex-col max-h-[92svh]">
        {/* Sticky Header */}
        <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-3 border-b border-white/[0.08] shrink-0">
          <div>
            <h1 id={headingId} className="text-base font-semibold text-[#F5F3EE]">
              {editingTask ? 'Edit Task' : 'New Task'}
            </h1>
            <p className="text-[11px] text-stone-400 mt-0.5">
              Fields marked <span aria-hidden="true">*</span> are required.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close task form"
            className="w-11 h-11 rounded-full bg-white/[0.06] border border-white/[0.1] text-stone-300 flex items-center justify-center shrink-0 active:scale-95 transition-transform"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Fields */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Task Title (Required) */}
          <div className="space-y-1.5">
            <label htmlFor={titleId} className="block text-xs font-medium text-stone-300">
              Task Title <span aria-hidden="true" className="text-[#E5A23C]">*</span>
            </label>
            <input
              ref={titleInputRef}
              id={titleId}
              type="text"
              required
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onBlur={() => setTitleTouched(true)}
              aria-invalid={showTitleError ? 'true' : 'false'}
              aria-describedby={showTitleError ? titleErrId : undefined}
              placeholder="e.g. Solve 2 Graph mediums & review notes"
              className={cn(
                'w-full min-h-[46px] px-3.5 rounded-xl bg-white/[0.05] border text-base text-[#F5F3EE] placeholder:text-stone-500 focus:outline-none',
                showTitleError ? 'border-rose-500 focus:border-rose-400' : 'border-white/[0.12] focus:border-amber-400/60'
              )}
            />
            {showTitleError && (
              <p id={titleErrId} className="flex items-center gap-1.5 text-xs text-rose-400 mt-1">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>Error: Task title is required.</span>
              </p>
            )}
          </div>

          {/* Description */}
          <div className="space-y-1.5">
            <label htmlFor={descId} className="block text-xs font-medium text-stone-300">
              Notes / Details
            </label>
            <textarea
              id={descId}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Add acceptance criteria, links, or reminders..."
              rows={2}
              className="w-full p-3.5 rounded-xl bg-white/[0.05] border border-white/[0.12] text-base text-[#F5F3EE] placeholder:text-stone-500 focus:outline-none focus:border-amber-400/60"
            />
          </div>

          {/* Priority Segmented Pills */}
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-stone-300">Priority</span>
            <div className="grid grid-cols-4 gap-1.5">
              {TASK_PRIORITIES.map((p) => {
                const active = priority === p;
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPriority(p)}
                    aria-pressed={active}
                    className={cn(
                      'min-h-[44px] rounded-xl text-[11px] font-semibold border transition-all',
                      active
                        ? p === 'URGENT'
                          ? 'bg-rose-500/20 border-rose-400/60 text-rose-300'
                          : p === 'HIGH'
                          ? 'bg-amber-500/20 border-amber-400/60 text-[#E5A23C]'
                          : 'bg-white/[0.14] border-white/[0.25] text-[#F5F3EE]'
                        : 'bg-white/[0.04] border-white/[0.08] text-stone-400'
                    )}
                  >
                    {p}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Scope + Status (Status editable when updating an existing task) */}
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-stone-300">Schedule Scope</span>
            <div className="grid grid-cols-3 gap-1.5">
              {TASK_SCOPES.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setScope(s)}
                  aria-pressed={scope === s}
                  className={cn(
                    'min-h-[44px] rounded-xl text-xs font-semibold border transition-all',
                    scope === s
                      ? 'bg-amber-500/20 border-amber-400/50 text-[#E5A23C]'
                      : 'bg-white/[0.04] border-white/[0.08] text-stone-400'
                  )}
                >
                  {s.charAt(0) + s.slice(1).toLowerCase()}
                </button>
              ))}
            </div>
          </div>

          {editingTask && (
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-stone-300">Status</span>
              <div className="grid grid-cols-2 gap-1.5">
                {STATUS_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setStatus(opt.value)}
                    aria-pressed={status === opt.value}
                    className={cn(
                      'min-h-[44px] rounded-xl text-xs font-semibold border transition-all',
                      status === opt.value
                        ? opt.value === 'DONE'
                          ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                          : opt.value === 'IN_PROGRESS'
                          ? 'bg-violet-500/20 border-violet-400/50 text-violet-300'
                          : 'bg-white/[0.14] border-white/[0.25] text-[#F5F3EE]'
                        : 'bg-white/[0.04] border-white/[0.08] text-stone-400'
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Due Date & Quick Presets */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor={dueDateId} className="text-xs font-medium text-stone-300 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#E5A23C]" /> Due Date
              </label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setDueDate(todayStr)}
                  className={cn(
                    'px-2.5 py-1 rounded-lg text-[11px] border',
                    dueDate === todayStr
                      ? 'bg-amber-500/20 border-amber-400/50 text-[#E5A23C]'
                      : 'bg-white/[0.04] border-white/[0.08] text-stone-400'
                  )}
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => setDueDate(tomorrowStr)}
                  className={cn(
                    'px-2.5 py-1 rounded-lg text-[11px] border',
                    dueDate === tomorrowStr
                      ? 'bg-amber-500/20 border-amber-400/50 text-[#E5A23C]'
                      : 'bg-white/[0.04] border-white/[0.08] text-stone-400'
                  )}
                >
                  Tomorrow
                </button>
              </div>
            </div>
            <input
              id={dueDateId}
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-white/[0.05] border border-white/[0.12] text-base text-[#F5F3EE] focus:outline-none focus:border-amber-400/60"
            />
          </div>

          {/* Optional Reminder Datetime */}
          <div className="space-y-1.5">
            <label htmlFor={reminderId} className="text-xs font-medium text-stone-300 flex items-center gap-1.5">
              <Bell className="w-3.5 h-3.5 text-[#E5A23C]" /> Reminder (optional)
            </label>
            <input
              id={reminderId}
              type="datetime-local"
              value={reminderAt}
              onChange={(e) => setReminderAt(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-white/[0.05] border border-white/[0.12] text-base text-[#F5F3EE] focus:outline-none focus:border-amber-400/60"
            />
          </div>

          {/* Category Quick Chips + Custom Input */}
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-stone-300">Category</span>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_CATEGORIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCategory(category === c ? '' : c)}
                  className={cn(
                    'px-3 py-1.5 rounded-full text-[11px] font-medium border transition-all',
                    category === c
                      ? 'bg-amber-500/20 border-amber-400/50 text-[#E5A23C]'
                      : 'bg-white/[0.04] border-white/[0.08] text-stone-400'
                  )}
                >
                  {c}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              aria-label="Custom category"
              placeholder="Or type custom category..."
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-white/[0.05] border border-white/[0.12] text-base text-[#F5F3EE] placeholder:text-stone-500 focus:outline-none focus:border-amber-400/60"
            />
          </div>

          {/* Estimated Time & Optional Priority Goal */}
          <div className="grid grid-cols-1 gap-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor={hoursId} className="text-xs font-medium text-stone-300 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#E5A23C]" /> Time Estimate (hrs)
                </label>
                <div className="flex items-center gap-1">
                  {DURATION_PRESETS.map((d) => (
                    <button
                      key={d.value}
                      type="button"
                      onClick={() => setEstimatedHours(d.value)}
                      className={cn(
                        'px-2 py-1 rounded-lg text-[11px] border',
                        estimatedHours === d.value
                          ? 'bg-amber-500/20 border-amber-400/50 text-[#E5A23C]'
                          : 'bg-white/[0.04] border-white/[0.08] text-stone-400'
                      )}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>
              <input
                id={hoursId}
                type="number"
                inputMode="decimal"
                step="0.25"
                min="0"
                max="24"
                value={estimatedHours}
                onChange={(e) => setEstimatedHours(e.target.value)}
                placeholder="1"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-white/[0.05] border border-white/[0.12] text-base text-[#F5F3EE] focus:outline-none focus:border-amber-400/60"
              />
            </div>

            {priorities.length > 0 && (
              <div className="space-y-1.5">
                <label htmlFor={priorityGoalId} className="text-xs font-medium text-stone-300 flex items-center gap-1.5">
                  <Target className="w-3.5 h-3.5 text-[#E5A23C]" /> Link Priority Goal (optional)
                </label>
                <select
                  id={priorityGoalId}
                  value={priorityId}
                  onChange={(e) => setPriorityId(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#1c1c1a] border border-white/[0.12] text-base text-[#F5F3EE] focus:outline-none focus:border-amber-400/60"
                >
                  <option value="">None</option>
                  {priorities.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}{p.isActive ? ' (Active)' : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>

        {/* Sticky Action Bar (stays clear of keyboard & safe area) */}
        <div className="px-5 py-3 border-t border-white/[0.08] bg-[#141413] flex items-center gap-3 pb-[calc(0.9rem+env(safe-area-inset-bottom))] shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="flex-1 min-h-[48px] rounded-xl bg-white/[0.06] border border-white/[0.1] text-sm font-medium text-stone-300 active:scale-[0.98] transition-transform"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="flex-[1.5] min-h-[48px] rounded-xl bg-[#E5A23C] text-[#0D0D0C] text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60 active:scale-[0.98] transition-transform"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>
              {submitting
                ? 'Saving...'
                : editingTask
                ? 'Save Changes'
                : 'Create Task'}
            </span>
          </button>
        </div>
      </form>
    </dialog>
  );
}
