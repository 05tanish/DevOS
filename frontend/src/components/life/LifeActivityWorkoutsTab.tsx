import { useState } from 'react';
import { Footprints, Dumbbell, Plus, CheckCircle2, Clock, XCircle, Trash2, ShieldAlert } from 'lucide-react';
import type { ActivityLog, HealthIntegrationStatus, HealthProfile, LifeTrendDay, WorkoutSession, WorkoutStatus } from '../../types/life';
import { detectRuntimePlatform, getProviderCapabilities } from '../../lib/healthPlatform';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Badge } from '../ui/badge';
import { cn } from '../../lib/utils';

interface Props {
  dateStr: string;
  profile: HealthProfile;
  activityLog: ActivityLog | null;
  workouts: WorkoutSession[];
  trend7d: LifeTrendDay[];
  integrations: HealthIntegrationStatus[];
  onSaveActivity: (payload: Record<string, unknown>) => Promise<void>;
  onCreateWorkout: (payload: Record<string, unknown>) => Promise<void>;
  onUpdateWorkoutStatus: (id: string, status: WorkoutStatus, skippedReason?: string) => Promise<void>;
  onDeleteWorkout: (id: string) => Promise<void>;
  onRequestNativeSync: (provider: 'ANDROID_HEALTH_CONNECT' | 'APPLE_HEALTHKIT') => Promise<void>;
}

const WORKOUT_TYPES = ['STRENGTH', 'RUNNING', 'WALKING', 'MOBILITY', 'HIIT', 'CYCLING', 'YOGA', 'GENERAL'];

