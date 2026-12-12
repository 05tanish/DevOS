import { useState } from 'react';
import { motion } from 'motion/react';
import { Target } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface RingMetric {
  id: 'tasks' | 'priority' | 'streak';
  label: string;
  valueLabel: string;
  pct: number;
  color: string;
  detail: string;
}

interface ActivityRingsBloomWidgetProps {
  tasksDone?: number;
  tasksTotal?: number;
  priorityProgress?: number;
  streakDays?: number;
  streakTarget?: number;
  badgeText?: string;
  className?: string;
}

/**
 * Bloom-inspired interactive concentric Activity Rings adapted to DevOS colors.
 * Displays real task execution, active priority progress, and commit/study streak.
 */
export function ActivityRingsBloomWidget({
  tasksDone = 5,
  tasksTotal = 7,
  priorityProgress = 68,
  streakDays = 11,
  streakTarget = 14,
  badgeText,
  className,
}: ActivityRingsBloomWidgetProps) {
  const safeTasksTotal = Math.max(tasksTotal, 1);
  const taskPct = Math.min(100, Math.round((tasksDone / safeTasksTotal) * 100));
  const priPct = Math.min(100, Math.max(0, Math.round(priorityProgress)));
  const streakPct = Math.min(100, Math.round((streakDays / Math.max(streakTarget, 1)) * 100));

  const rings: RingMetric[] = [
    {
      id: 'tasks',
      label: 'Daily Execution',
      valueLabel: `${tasksDone}/${tasksTotal}`,
      pct: taskPct,
      color: '#2563eb',
      detail: `${taskPct}% of today's planner items completed`,
    },
    {
      id: 'priority',
      label: 'Active Priority',
      valueLabel: `${priPct}%`,
      pct: priPct,
      color: '#22c55e',
      detail: `Primary queued milestone at ${priPct}% hours logged`,
    },
    {
      id: 'streak',
      label: 'Commit Streak',
      valueLabel: `${streakDays}d`,
      pct: streakPct,
      color: '#f59e0b',
      detail: `${streakDays} consecutive days (${streakTarget}d target)`,
    },
  ];

  const [selectedId, setSelectedId] = useState<RingMetric['id']>('tasks');
  const activeRing = rings.find((r) => r.id === selectedId) || rings[0];

  const radii = [54, 41, 28];

  return (
    <div
      className={cn(
        'bg-card border border-border rounded-xl p-3 flex min-w-0 flex-col gap-2 h-full overflow-hidden',
        className
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Target className="w-4 h-4 text-primary shrink-0" />
          <span className="text-xs font-semibold text-foreground truncate">Cadence Rings</span>
        </div>
        {badgeText && (
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-secondary text-muted-foreground border border-border shrink-0">
            {badgeText}
          </span>
        )}
      </div>

      <div className="flex min-h-0 min-w-0 flex-1 items-center gap-2">
        {/* Interactive Concentric SVG Rings */}
        <div className="relative w-[76px] h-[76px] shrink-0 flex items-center justify-center">
          <svg viewBox="0 0 132 132" className="w-full h-full -rotate-90">
            {rings.map((ring, idx) => {
              const r = radii[idx];
              const circumference = 2 * Math.PI * r;
              const offset = circumference - (ring.pct / 100) * circumference;
              const isSelected = ring.id === selectedId;

              return (
                <g key={ring.id}>
                  <circle
                    cx="66"
                    cy="66"
                    r={r}
                    fill="none"
                    stroke="hsl(var(--secondary))"
                    strokeWidth={8.5}
                    opacity={0.75}
                  />
                  <motion.circle
                    cx="66"
                    cy="66"
                    r={r}
                    fill="none"
                    stroke={ring.color}
                    strokeWidth={isSelected ? 9.5 : 8}
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    initial={{ strokeDashoffset: circumference }}
                    animate={{ strokeDashoffset: offset }}
                    transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
                    opacity={isSelected ? 1 : 0.78}
                  />
                </g>
              );
            })}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <span className="text-sm font-bold font-mono text-foreground tabular-nums">
              {activeRing.pct}%
            </span>
          </div>
        </div>

        {/* Interactive Legend Buttons */}
        <div className="flex-1 min-w-0 space-y-1">
          {rings.map((ring) => {
            const active = ring.id === selectedId;
            return (
              <button
                key={ring.id}
                type="button"
                onClick={() => setSelectedId(ring.id)}
                title={ring.detail}
                className={cn(
                  'w-full min-h-6 flex items-center justify-between gap-1 px-1.5 py-0.5 rounded-md border text-left text-[10px] transition-colors',
                  active
                    ? 'bg-secondary border-primary/40 text-foreground'
                    : 'bg-secondary/30 border-border/50 text-muted-foreground hover:text-foreground hover:bg-secondary/60'
                )}
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: ring.color }}
                  />
                  <span className="truncate font-medium">{ring.label}</span>
                </span>
                <span className="font-mono font-semibold text-foreground tabular-nums shrink-0">
                  {ring.valueLabel}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <span className="sr-only">{activeRing.label}: {activeRing.detail}</span>
    </div>
  );
}
