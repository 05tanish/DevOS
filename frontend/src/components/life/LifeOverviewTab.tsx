import { Flame, Droplets, Footprints, Dumbbell, Smartphone, Plus, CheckCircle2, Clock, XCircle } from 'lucide-react';
import type { LifeOverviewResponse, WorkoutStatus } from '../../types/life';
import { Button } from '../ui/button';
import { Badge } from '../ui/badge';
import { cn } from '../../lib/utils';

interface Props {
  overview: LifeOverviewResponse;
  onQuickWater: (amountMl: number) => void;
  onUpdateWorkoutStatus: (id: string, status: WorkoutStatus) => void;
  onNavigateTab: (tab: 'overview' | 'nutrition' | 'water' | 'activity' | 'screentime' | 'settings') => void;
}

export function LifeOverviewTab({
  overview,
  onQuickWater,
  onUpdateWorkoutStatus,
  onNavigateTab,
}: Props) {
  const { profile, summary, workouts } = overview;

  const calPct = Math.min(Math.round((summary.caloriesConsumed / Math.max(profile.calorieGoal, 1)) * 100), 100);
  const waterPct = Math.min(Math.round((summary.waterTotalMl / Math.max(profile.waterGoalMl, 1)) * 100), 100);
  const stepsPct = Math.min(Math.round((summary.steps / Math.max(profile.stepsGoal, 1)) * 100), 100);
  const screenPct = Math.min(Math.round((summary.screenTimeMinutes / Math.max(summary.screenTimeLimitMin, 1)) * 100), 100);

  return (
    <div className="space-y-4">
      {/* Daily Pulse Hero Cards */}
      <div className="grid grid-cols-2 gap-3">
        {/* Calories */}
        <button
          type="button"
          onClick={() => onNavigateTab('nutrition')}
          className="text-left rounded-2xl p-4 mobile-frosted-card hover:border-amber-400/35 transition-all active:scale-[0.98] space-y-2.5"
        >
          <div className="flex items-center justify-between gap-1">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-400">
              <Flame className="w-3.5 h-3.5" /> Calories
            </span>
            <Badge variant="outline" className="text-[9px] px-1.5 py-0 border-amber-400/30 text-amber-300">
              Est.
            </Badge>
          </div>
          <div>
            <p className="text-2xl font-bold text-[#F5F3EE] tabular-nums">{summary.caloriesConsumed}</p>
            <p className="text-[11px] text-stone-400">of {profile.calorieGoal} kcal</p>
          </div>
          <div className="h-1.5 w-full rounded-full bg-white/[0.07] overflow-hidden">
            <div className="h-full rounded-full bg-amber-400 transition-all" style={{ width: `${calPct}%` }} />
          </div>
        </button>

        {/* Hydration */}
        <div className="rounded-2xl p-4 mobile-frosted-card space-y-2.5">
          <button
            type="button"
            onClick={() => onNavigateTab('water')}
            className="w-full text-left space-y-2"
          >
            <div className="flex items-center justify-between gap-1">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-sky-400">
                <Droplets className="w-3.5 h-3.5" /> Hydration
              </span>
              <span className="text-[10px] font-mono text-sky-300">{waterPct}%</span>
            </div>
            <div>
              <p className="text-2xl font-bold text-[#F5F3EE] tabular-nums">{summary.waterTotalMl}<span className="text-xs font-normal text-stone-400 ml-1">ml</span></p>
              <p className="text-[11px] text-stone-400">Goal {profile.waterGoalMl} ml</p>
            </div>
          </button>
          <div className="flex items-center gap-1.5 pt-0.5">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => onQuickWater(250)}
              className="h-7 flex-1 text-[11px] bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-400/25"
            >
              +250ml
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => onQuickWater(500)}
              className="h-7 flex-1 text-[11px] bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-400/25"
            >
              +500ml
            </Button>
          </div>
        </div>

        {/* Steps & Movement */}
        <button
          type="button"
          onClick={() => onNavigateTab('activity')}
          className="text-left rounded-2xl p-4 mobile-frosted-card hover:border-emerald-400/35 transition-all active:scale-[0.98] space-y-2.5"
        >
          <div className="flex items-center justify-between gap-1">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
              <Footprints className="w-3.5 h-3.5" /> Steps
            </span>
            <span className="text-[10px] font-mono text-emerald-300">{summary.walkingMinutes}m walk</span>
          </div>
          <div>
            <p className="text-2xl font-bold text-[#F5F3EE] tabular-nums">{summary.steps.toLocaleString()}</p>
            <p className="text-[11px] text-stone-400">Goal {profile.stepsGoal.toLocaleString()}</p>
          </div>
          <div className="h-1.5 w-full rounded-full bg-white/[0.07] overflow-hidden">
            <div className="h-full rounded-full bg-emerald-400 transition-all" style={{ width: `${stepsPct}%` }} />
          </div>
        </button>

        {/* Screen Time */}
        <button
          type="button"
          onClick={() => onNavigateTab('screentime')}
          className="text-left rounded-2xl p-4 mobile-frosted-card hover:border-violet-400/35 transition-all active:scale-[0.98] space-y-2.5"
        >
          <div className="flex items-center justify-between gap-1">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-violet-400">
              <Smartphone className="w-3.5 h-3.5" /> Screen Time
            </span>
            <span className={cn('text-[10px] font-mono', screenPct > 100 ? 'text-rose-400' : 'text-violet-300')}>
              {screenPct}%
            </span>
          </div>
          <div>
            <p className="text-2xl font-bold text-[#F5F3EE] tabular-nums">
              {Math.floor(summary.screenTimeMinutes / 60)}h {summary.screenTimeMinutes % 60}m
            </p>
            <p className="text-[11px] text-stone-400">
              Limit {Math.floor(summary.screenTimeLimitMin / 60)}h {summary.screenTimeLimitMin % 60}m
            </p>
          </div>
          <div className="h-1.5 w-full rounded-full bg-white/[0.07] overflow-hidden">
            <div
              className={cn('h-full rounded-full transition-all', screenPct > 100 ? 'bg-rose-400' : 'bg-violet-400')}
              style={{ width: `${Math.min(screenPct, 100)}%` }}
            />
          </div>
        </button>
      </div>

      {/* Macros Snapshot */}
      <div className="rounded-2xl p-4 mobile-frosted-card space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-400">Today&apos;s Macronutrients</h3>
          <button
            type="button"
            onClick={() => onNavigateTab('nutrition')}
            className="text-xs font-medium text-amber-400 hover:text-amber-300 flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> Log Meal
          </button>
        </div>
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-white/[0.04] border border-white/[0.06] py-2.5">
            <p className="text-sm font-bold text-emerald-300 tabular-nums">{summary.macros.proteinG}g</p>
            <p className="text-[10px] text-stone-400 uppercase mt-0.5">Protein</p>
          </div>
          <div className="rounded-xl bg-white/[0.04] border border-white/[0.06] py-2.5">
            <p className="text-sm font-bold text-amber-300 tabular-nums">{summary.macros.carbsG}g</p>
            <p className="text-[10px] text-stone-400 uppercase mt-0.5">Carbs</p>
          </div>
          <div className="rounded-xl bg-white/[0.04] border border-white/[0.06] py-2.5">
            <p className="text-sm font-bold text-sky-300 tabular-nums">{summary.macros.fatG}g</p>
            <p className="text-[10px] text-stone-400 uppercase mt-0.5">Fats</p>
          </div>
        </div>
      </div>

      {/* Workouts Today */}
      <div className="rounded-2xl p-4 mobile-frosted-card space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Dumbbell className="w-4 h-4 text-emerald-400" />
            <h3 className="text-sm font-semibold text-[#F5F3EE]">Workouts Today</h3>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('activity')}
            className="text-xs font-medium text-emerald-400 hover:text-emerald-300"
          >
            Manage ({summary.workouts.completed}/{summary.workouts.total})
          </button>
        </div>

        {workouts.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/[0.1] p-4 text-center space-y-2">
            <p className="text-xs text-stone-400">No workout scheduled for today.</p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onNavigateTab('activity')}
              className="h-8 text-xs"
            >
              <Plus className="w-3.5 h-3.5 mr-1" /> Add Workout
            </Button>
          </div>
        ) : (
          <div className="space-y-2">
            {workouts.slice(0, 4).map((wo) => (
              <div
                key={wo.id}
                className="flex items-center justify-between gap-2 rounded-xl bg-white/[0.04] border border-white/[0.07] px-3 py-2.5"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#F5F3EE] truncate">{wo.title}</p>
                  <p className="text-[11px] text-stone-400">
                    {wo.workoutType} · {wo.durationMin} min
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onUpdateWorkoutStatus(wo.id, 'COMPLETED')}
                    title="Mark Completed"
                    className={cn(
                      'p-1.5 rounded-lg border transition-colors',
                      wo.status === 'COMPLETED'
                        ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                        : 'border-white/[0.08] text-stone-400 hover:text-emerald-300'
                    )}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateWorkoutStatus(wo.id, 'NOT_STARTED')}
                    title="Mark Not Started"
                    className={cn(
                      'p-1.5 rounded-lg border transition-colors',
                      wo.status === 'NOT_STARTED'
                        ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                        : 'border-white/[0.08] text-stone-400 hover:text-amber-300'
                    )}
                  >
                    <Clock className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateWorkoutStatus(wo.id, 'SKIPPED')}
                    title="Mark Skipped"
                    className={cn(
                      'p-1.5 rounded-lg border transition-colors',
                      wo.status === 'SKIPPED'
                        ? 'bg-rose-500/20 border-rose-400/50 text-rose-300'
                        : 'border-white/[0.08] text-stone-400 hover:text-rose-300'
                    )}
                  >
                    <XCircle className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
