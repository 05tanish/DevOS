import { useState } from 'react';
import { Droplets, Plus, Trash2 } from 'lucide-react';
import type { HealthProfile, LifeTrendDay, WaterEntry } from '../../types/life';
import { Button } from '../ui/button';
import { Input } from '../ui/input';

interface Props {
  profile: HealthProfile;
  entries: WaterEntry[];
  totalMl: number;
  trend7d: LifeTrendDay[];
  onQuickAdd: (amountMl: number) => Promise<void>;
  onDeleteWater: (id: string) => Promise<void>;
}

export function LifeWaterTab({
  profile,
  entries,
  totalMl,
  trend7d,
  onQuickAdd,
  onDeleteWater,
}: Props) {
  const [customMl, setCustomMl] = useState('');
  const pct = Math.min(Math.round((totalMl / Math.max(profile.waterGoalMl, 1)) * 100), 100);
  const maxTrend = Math.max(profile.waterGoalMl, ...trend7d.map((d) => d.waterMl), 1);

  const handleCustomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseInt(customMl, 10);
    if (!val || val < 1) return;
    await onQuickAdd(val);
    setCustomMl('');
  };

  return (
    <div className="space-y-4">
      {/* Hydration Meter */}
      <div className="rounded-2xl p-5 mobile-frosted-card space-y-4 text-center">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sky-500/15 border border-sky-400/30 text-sky-300 text-xs font-semibold">
          <Droplets className="w-3.5 h-3.5" /> Today&apos;s Hydration
        </div>
        <div>
          <p className="text-4xl font-bold text-[#F5F3EE] tabular-nums">
            {totalMl} <span className="text-base font-normal text-stone-400">ml</span>
          </p>
          <p className="text-xs text-stone-400 mt-1">
            {pct}% of {profile.waterGoalMl} ml daily goal
          </p>
        </div>
        <div className="h-3 bg-white/[0.08] rounded-full overflow-hidden">
          <div className="h-full bg-sky-400 rounded-full transition-all duration-300" style={{ width: `${pct}%` }} />
        </div>

        {/* One-tap Quick Add Buttons */}
        <div className="grid grid-cols-3 gap-2 pt-1">
          {[250, 500, 750].map((ml) => (
            <Button
              key={ml}
              type="button"
              onClick={() => onQuickAdd(ml)}
              className="h-11 bg-sky-500/15 hover:bg-sky-500/25 text-sky-200 border border-sky-400/30 font-semibold"
            >
              +{ml} ml
            </Button>
          ))}
        </div>

        <form onSubmit={handleCustomSubmit} className="flex gap-2 pt-1">
          <Input
            type="number"
            min="1"
            max="5000"
            placeholder="Custom amount (ml)"
            value={customMl}
            onChange={(e) => setCustomMl(e.target.value)}
            className="bg-white/[0.04] border-white/[0.1]"
          />
          <Button type="submit" variant="outline" className="shrink-0">
            <Plus className="w-4 h-4 mr-1" /> Add
          </Button>
        </form>
      </div>

      {/* 7-Day Hydration Bars */}
      <div className="rounded-2xl p-4 mobile-frosted-card space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-400">7-Day Hydration</h3>
        <div className="grid grid-cols-7 gap-2 items-end h-24 pt-2">
          {trend7d.map((day) => {
            const h = Math.max(Math.round((day.waterMl / maxTrend) * 100), day.waterMl > 0 ? 10 : 4);
            return (
              <div key={day.date} className="flex flex-col items-center gap-1 h-full justify-end">
                <div className="w-full max-w-[22px] bg-white/[0.06] rounded-t-md flex items-end h-16 overflow-hidden">
                  <div className="w-full bg-sky-400/80 rounded-t-md transition-all" style={{ height: `${h}%` }} />
                </div>
                <span className="text-[10px] text-stone-400 font-mono">{day.date.slice(8)}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Today's Water Entries */}
      <div className="rounded-2xl p-4 mobile-frosted-card space-y-2.5">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-400">
          Water Log Today ({entries.length})
        </h3>
        {entries.length === 0 ? (
          <p className="text-xs text-stone-400 py-4 text-center">Tap a quick button above to log water.</p>
        ) : (
          <div className="space-y-2">
            {entries.map((entry) => (
              <div
                key={entry.id}
                className="flex items-center justify-between rounded-xl bg-white/[0.04] border border-white/[0.07] px-3 py-2.5"
              >
                <div>
                  <p className="text-sm font-semibold text-sky-300 tabular-nums">+{entry.amountMl} ml</p>
                  <p className="text-[11px] text-stone-400">
                    {new Date(entry.loggedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteWater(entry.id)}
                  className="p-2 rounded-lg text-stone-400 hover:text-rose-400 hover:bg-rose-500/10"
                  title="Remove water entry"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
