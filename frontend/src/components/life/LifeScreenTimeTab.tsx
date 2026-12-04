import { useState } from 'react';
import { Smartphone, ShieldAlert, Save } from 'lucide-react';
import type { HealthIntegrationStatus, HealthProfile, LifeTrendDay, ScreenTimeLog } from '../../types/life';
import { getProviderCapabilities } from '../../lib/healthPlatform';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Badge } from '../ui/badge';

interface Props {
  dateStr: string;
  profile: HealthProfile;
  screenTimeLog: ScreenTimeLog | null;
  trend7d: LifeTrendDay[];
  integrations: HealthIntegrationStatus[];
  onSaveScreenTime: (payload: Record<string, unknown>) => Promise<void>;
  onCheckBridge: (provider: 'ANDROID_USAGE_STATS' | 'APPLE_SCREEN_TIME') => Promise<void>;
}

export function LifeScreenTimeTab({
  dateStr,
  profile,
  screenTimeLog,
  trend7d,
  integrations,
  onSaveScreenTime,
  onCheckBridge,
}: Props) {
  const minsInit = screenTimeLog?.totalMinutes ?? 0;
  const [totalHours, setTotalHours] = useState(String(Math.floor(minsInit / 60)));
  const [totalMins, setTotalMins] = useState(String(minsInit % 60));
  const [productiveMinutes, setProductiveMinutes] = useState(String(screenTimeLog?.productiveMinutes ?? 0));
  const [distractionMinutes, setDistractionMinutes] = useState(String(screenTimeLog?.distractionMinutes ?? 0));
  const [pickupCount, setPickupCount] = useState(
    screenTimeLog?.pickupCount != null ? String(screenTimeLog.pickupCount) : ''
  );
  const [topAppCategory, setTopAppCategory] = useState(screenTimeLog?.topAppCategory || '');
  const [saving, setSaving] = useState(false);

  const currentTotal = (parseInt(totalHours, 10) || 0) * 60 + (parseInt(totalMins, 10) || 0);
  const limitMin = Math.max(profile.screenTimeLimitMin, 1);
  const pct = Math.min(Math.round((currentTotal / limitMin) * 100), 100);
  const maxTrend = Math.max(limitMin, ...trend7d.map((d) => d.screenMinutes), 1);
  const caps = getProviderCapabilities().filter(
    (c) => c.provider === 'ANDROID_USAGE_STATS' || c.provider === 'APPLE_SCREEN_TIME'
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveScreenTime({
        entryDate: dateStr,
        totalMinutes: Math.min(1440, Math.max(0, currentTotal)),
        productiveMinutes: Math.max(0, parseInt(productiveMinutes, 10) || 0),
        distractionMinutes: Math.max(0, parseInt(distractionMinutes, 10) || 0),
        pickupCount: pickupCount ? Math.max(0, parseInt(pickupCount, 10) || 0) : null,
        topAppCategory: topAppCategory.trim() || null,
        source: 'MANUAL',
        isEstimate: true,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Summary */}
      <div className="rounded-2xl p-5 mobile-frosted-card space-y-3">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-violet-300">
            <Smartphone className="w-4 h-4" /> Digital Wellbeing Today
          </span>
          <Badge variant="outline" className="text-[10px] border-violet-400/30 text-violet-200">
            Limit {Math.floor(limitMin / 60)}h {limitMin % 60}m
          </Badge>
        </div>
        <p className="text-3xl font-bold text-[#F5F3EE] tabular-nums">
          {Math.floor(currentTotal / 60)}h {currentTotal % 60}m
        </p>
        <div className="h-2 bg-white/[0.08] rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${currentTotal > limitMin ? 'bg-rose-400' : 'bg-violet-400'}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {/* Log / Update Screen Time */}
      <form onSubmit={handleSubmit} className="rounded-2xl p-4 mobile-frosted-card space-y-3">
        <h3 className="text-sm font-semibold text-[#F5F3EE]">Log Daily Screen Usage</h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="space-y-1">
            <label className="text-[11px] text-stone-400">Hours</label>
            <Input type="number" min="0" max="24" value={totalHours} onChange={(e) => setTotalHours(e.target.value)} className="bg-white/[0.04] border-white/[0.1]" />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] text-stone-400">Minutes</label>
            <Input type="number" min="0" max="59" value={totalMins} onChange={(e) => setTotalMins(e.target.value)} className="bg-white/[0.04] border-white/[0.1]" />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] text-stone-400">Focus (min)</label>
            <Input type="number" min="0" value={productiveMinutes} onChange={(e) => setProductiveMinutes(e.target.value)} className="bg-white/[0.04] border-white/[0.1]" />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] text-stone-400">Distraction (min)</label>
            <Input type="number" min="0" value={distractionMinutes} onChange={(e) => setDistractionMinutes(e.target.value)} className="bg-white/[0.04] border-white/[0.1]" />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <Input
            placeholder="Top category (e.g. Social, Video, Coding)"
            value={topAppCategory}
            onChange={(e) => setTopAppCategory(e.target.value)}
            className="bg-white/[0.04] border-white/[0.1]"
          />
          <Input
            type="number"
            min="0"
            placeholder="Phone pickups (optional)"
            value={pickupCount}
            onChange={(e) => setPickupCount(e.target.value)}
            className="bg-white/[0.04] border-white/[0.1]"
          />
        </div>
        <Button type="submit" disabled={saving} className="w-full sm:w-auto bg-violet-500 hover:bg-violet-400 text-white font-semibold">
          <Save className="w-4 h-4 mr-1.5" /> {saving ? 'Saving...' : 'Save Screen Time'}
        </Button>
      </form>

      {/* 7-Day Trend */}
      <div className="rounded-2xl p-4 mobile-frosted-card space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-400">7-Day Screen Time Trend</h3>
        <div className="grid grid-cols-7 gap-2 items-end h-24 pt-2">
          {trend7d.map((day) => {
            const h = Math.max(Math.round((day.screenMinutes / maxTrend) * 100), day.screenMinutes > 0 ? 12 : 4);
            return (
              <div key={day.date} className="flex flex-col items-center gap-1 h-full justify-end">
                <div className="w-full max-w-[20px] bg-white/[0.06] rounded-t-md flex items-end h-16 overflow-hidden">
                  <div
                    className={`w-full rounded-t-md ${day.screenMinutes > limitMin ? 'bg-rose-400/80' : 'bg-violet-400/80'}`}
                    style={{ height: `${h}%` }}
                  />
                </div>
                <span className="text-[10px] text-stone-400 font-mono">{day.date.slice(8)}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Honest OS API Capability Card */}
      <div className="rounded-2xl p-4 mobile-frosted-card space-y-3">
        <div className="flex items-start gap-2.5">
          <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-300">
              OS Usage Tracking Boundaries
            </h3>
            <p className="text-[11px] text-stone-400">
              No browser PWA can automatically read Android Digital Wellbeing or iOS Screen Time without an installed native bridge.
            </p>
          </div>
        </div>
        <div className="space-y-2">
          {caps.map((cap) => {
            const saved = integrations.find((i) => i.provider === cap.provider);
            return (
              <div key={cap.provider} className="rounded-xl bg-white/[0.03] border border-white/[0.07] p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#F5F3EE]">{cap.title}</p>
                  <Badge variant="outline" className="text-[9px] border-white/15 text-stone-300">
                    {saved?.permissionStatus || 'PWA_MANUAL'}
                  </Badge>
                </div>
                <p className="text-[11px] text-stone-400">{cap.pwaExplanation}</p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => onCheckBridge(cap.provider as 'ANDROID_USAGE_STATS' | 'APPLE_SCREEN_TIME')}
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
