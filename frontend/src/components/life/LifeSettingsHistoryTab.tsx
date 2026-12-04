import { useState } from 'react';
import { Calendar, Download, ShieldCheck, Trash2, RefreshCw, Save, AlertTriangle } from 'lucide-react';
import type { HealthDbStatus, HealthProfile, LifeHistoryRow } from '../../types/life';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Badge } from '../ui/badge';

interface Props {
  dbStatus: HealthDbStatus;
  profile: HealthProfile;
  history: LifeHistoryRow[];
  historyDays: 7 | 30;
  pendingSyncCount: number;
  onChangeHistoryDays: (days: 7 | 30) => void;
  onUpdateGoals: (payload: Record<string, unknown>) => Promise<void>;
  onExportJson: () => Promise<void>;
  onDeleteAll: () => Promise<void>;
  onFlushQueue: () => Promise<void>;
  onClearQueue: () => void;
}

export function LifeSettingsHistoryTab({
  dbStatus,
  profile,
  history,
  historyDays,
  pendingSyncCount,
  onChangeHistoryDays,
  onUpdateGoals,
  onExportJson,
  onDeleteAll,
  onFlushQueue,
  onClearQueue,
}: Props) {
  const [calorieGoal, setCalorieGoal] = useState(String(profile.calorieGoal));
  const [waterGoalMl, setWaterGoalMl] = useState(String(profile.waterGoalMl));
  const [stepsGoal, setStepsGoal] = useState(String(profile.stepsGoal));
  const [workoutGoalMin, setWorkoutGoalMin] = useState(String(profile.workoutGoalMin));
  const [screenTimeLimitMin, setScreenTimeLimitMin] = useState(String(profile.screenTimeLimitMin));
  const [aiConsent, setAiConsent] = useState(profile.aiFoodEstimationConsent);
  const [savingGoals, setSavingGoals] = useState(false);
  const [confirmPurge, setConfirmPurge] = useState(false);

  const handleSaveGoals = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingGoals(true);
    try {
      await onUpdateGoals({
        calorieGoal: Number(calorieGoal) || 2000,
        waterGoalMl: Number(waterGoalMl) || 2500,
        stepsGoal: Number(stepsGoal) || 8000,
        workoutGoalMin: Number(workoutGoalMin) || 30,
        screenTimeLimitMin: Number(screenTimeLimitMin) || 240,
        aiFoodEstimationConsent: aiConsent,
      });
    } finally {
      setSavingGoals(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Daily Goals & Opt-in AI Consent */}
      <form onSubmit={handleSaveGoals} className="rounded-2xl p-4 mobile-frosted-card space-y-3">
        <h3 className="text-sm font-semibold text-[#F5F3EE]">Daily Health Targets</h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          <div className="space-y-1">
            <label className="text-[11px] text-stone-400">Calories (kcal)</label>
            <Input type="number" min="500" max="10000" value={calorieGoal} onChange={(e) => setCalorieGoal(e.target.value)} className="bg-white/[0.04] border-white/[0.1]" />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] text-stone-400">Water (ml)</label>
            <Input type="number" min="250" max="15000" value={waterGoalMl} onChange={(e) => setWaterGoalMl(e.target.value)} className="bg-white/[0.04] border-white/[0.1]" />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] text-stone-400">Daily Steps</label>
            <Input type="number" min="500" max="100000" value={stepsGoal} onChange={(e) => setStepsGoal(e.target.value)} className="bg-white/[0.04] border-white/[0.1]" />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] text-stone-400">Workout (min)</label>
            <Input type="number" min="5" max="600" value={workoutGoalMin} onChange={(e) => setWorkoutGoalMin(e.target.value)} className="bg-white/[0.04] border-white/[0.1]" />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] text-stone-400">Screen Limit (min)</label>
            <Input type="number" min="15" max="1440" value={screenTimeLimitMin} onChange={(e) => setScreenTimeLimitMin(e.target.value)} className="bg-white/[0.04] border-white/[0.1]" />
          </div>
        </div>

        <label className="flex items-start gap-2.5 rounded-xl bg-white/[0.03] border border-white/[0.08] p-3 cursor-pointer">
          <input
            type="checkbox"
            checked={aiConsent}
            onChange={(e) => setAiConsent(e.target.checked)}
            className="mt-0.5 rounded border-white/25"
          />
          <span className="text-xs text-stone-300 leading-relaxed">
            <strong className="block text-[#F5F3EE]">Allow opt-in AI meal estimation</strong>
            Sends typed meal descriptions strictly when you tap Estimate, returning approximate calorie/macro drafts for review before saving.
          </span>
        </label>

        <Button type="submit" disabled={savingGoals} className="w-full sm:w-auto bg-amber-500 text-black hover:bg-amber-400 font-semibold">
          <Save className="w-4 h-4 mr-1.5" /> {savingGoals ? 'Saving...' : 'Save Targets & Privacy'}
        </Button>
      </form>

      {/* History Log (7d / 30d) */}
      <div className="rounded-2xl p-4 mobile-frosted-card space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-amber-400" />
            <h3 className="text-sm font-semibold text-[#F5F3EE]">Health History</h3>
          </div>
          <div className="flex items-center gap-1">
            {([7, 30] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => onChangeHistoryDays(d)}
                className={`px-2.5 py-1 rounded-full text-xs font-medium border ${
                  historyDays === d
                    ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                    : 'bg-white/[0.03] border-white/[0.08] text-stone-400'
                }`}
              >
                {d}d
              </button>
            ))}
          </div>
        </div>

        {history.length === 0 ? (
          <p className="text-xs text-stone-400 py-4 text-center">No logged history in the selected window.</p>
        ) : (
          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {history.map((row) => (
              <div key={row.date} className="rounded-xl bg-white/[0.03] border border-white/[0.07] p-3 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#F5F3EE] font-mono">{row.date}</span>
                  <span className="text-[11px] text-emerald-300">
                    {row.workoutsCompleted} completed · {row.workoutsSkipped} skipped
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1.5 text-[11px] text-stone-400">
                  <span>{row.calories} kcal</span>
                  <span>{row.waterMl} ml</span>
                  <span>{row.steps.toLocaleString()} stp</span>
                  <span>{Math.floor(row.screenMinutes / 60)}h{row.screenMinutes % 60}m</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Offline Queue & Isolation Status */}
      <div className="rounded-2xl p-4 mobile-frosted-card space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-300">
            <ShieldCheck className="w-4 h-4" /> Isolated Storage & Sync
          </span>
          <Badge variant="outline" className="text-[10px] border-emerald-400/40 text-emerald-300">
            {dbStatus.isolated && dbStatus.configured ? 'Separate Health DB' : 'DB Isolated Check'}
          </Badge>
        </div>

        <p className="text-xs text-stone-400 leading-relaxed">
          All DEVOS LIFE records stay strictly isolated in a separate Postgres database (HEALTH_DATABASE_URL) keyed per authenticated user and are never mixed into the productivity database or dashboard.
        </p>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/[0.03] border border-white/[0.07] px-3 py-2.5">
          <span className="text-xs text-stone-300">Offline Queue: <strong>{pendingSyncCount}</strong> pending</span>
          <div className="flex items-center gap-2">
            <Button type="button" size="sm" variant="outline" onClick={onFlushQueue} disabled={pendingSyncCount === 0} className="h-8 text-xs">
              <RefreshCw className="w-3.5 h-3.5 mr-1" /> Sync Now
            </Button>
            {pendingSyncCount > 0 && (
              <Button type="button" size="sm" variant="ghost" onClick={onClearQueue} className="h-8 text-xs text-stone-400">
                Clear
              </Button>
            )}
          </div>
        </div>

        {/* Export & Delete All */}
        <div className="flex flex-wrap gap-2 pt-1">
          <Button type="button" variant="outline" onClick={onExportJson} className="flex-1 min-w-[140px]">
            <Download className="w-4 h-4 mr-1.5" /> Export JSON
          </Button>
          {!confirmPurge ? (
            <Button type="button" variant="destructive" onClick={() => setConfirmPurge(true)} className="flex-1 min-w-[140px]">
              <Trash2 className="w-4 h-4 mr-1.5" /> Delete Health Data
            </Button>
          ) : (
            <div className="w-full rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 space-y-2">
              <p className="text-xs text-rose-200 flex items-center gap-1.5 font-medium">
                <AlertTriangle className="w-4 h-4 shrink-0" /> Permanently delete all DEVOS LIFE entries from your health database?
              </p>
              <div className="flex gap-2">
                <Button type="button" size="sm" variant="outline" onClick={() => setConfirmPurge(false)} className="flex-1">
                  Cancel
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  onClick={async () => {
                    await onDeleteAll();
                    setConfirmPurge(false);
                  }}
                  className="flex-1"
                >
                  Confirm Delete
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
