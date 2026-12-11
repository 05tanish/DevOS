import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Droplets,
  Flame,
  HeartPulse,
  RefreshCw,
  Settings2,
  ShieldCheck,
  Smartphone,
  WifiOff,
  Loader2,
  Database,
} from 'lucide-react';
import { api } from '../lib/api';
import { useAuthStore } from '../stores/authStore';
import type {
  HealthDbStatus,
  LifeHistoryRow,
  LifeOverviewResponse,
  WorkoutStatus,
} from '../types/life';
import {
  clearOfflineQueue,
  createClientId,
  enqueueOfflineMutation,
  flushOfflineQueue,
  getOfflineQueue,
  type OfflineMutationKind,
} from '../lib/lifeSync';
import { detectRuntimePlatform } from '../lib/healthPlatform';
import { LifeOverviewTab } from '../components/life/LifeOverviewTab';
import { LifeNutritionTab } from '../components/life/LifeNutritionTab';
import { LifeWaterTab } from '../components/life/LifeWaterTab';
import { LifeActivityWorkoutsTab } from '../components/life/LifeActivityWorkoutsTab';
import { LifeScreenTimeTab } from '../components/life/LifeScreenTimeTab';
import { LifeSettingsHistoryTab } from '../components/life/LifeSettingsHistoryTab';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { cn } from '../lib/utils';
import { toast } from 'sonner';

type LifeTabId = 'overview' | 'nutrition' | 'water' | 'activity' | 'screentime' | 'settings';

const LIFE_TABS: { id: LifeTabId; label: string; Icon: React.ElementType }[] = [
  { id: 'overview', label: 'Overview', Icon: HeartPulse },
  { id: 'nutrition', label: 'Nutrition', Icon: Flame },
  { id: 'water', label: 'Water', Icon: Droplets },
  { id: 'activity', label: 'Activity', Icon: Activity },
  { id: 'screentime', label: 'Screen Time', Icon: Smartphone },
  { id: 'settings', label: 'Goals & Privacy', Icon: Settings2 },
];