export function LifeActivityWorkoutsTab({
  dateStr,
  profile,
  activityLog,
  workouts,
  trend7d,
  integrations,
  onSaveActivity,
  onCreateWorkout,
  onUpdateWorkoutStatus,
  onDeleteWorkout,
  onRequestNativeSync,
}: Props) {
  const [steps, setSteps] = useState(String(activityLog?.steps ?? 0));
  const [walkingMinutes, setWalkingMinutes] = useState(String(activityLog?.walkingMinutes ?? 0));
  const [activeMinutes, setActiveMinutes] = useState(String(activityLog?.activeMinutes ?? 0));
  const [distanceKm, setDistanceKm] = useState(String(activityLog?.distanceKm ?? 0));
  const [caloriesBurned, setCaloriesBurned] = useState(String(activityLog?.caloriesBurned ?? 0));
  const [savingAct, setSavingAct] = useState(false);

  const [title, setTitle] = useState('');
  const [workoutType, setWorkoutType] = useState('STRENGTH');
  const [durationMin, setDurationMin] = useState('30');
  const [workoutStatus, setWorkoutStatus] = useState<WorkoutStatus>('NOT_STARTED');
  const [workoutNotes, setWorkoutNotes] = useState('');
  const [savingWo, setSavingWo] = useState(false);

  const maxSteps = Math.max(profile.stepsGoal, ...trend7d.map((d) => d.steps), 1);
  const runtimePlatform = detectRuntimePlatform();
  const healthCaps = getProviderCapabilities().filter(
    (c) => c.provider === 'ANDROID_HEALTH_CONNECT' || c.provider === 'APPLE_HEALTHKIT'
  );

  const handleSaveActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAct(true);
    try {
      await onSaveActivity({
        entryDate: dateStr,
        steps: Math.max(0, parseInt(steps, 10) || 0),
        walkingMinutes: Math.max(0, parseInt(walkingMinutes, 10) || 0),
        activeMinutes: Math.max(0, parseInt(activeMinutes, 10) || 0),
        distanceKm: Math.max(0, parseFloat(distanceKm) || 0),
        caloriesBurned: Math.max(0, parseInt(caloriesBurned, 10) || 0),
        source: 'MANUAL',
        isEstimate: false,
      });
    } finally {
      setSavingAct(false);
    }
  };

  const handleAddWorkout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSavingWo(true);
    try {
      await onCreateWorkout({
        entryDate: dateStr,
        title: title.trim(),
        workoutType,
        status: workoutStatus,
        durationMin: Math.max(1, parseInt(durationMin, 10) || 30),
        notes: workoutNotes.trim() || null,
        source: 'MANUAL',
      });
      setTitle('');
      setWorkoutNotes('');
      setWorkoutStatus('NOT_STARTED');
    } finally {
      setSavingWo(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Steps & Walking Log */}
      <form onSubmit={handleSaveActivity} className="rounded-2xl p-4 mobile-frosted-card space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Footprints className="w-4 h-4 text-emerald-400" />
            <h3 className="text-sm font-semibold text-[#F5F3EE]">Daily Steps & Movement</h3>
          </div>
          <span className="text-xs text-stone-400">Goal {profile.stepsGoal.toLocaleString()}</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          <div className="space-y-1">
            <label className="text-[11px] text-stone-400">Steps</label>
            <Input
              type="number"
              min="0"
              value={steps}
              onChange={(e) => setSteps(e.target.value)}
              className="bg-white/[0.04] border-white/[0.1]"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] text-stone-400">Walking (min)</label>
            <Input
              type="number"
              min="0"
              value={walkingMinutes}
              onChange={(e) => setWalkingMinutes(e.target.value)}
              className="bg-white/[0.04] border-white/[0.1]"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] text-stone-400">Active (min)</label>
            <Input
              type="number"
              min="0"
              value={activeMinutes}
              onChange={(e) => setActiveMinutes(e.target.value)}
              className="bg-white/[0.04] border-white/[0.1]"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] text-stone-400">Distance (km)</label>
            <Input
              type="number"
              min="0"
              step="0.1"
              value={distanceKm}
              onChange={(e) => setDistanceKm(e.target.value)}
              className="bg-white/[0.04] border-white/[0.1]"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] text-stone-400">Burned (kcal)</label>
            <Input
              type="number"
              min="0"
              value={caloriesBurned}
              onChange={(e) => setCaloriesBurned(e.target.value)}
              className="bg-white/[0.04] border-white/[0.1]"
            />
          </div>
          <div className="flex items-end">
            <Button type="submit" disabled={savingAct} className="w-full bg-emerald-500 text-black hover:bg-emerald-400 font-semibold">
              {savingAct ? 'Saving...' : 'Save Steps'}
            </Button>
          </div>
        </div>

        {/* Weekly Steps Mini Bars */}
        <div className="grid grid-cols-7 gap-2 items-end h-20 pt-2 border-t border-white/[0.07]">
          {trend7d.map((day) => {
            const h = Math.max(Math.round((day.steps / maxSteps) * 100), day.steps > 0 ? 12 : 4);
            return (
              <div key={day.date} className="flex flex-col items-center gap-1 h-full justify-end">
                <div className="w-full max-w-[20px] bg-white/[0.06] rounded-t-md flex items-end h-12 overflow-hidden">
                  <div className="w-full bg-emerald-400/80 rounded-t-md" style={{ height: `${h}%` }} />
                </div>
                <span className="text-[10px] text-stone-400 font-mono">{day.date.slice(8)}</span>
              </div>
            );
          })}
        </div>
      </form>

      {/* Workout Tracker (Strictly Independent Statuses: NOT_STARTED | COMPLETED | SKIPPED) */}
      <div className="rounded-2xl p-4 mobile-frosted-card space-y-3">
        <div className="flex items-center gap-2">
          <Dumbbell className="w-4 h-4 text-emerald-400" />
          <h3 className="text-sm font-semibold text-[#F5F3EE]">Workouts & Exercise</h3>
        </div>

        <form onSubmit={handleAddWorkout} className="space-y-2.5 bg-white/[0.03] border border-white/[0.07] rounded-xl p-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <Input
              placeholder="Workout name (e.g. Upper Body Push) *"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              className="bg-white/[0.04] border-white/[0.1]"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={workoutType}
                onChange={(e) => setWorkoutType(e.target.value)}
                className="h-10 rounded-md border border-white/[0.1] bg-[#171715] px-2.5 text-xs text-[#F5F3EE]"
              >
                {WORKOUT_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
              <Input
                type="number"
                min="1"
                placeholder="Minutes"
                value={durationMin}
                onChange={(e) => setDurationMin(e.target.value)}
                className="bg-white/[0.04] border-white/[0.1]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {(['NOT_STARTED', 'COMPLETED', 'SKIPPED'] as WorkoutStatus[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setWorkoutStatus(st)}
                  className={cn(
                    'px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors',
                    workoutStatus === st
                      ? st === 'COMPLETED'
                        ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                        : st === 'SKIPPED'
                          ? 'bg-rose-500/20 border-rose-400/50 text-rose-300'
                          : 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                      : 'bg-white/[0.03] border-white/[0.08] text-stone-400'
                  )}
                >
                  {st.replace('_', ' ')}
                </button>
              ))}
            </div>
            <Button type="submit" size="sm" disabled={savingWo}>
              <Plus className="w-3.5 h-3.5 mr-1" /> Add Workout
            </Button>
          </div>
        </form>

        <div className="space-y-2">
          {workouts.length === 0 ? (
            <p className="text-xs text-stone-400 text-center py-4">No workouts logged today.</p>
          ) : (
            workouts.map((wo) => (
              <div
                key={wo.id}
                className="rounded-xl bg-white/[0.04] border border-white/[0.07] p-3 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-[#F5F3EE]">{wo.title}</p>
                    <p className="text-[11px] text-stone-400">
                      {wo.workoutType} · {wo.durationMin} min
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Badge
                      variant="outline"
                      className={cn(
                        'text-[10px]',
                        wo.status === 'COMPLETED'
                          ? 'border-emerald-400/40 text-emerald-300 bg-emerald-500/10'
                          : wo.status === 'SKIPPED'
                            ? 'border-rose-400/40 text-rose-300 bg-rose-500/10'
                            : 'border-amber-400/40 text-amber-300 bg-amber-500/10'
                      )}
                    >
                      {wo.status.replace('_', ' ')}
                    </Badge>
                    <button
                      type="button"
                      onClick={() => onDeleteWorkout(wo.id)}
                      className="p-1.5 text-stone-400 hover:text-rose-400"
                      title="Delete workout"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => onUpdateWorkoutStatus(wo.id, 'NOT_STARTED')}
                    className={cn(
                      'py-1.5 rounded-lg text-[11px] font-medium flex items-center justify-center gap-1 border',
                      wo.status === 'NOT_STARTED'
                        ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                        : 'bg-white/[0.03] border-white/[0.07] text-stone-400'
                    )}
                  >
                    <Clock className="w-3 h-3" /> Not Started
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateWorkoutStatus(wo.id, 'COMPLETED')}
                    className={cn(
                      'py-1.5 rounded-lg text-[11px] font-medium flex items-center justify-center gap-1 border',
                      wo.status === 'COMPLETED'
                        ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                        : 'bg-white/[0.03] border-white/[0.07] text-stone-400'
                    )}
                  >
                    <CheckCircle2 className="w-3 h-3" /> Completed
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateWorkoutStatus(wo.id, 'SKIPPED')}
                    className={cn(
                      'py-1.5 rounded-lg text-[11px] font-medium flex items-center justify-center gap-1 border',
                      wo.status === 'SKIPPED'
                        ? 'bg-rose-500/20 border-rose-400/50 text-rose-200'
                        : 'bg-white/[0.03] border-white/[0.07] text-stone-400'
                    )}
                  >
                    <XCircle className="w-3 h-3" /> Skipped
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Device Sensor Bridge Disclosure (No Fake Data) */}
      <div className="rounded-2xl p-4 mobile-frosted-card space-y-3">
        <div className="flex items-start gap-2.5">
          <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-300">
              Device Health Sync ({runtimePlatform})
            </h3>
            <p className="text-[11px] text-stone-400 leading-relaxed">
              Web PWAs cannot read background OS pedometers without a native shell. DEVOS LIFE never invents step counts.
            </p>
          </div>
        </div>
        <div className="space-y-2">
          {healthCaps.map((cap) => {
            const saved = integrations.find((i) => i.provider === cap.provider);
            return (
              <div key={cap.provider} className="rounded-xl bg-white/[0.03] border border-white/[0.07] p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#F5F3EE]">{cap.title}</p>
                  <Badge variant="outline" className="text-[9px] border-white/15 text-stone-300">
                    {saved?.permissionStatus || (cap.nativeBridgePresent ? 'READY' : 'PWA_MANUAL')}
                  </Badge>
                </div>
                <p className="text-[11px] text-stone-400">{cap.pwaExplanation}</p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => onRequestNativeSync(cap.provider as 'ANDROID_HEALTH_CONNECT' | 'APPLE_HEALTHKIT')}
                  className="h-8 text-xs"
                >
                  Check Native Bridge
                </Button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