export default function LifePage() {
  const { user } = useAuthStore();
  const userId = user?.id;
  const [activeTab, setActiveTab] = useState<LifeTabId>('overview');
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [dbStatus, setDbStatus] = useState<HealthDbStatus | null>(null);
  const [overview, setOverview] = useState<LifeOverviewResponse | null>(null);
  const [history, setHistory] = useState<LifeHistoryRow[]>([]);
  const [historyDays, setHistoryDays] = useState<7 | 30>(7);
  const [loading, setLoading] = useState(true);
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [pendingSyncCount, setPendingSyncCount] = useState(() => getOfflineQueue(userId).length);
  const [syncing, setSyncing] = useState(false);

  const refreshQueueCount = useCallback(() => {
    setPendingSyncCount(getOfflineQueue(userId).length);
  }, [userId]);

  const loadLifeData = useCallback(async (daysWindow: 7 | 30 = historyDays) => {
    try {
      const statusRes = await api.get('/life/status');
      const status: HealthDbStatus = statusRes.data?.data;
      setDbStatus(status);

      if (!status?.configured || !status?.isolated || !status?.reachable) {
        setOverview(null);
        return;
      }

      if (userId && getOfflineQueue(userId).length > 0 && navigator.onLine) {
        await flushOfflineQueue(userId).catch(() => null);
        refreshQueueCount();
      }

      const [ovRes, histRes] = await Promise.all([
        api.get('/life/overview', { params: { date: selectedDate } }),
        api.get('/life/history', { params: { days: daysWindow } }),
      ]);
      setOverview(ovRes.data?.data || null);
      setHistory(histRes.data?.data || []);
    } catch {
      toast.error('Unable to reach DEVOS LIFE service right now');
    } finally {
      setLoading(false);
    }
  }, [historyDays, selectedDate, userId, refreshQueueCount]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadLifeData(historyDays);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadLifeData, historyDays]);

  useEffect(() => {
    const handleOnline = async () => {
      setIsOnline(true);
      if (userId && getOfflineQueue(userId).length > 0) {
        setSyncing(true);
        try {
          const result = await flushOfflineQueue(userId);
          refreshQueueCount();
          if (result.synced > 0) {
            toast.success(`Synced ${result.synced} offline health entr${result.synced === 1 ? 'y' : 'ies'}`);
            void loadLifeData();
          }
        } catch {
          // Will retry on next reconnect or manual sync
        } finally {
          setSyncing(false);
        }
      }
    };
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [userId, refreshQueueCount, loadLifeData]);

  const mutateWithOfflineFallback = async (
    kind: OfflineMutationKind,
    requestFn: () => Promise<void>,
    payload: Record<string, unknown>,
    successMsg: string
  ) => {
    if (!navigator.onLine && userId) {
      enqueueOfflineMutation(userId, kind, payload, createClientId(kind));
      refreshQueueCount();
      toast.info(`${successMsg} (queued offline for automatic sync)`);
      return;
    }
    try {
      await requestFn();
      toast.success(successMsg);
      await loadLifeData();
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { message?: string } } };
      if (!apiErr?.response && userId) {
        enqueueOfflineMutation(userId, kind, payload, createClientId(kind));
        refreshQueueCount();
        toast.info(`${successMsg} (queued offline — server unreachable)`);
        return;
      }
      toast.error(apiErr?.response?.data?.message || 'Failed to save entry');
    }
  };

  const handleQuickWater = async (amountMl: number) => {
    const clientId = createClientId('water');
    const payload = { entryDate: selectedDate, amountMl, source: 'MANUAL', clientId };
    await mutateWithOfflineFallback(
      'water',
      async () => {
        await api.post('/life/water', payload);
      },
      payload,
      `+${amountMl} ml water logged`
    );
  };

  const handleDeleteWater = async (id: string) => {
    try {
      await api.delete(`/life/water/${id}`);
      toast.success('Water entry removed');
      await loadLifeData();
    } catch {
      toast.error('Failed to remove water entry');
    }
  };

  const handleLogFood = async (payload: Record<string, unknown>) => {
    const clientId = createClientId('food');
    const body = { ...payload, clientId };
    await mutateWithOfflineFallback(
      'food',
      async () => {
        await api.post('/life/nutrition', body);
      },
      body,
      'Meal logged'
    );
  };

  const handleUpdateFood = async (id: string, payload: Record<string, unknown>) => {
    try {
      await api.patch(`/life/nutrition/${id}`, payload);
      toast.success('Meal updated');
      await loadLifeData();
    } catch {
      toast.error('Failed to update meal');
    }
  };

  const handleDeleteFood = async (id: string) => {
    try {
      await api.delete(`/life/nutrition/${id}`);
      toast.success('Meal removed');
      await loadLifeData();
    } catch {
      toast.error('Failed to delete meal');
    }
  };

  const handleSaveActivity = async (payload: Record<string, unknown>) => {
    const clientId = createClientId('activity');
    const body = { ...payload, clientId };
    await mutateWithOfflineFallback(
      'activity',
      async () => {
        await api.put('/life/activity', body);
      },
      body,
      'Activity saved'
    );
  };

  const handleCreateWorkout = async (payload: Record<string, unknown>) => {
    const clientId = createClientId('workout');
    const body = { ...payload, clientId };
    await mutateWithOfflineFallback(
      'workout',
      async () => {
        await api.post('/life/workouts', body);
      },
      body,
      'Workout added'
    );
  };

  const handleUpdateWorkoutStatus = async (id: string, status: WorkoutStatus, skippedReason?: string) => {
    try {
      await api.patch(`/life/workouts/${id}`, { status, skippedReason });
      toast.success(`Workout marked ${status.replace('_', ' ').toLowerCase()}`);
      await loadLifeData();
    } catch {
      toast.error('Failed to update workout status');
    }
  };

  const handleDeleteWorkout = async (id: string) => {
    try {
      await api.delete(`/life/workouts/${id}`);
      toast.success('Workout deleted');
      await loadLifeData();
    } catch {
      toast.error('Failed to delete workout');
    }
  };

  const handleSaveScreenTime = async (payload: Record<string, unknown>) => {
    const clientId = createClientId('screenTime');
    const body = { ...payload, clientId };
    await mutateWithOfflineFallback(
      'screenTime',
      async () => {
        await api.put('/life/screen-time', body);
      },
      body,
      'Screen time saved'
    );
  };

  const handleUpdateGoals = async (payload: Record<string, unknown>) => {
    try {
      await api.put('/life/goals', payload);
      toast.success('Daily health goals saved');
      await loadLifeData();
    } catch {
      toast.error('Failed to save goals');
    }
  };

  const handleCheckNativeBridge = async (
    provider: 'ANDROID_HEALTH_CONNECT' | 'ANDROID_USAGE_STATS' | 'APPLE_HEALTHKIT' | 'APPLE_SCREEN_TIME'
  ) => {
    const platform = detectRuntimePlatform();
    const bridge = window.DevOSHealthBridge;
    if (!bridge) {
      await api.put('/life/integrations', {
        provider,
        platform,
        permissionStatus: 'UNAVAILABLE_IN_PWA',
        lastSyncSummary: 'Standard web PWA mode — manual tracking active',
      });
      toast.info('Native OS health bridge is unavailable in browser PWAs; manual tracking stays active.');
      await loadLifeData();
      return;
    }

    try {
      const permission = bridge.requestPermissions ? await bridge.requestPermissions(provider) : 'DENIED';
      await api.put('/life/integrations', {
        provider,
        platform,
        permissionStatus: permission,
        lastSyncSummary: `Bridge responded: ${permission}`,
      });
      if (permission === 'GRANTED' && (provider === 'ANDROID_HEALTH_CONNECT' || provider === 'APPLE_HEALTHKIT') && bridge.readTodayActivity) {
        const synced = await bridge.readTodayActivity();
        if (synced) {
          await handleSaveActivity({ entryDate: selectedDate, ...synced, source: provider, isEstimate: false });
        }
      }
      if (permission === 'GRANTED' && (provider === 'ANDROID_USAGE_STATS' || provider === 'APPLE_SCREEN_TIME') && bridge.readTodayScreenTime) {
        const usage = await bridge.readTodayScreenTime();
        if (usage) {
          await handleSaveScreenTime({ entryDate: selectedDate, ...usage, source: provider, isEstimate: false });
        }
      }
      await loadLifeData();
    } catch {
      toast.error('Native bridge check failed');
    }
  };

  const handleFlushQueue = async () => {
    if (!user?.id) return;
    setSyncing(true);
    try {
      const result = await flushOfflineQueue(user.id);
      refreshQueueCount();
      if (result.synced > 0) {
        toast.success(`Synced ${result.synced} offline item(s)`);
        await loadLifeData();
      } else if (result.failed > 0) {
        toast.error(`${result.failed} queued item(s) failed validation`);
      } else {
        toast.info('Offline queue is up to date');
      }
    } finally {
      setSyncing(false);
    }
  };

  const handleExportJson = async () => {
    try {
      const res = await api.get('/life/export');
      const blob = new Blob([JSON.stringify(res.data?.data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `devos-life-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Exported DEVOS LIFE data');
    } catch {
      toast.error('Failed to export health data');
    }
  };

  const handleDeleteAll = async () => {
    try {
      await api.delete('/life/data');
      clearOfflineQueue(user?.id);
      refreshQueueCount();
      toast.success('All DEVOS LIFE personal health records permanently deleted');
      await loadLifeData();
    } catch {
      toast.error('Failed to delete health data');
    }
  };

  return (
    <div className="max-w-2xl mx-auto pb-16 space-y-4">
      {/* Standalone Branded Header — Calm Wellbeing Sanctuary */}
      <div className="rounded-2xl p-4 bg-gradient-to-br from-[#131917] via-[#121614] to-[#151619] border border-emerald-500/20 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-300">
                <HeartPulse className="w-4 h-4" />
              </span>
              <h1 className="text-lg font-semibold tracking-tight text-[#F5F3EE]">DevOS Life</h1>
              <Badge variant="outline" className="text-[10px] border-emerald-400/30 text-emerald-300 bg-emerald-500/10">
                Sanctuary
              </Badge>
            </div>
            <p className="text-xs text-[#9CA39E] pl-10">
              Private nutrition, hydration, movement &amp; digital rest
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!isOnline && (
              <Badge variant="outline" className="text-[10px] border-amber-400/40 text-amber-300 gap-1">
                <WifiOff className="w-3 h-3" /> Offline
              </Badge>
            )}
            {pendingSyncCount > 0 && (
              <Button type="button" size="sm" variant="outline" onClick={handleFlushQueue} disabled={syncing} className="h-9 px-2.5 text-xs gap-1 rounded-xl">
                <RefreshCw className={cn('w-3 h-3', syncing && 'animate-spin')} />
                {pendingSyncCount}
              </Button>
            )}
          </div>
        </div>

        {/* Date Selector & Isolation Pill */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-white/[0.07]">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            aria-label="Selected health tracking date"
            className="h-10 md:h-8 rounded-xl border border-white/[0.1] bg-[#0E1110] px-3 text-base md:text-xs text-[#F5F3EE]"
          />
          <span className="inline-flex items-center gap-1.5 text-[11px] text-[#9CA39E]">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            Isolated Health Vault
          </span>
        </div>
      </div>

      {/* Horizontal Scrollable Section Tabs (Modern Web Guidance compliant) */}
      <div
        role="tablist"
        aria-label="DEVOS LIFE sections"
        className="flex items-center gap-1.5 overflow-x-auto no-scrollbar border-b border-white/[0.08] pb-1"
      >
        {LIFE_TABS.map(({ id, label, Icon }) => {
          const selected = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveTab(id)}
              className={cn(
                'relative shrink-0 min-h-[42px] px-3 py-2 text-xs font-medium flex items-center gap-1.5 rounded-lg transition-colors whitespace-nowrap',
                selected ? 'text-[#F5F3EE] bg-emerald-500/12' : 'text-stone-400 hover:text-stone-200'
              )}
            >
              <Icon className={cn('w-3.5 h-3.5', selected && 'text-emerald-400')} />
              <span>{label}</span>
              {selected && (
                <span className="absolute inset-x-2.5 bottom-0 h-0.5 bg-emerald-400 rounded-full" />
              )}
            </button>
          );
        })}
      </div>

      {/* Body States */}
      {loading ? (
        <div className="py-16 flex flex-col items-center justify-center gap-2 text-stone-400">
          <Loader2 className="w-7 h-7 animate-spin text-amber-400" />
          <p className="text-xs">Loading isolated health workspace...</p>
        </div>
      ) : !dbStatus?.configured || !dbStatus?.isolated || !dbStatus?.reachable ? (
        <div className="rounded-2xl p-5 mobile-frosted-card space-y-3 border-amber-500/30">
          <div className="flex items-start gap-3">
            <Database className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1.5">
              <h2 className="text-sm font-semibold text-[#F5F3EE]">
                Isolated Health Database Setup Required
              </h2>
              <p className="text-xs text-stone-300 leading-relaxed">
                {dbStatus?.reason || 'Separate health database (HEALTH_DATABASE_URL) is currently unavailable.'}
              </p>
              <p className="text-[11px] text-stone-400 leading-relaxed">
                For privacy isolation, DEVOS LIFE refuses to read or write health entries into your productivity database. Set a separate Postgres URL in <code className="text-amber-300">HEALTH_DATABASE_URL</code> and run <code className="text-amber-300">npm --prefix backend run health:push</code>.
              </p>
            </div>
          </div>
          <Button type="button" size="sm" variant="outline" onClick={() => void loadLifeData()}>
            <RefreshCw className="w-3.5 h-3.5 mr-1.5" /> Retry Connection
          </Button>
        </div>
      ) : overview ? (
        <>
          {activeTab === 'overview' && (
            <LifeOverviewTab
              overview={overview}
              onQuickWater={handleQuickWater}
              onUpdateWorkoutStatus={handleUpdateWorkoutStatus}
              onNavigateTab={setActiveTab}
            />
          )}

          {activeTab === 'nutrition' && (
            <LifeNutritionTab
              dateStr={selectedDate}
              profile={overview.profile}
              entries={overview.foodEntries}
              aiAvailable={dbStatus.aiFoodEstimatorAvailable}
              onLogFood={handleLogFood}
              onUpdateFood={handleUpdateFood}
              onDeleteFood={handleDeleteFood}
              onGoToSettings={() => setActiveTab('settings')}
            />
          )}

          {activeTab === 'water' && (
            <LifeWaterTab
              profile={overview.profile}
              entries={overview.waterEntries}
              totalMl={overview.summary.waterTotalMl}
              trend7d={overview.trend7d}
              onQuickAdd={handleQuickWater}
              onDeleteWater={handleDeleteWater}
            />
          )}

          {activeTab === 'activity' && (
            <LifeActivityWorkoutsTab
              key={`${selectedDate}-${overview.activityLog?.steps ?? 0}-${overview.activityLog?.walkingMinutes ?? 0}`}
              dateStr={selectedDate}
              profile={overview.profile}
              activityLog={overview.activityLog}
              workouts={overview.workouts}
              trend7d={overview.trend7d}
              integrations={overview.integrations}
              onSaveActivity={handleSaveActivity}
              onCreateWorkout={handleCreateWorkout}
              onUpdateWorkoutStatus={handleUpdateWorkoutStatus}
              onDeleteWorkout={handleDeleteWorkout}
              onRequestNativeSync={handleCheckNativeBridge}
            />
          )}

          {activeTab === 'screentime' && (
            <LifeScreenTimeTab
              key={`${selectedDate}-${overview.screenTimeLog?.totalMinutes ?? 0}`}
              dateStr={selectedDate}
              profile={overview.profile}
              screenTimeLog={overview.screenTimeLog}
              trend7d={overview.trend7d}
              integrations={overview.integrations}
              onSaveScreenTime={handleSaveScreenTime}
              onCheckBridge={handleCheckNativeBridge}
            />
          )}

          {activeTab === 'settings' && (
            <LifeSettingsHistoryTab
              key={`${overview.profile.calorieGoal}-${overview.profile.waterGoalMl}-${overview.profile.stepsGoal}-${overview.profile.workoutGoalMin}-${overview.profile.screenTimeLimitMin}-${overview.profile.aiFoodEstimationConsent}`}
              dbStatus={dbStatus}
              profile={overview.profile}
              history={history}
              historyDays={historyDays}
              pendingSyncCount={pendingSyncCount}
              onChangeHistoryDays={setHistoryDays}
              onUpdateGoals={handleUpdateGoals}
              onExportJson={handleExportJson}
              onDeleteAll={handleDeleteAll}
              onFlushQueue={handleFlushQueue}
              onClearQueue={() => {
                clearOfflineQueue(userId);
                refreshQueueCount();
                toast.info('Offline health queue cleared');
              }}
            />
          )}
        </>
      ) : null}
    </div>
  );
}
