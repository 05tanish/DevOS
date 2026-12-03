import { Link } from 'react-router-dom';
import { Camera, CalendarCheck, Flame, Sparkles, TrendingUp, ArrowUpRight, Download, Smartphone } from 'lucide-react';
import { usePwaStore } from '../../stores/pwaStore';
import { installOrShowInstructions } from '../../lib/pwa';

export interface MobileDashStats {
  priority?: {
    active: {
      id: string;
      title: string;
      progress: number;
      estimatedTotalHours: number;
      hoursCompleted: number;
      dailyHoursAlloc: number;
    } | null;
    next: { id: string; title: string; priorityLevel: string } | null;
  };
  tasks: { dueToday: number; completedToday: number; pending: number };
  dsa: { totalSolved: number; dueRevisions: number };
  github: {
    currentStreak: number;
    longestStreak: number;
    totalCommits: number;
    todayCommits: number;
    hasCommittedToday: boolean;
  };
  learning: { minutesToday: number };
  jobs: Record<string, number>;
  notes: { pinned: number; total: number };
}

interface MobileDashboardInsightsProps {
  stats: MobileDashStats;
}

const WAVE_BARS = [
  24, 34, 28, 42, 30, 52, 46, 38, 62, 86, 100, 74, 48, 56, 40, 32, 44, 30, 36, 26, 22,
];

function SegmentedArcGauge({ score }: { score: number }) {
  const totalTicks = 17;
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const activeTicks = Math.round((clamped / 100) * totalTicks);
  const cx = 70;
  const cy = 62;
  const rInner = 40;
  const rOuter = 52;

  return (
    <div className="relative flex flex-col items-center justify-center pt-1">
      <progress value={clamped} max={100} aria-label="Daily performance score" className="sr-only" />
      <svg viewBox="0 0 140 76" className="w-32 h-[70px] overflow-visible" aria-hidden="true">
        {Array.from({ length: totalTicks }).map((_, idx) => {
          const t = idx / (totalTicks - 1);
          const angleDeg = -180 + t * 180;
          const rad = (angleDeg * Math.PI) / 180;
          const x1 = cx + rInner * Math.cos(rad);
          const y1 = cy + rInner * Math.sin(rad);
          const x2 = cx + rOuter * Math.cos(rad);
          const y2 = cy + rOuter * Math.sin(rad);
          const isActive = idx < activeTicks;
          return (
            <line
              key={idx}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={isActive ? '#E5A23C' : 'rgba(255,255,255,0.16)'}
              strokeWidth="4.2"
              strokeLinecap="round"
            />
          );
        })}
      </svg>
      <span className="-mt-7 text-2xl font-bold tracking-tight text-[#E5A23C] tabular-nums" aria-hidden="true">
        {clamped}
      </span>
    </div>
  );
}

export function MobileDashboardInsights({ stats }: MobileDashboardInsightsProps) {
  const { openCaptureModal, openAssistant, isStandalone, deferredPrompt } = usePwaStore();

  const totalDayTasks = Math.max(1, stats.tasks.completedToday + stats.tasks.pending);
  const taskRatio = Math.round((stats.tasks.completedToday / totalDayTasks) * 65);
  const streakBonus = stats.github.hasCommittedToday ? 20 : Math.min(15, stats.github.currentStreak * 3);
  const studyBonus = Math.min(15, Math.round((stats.learning.minutesToday / 90) * 15));
  const dailyPerformance = Math.min(100, Math.max(12, taskRatio + streakBonus + studyBonus));

  const momentumScore = Math.min(
    100,
    Math.max(
      25,
      Math.round(
        dailyPerformance * 0.6 +
          Math.min(25, stats.github.currentStreak * 4) +
          (stats.dsa.dueRevisions === 0 ? 15 : Math.max(4, 15 - stats.dsa.dueRevisions))
      )
    )
  );

  const momentumLabel =
    momentumScore >= 75 ? 'High Momentum' : momentumScore >= 50 ? 'Good Condition' : 'Building Pace';

  const activeQueueCount = stats.tasks.pending + stats.dsa.dueRevisions;
  const totalJobs = Object.values(stats.jobs || {}).reduce((sum, n) => sum + (Number(n) || 0), 0);

  const recommendationText = stats.priority?.active
    ? `Focus on "${stats.priority.active.title}" (${Math.round(stats.priority.active.progress)}% complete) while your backlog is ${stats.tasks.pending} tasks.`
    : stats.dsa.dueRevisions > 0
    ? `You have ${stats.dsa.dueRevisions} spaced-repetition DSA problem${stats.dsa.dueRevisions > 1 ? 's' : ''} due today. Ask AI to plan your session.`
    : `Clear your ${stats.tasks.pending} pending task${stats.tasks.pending === 1 ? '' : 's'} or capture a new note with Smart Camera.`;

  return (
    <div className="space-y-3.5 pb-4">
      {/* Row 1: Two Bento Metric Cards matching Reference Screen 2 */}
      <div className="grid grid-cols-2 gap-3">
        {/* Card Left: Active Focus / Queue */}
        <Link
          to="/dsa"
          className="mobile-frosted-card rounded-[22px] p-4 flex flex-col justify-between min-h-[164px] active:scale-[0.99] transition-transform"
        >
          <div>
            <p className="text-[12px] font-medium text-stone-300">Focus Queue</p>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-[28px] font-bold tracking-tight text-[#E5A23C] tabular-nums leading-none">
                {activeQueueCount}
              </span>
              <span className="text-xs font-medium text-[#E5A23C]/90">Items</span>
            </div>
          </div>

          <div className="my-2 flex items-center justify-between gap-[3px] h-10" aria-hidden="true">
            {WAVE_BARS.map((height, i) => {
              const isPeak = i >= 8 && i <= 11;
              return (
                <span
                  key={i}
                  className="w-[2px] rounded-full"
                  style={{
                    height: `${Math.max(18, Math.round((height / 100) * 34))}px`,
                    backgroundColor: isPeak ? '#E5A23C' : 'rgba(255,255,255,0.22)',
                  }}
                />
              );
            })}
          </div>

          <p className="text-[11px] text-stone-400">
            {stats.tasks.completedToday} done · {stats.dsa.dueRevisions} DSA due
          </p>
        </Link>

        {/* Card Right: Daily Performance Segmented Gauge */}
        <Link
          to="/planner"
          className="mobile-frosted-card rounded-[22px] p-4 flex flex-col justify-between min-h-[164px] active:scale-[0.99] transition-transform"
        >
          <p className="text-[12px] font-medium text-stone-300">Daily Performance</p>
          <SegmentedArcGauge score={dailyPerformance} />
          <p className="text-[11px] text-stone-400 text-center">
            {stats.learning.minutesToday}m focus logged
          </p>
        </Link>
      </div>

      {/* Row 2: Hero Full-Width Momentum Score Card with Sine Waves */}
      <div className="mobile-frosted-card rounded-[24px] p-5 relative overflow-hidden">
        <div className="text-center space-y-1">
          <p className="text-[12px] font-medium text-stone-300">Developer Momentum</p>
          <p className="text-[44px] font-bold tracking-tight text-[#E07A48] leading-none pt-1 tabular-nums">
            {momentumScore}
          </p>
          <p className="text-sm font-semibold text-[#F5F3EE] pt-0.5">{momentumLabel}</p>
          <p className="text-[11px] text-stone-400">
            {stats.github.todayCommits} commits today · {stats.notes.total} notes in vault
          </p>
        </div>

        {/* Decorative Multi-wave Visualization */}
        <svg viewBox="0 0 320 72" className="w-full h-16 my-3 overflow-visible" aria-hidden="true">
          <defs>
            <linearGradient id="devos-wave-amber" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="rgba(229,162,60,0.05)" />
              <stop offset="50%" stopColor="rgba(229,162,60,0.85)" />
              <stop offset="100%" stopColor="rgba(229,162,60,0.05)" />
            </linearGradient>
            <linearGradient id="devos-wave-rose" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="rgba(224,122,72,0.05)" />
              <stop offset="50%" stopColor="rgba(224,122,72,0.75)" />
              <stop offset="100%" stopColor="rgba(224,122,72,0.05)" />
            </linearGradient>
            <linearGradient id="devos-wave-slate" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="rgba(148,163,184,0.05)" />
              <stop offset="50%" stopColor="rgba(186,204,226,0.55)" />
              <stop offset="100%" stopColor="rgba(148,163,184,0.05)" />
            </linearGradient>
          </defs>
          <path
            d="M0 36 C 45 10, 85 60, 130 36 C 175 12, 225 60, 270 36 C 295 22, 310 30, 320 36"
            fill="none"
            stroke="url(#devos-wave-amber)"
            strokeWidth="2"
          />
          <path
            d="M0 38 C 50 58, 95 14, 155 38 C 215 62, 255 18, 320 38"
            fill="none"
            stroke="url(#devos-wave-rose)"
            strokeWidth="1.7"
          />
          <path
            d="M0 34 C 65 20, 115 52, 175 34 C 235 16, 280 50, 320 34"
            fill="none"
            stroke="url(#devos-wave-slate)"
            strokeWidth="1.35"
          />
        </svg>

        {/* Bottom 3-Column Metrics */}
        <div className="grid grid-cols-3 items-center pt-1 text-center">
          <div>
            <p className="text-[11px] text-stone-400">DSA Solved</p>
            <p className="text-base font-semibold text-[#F5F3EE] tabular-nums">{stats.dsa.totalSolved}</p>
          </div>
          <div className="flex flex-col items-center">
            <div className="w-8 h-8 rounded-full bg-white/[0.06] border border-white/[0.1] flex items-center justify-center">
              <Flame className="w-4 h-4 text-[#E5A23C]" />
            </div>
            <span className="text-[10px] text-stone-400 mt-1">{stats.github.currentStreak}d Streak</span>
          </div>
          <div>
            <p className="text-[11px] text-stone-400">Jobs Active</p>
            <p className="text-base font-semibold text-[#F5F3EE] tabular-nums">{totalJobs}</p>
          </div>
        </div>
      </div>

      {/* Row 3: AI Recommendation Card (matches Screen 3 glassmorphic banner) */}
      <button
        type="button"
        onClick={openAssistant}
        className="w-full text-left mobile-ai-banner rounded-[22px] p-4 transition-transform active:scale-[0.99]"
      >
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <div className="flex items-center gap-2">
            <span className="w-5 h-5 rounded-md bg-gradient-to-br from-emerald-400/25 via-sky-400/25 to-amber-400/30 border border-white/15 flex items-center justify-center">
              <Sparkles className="w-3 h-3 text-amber-300" />
            </span>
            <span className="text-xs font-semibold text-[#F5F3EE]">AI Recommendation</span>
          </div>
          <ArrowUpRight className="w-4 h-4 text-stone-400" />
        </div>
        <p className="text-xs text-stone-300 leading-relaxed">{recommendationText}</p>
      </button>

      {/* Row 4: Two Compact Bottom Quick Tiles matching bottom of Screen 2 */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={openCaptureModal}
          className="mobile-frosted-card rounded-[22px] p-4 flex items-center gap-3 text-left min-h-[72px] active:scale-[0.99] transition-transform"
        >
          <div className="w-10 h-10 rounded-full bg-amber-400/15 border border-amber-400/25 flex items-center justify-center shrink-0">
            <Camera className="w-4 h-4 text-[#E5A23C]" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#F5F3EE] truncate">Smart Capture</p>
            <p className="text-[10px] text-stone-400 truncate">Scan job, DSA, note</p>
          </div>
        </button>

        <Link
          to="/planner"
          className="mobile-frosted-card rounded-[22px] p-4 flex items-center gap-3 text-left min-h-[72px] active:scale-[0.99] transition-transform"
        >
          <div className="w-10 h-10 rounded-full bg-emerald-400/15 border border-emerald-400/25 flex items-center justify-center shrink-0">
            <CalendarCheck className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#F5F3EE] truncate">Upcoming Plan</p>
            <p className="text-[10px] text-stone-400 truncate">
              {stats.tasks.pending > 0 ? `${stats.tasks.pending} tasks today` : 'Schedule clear'}
            </p>
          </div>
        </Link>
      </div>

      {/* Subtle shortcut to active goal */}
      {stats.priority?.active && (
        <Link
          to="/priority"
          className="mobile-frosted-card rounded-[18px] px-4 py-3 flex items-center justify-between text-xs"
        >
          <span className="flex items-center gap-2 text-stone-300 truncate">
            <TrendingUp className="w-3.5 h-3.5 text-[#E5A23C] shrink-0" />
            <span className="truncate font-medium">{stats.priority.active.title}</span>
          </span>
          <span className="text-[#E5A23C] font-semibold tabular-nums shrink-0 ml-2">
            {Math.round(stats.priority.active.progress)}%
          </span>
        </Link>
      )}

      {/* Install / Download DevOS PWA Banner (mobile browser only, hidden once installed) */}
      {!isStandalone && (
        <div className="mobile-frosted-card rounded-[22px] p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full bg-amber-400/15 border border-amber-400/25 flex items-center justify-center shrink-0">
              <Smartphone className="w-4 h-4 text-[#E5A23C]" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#F5F3EE] truncate">Get DevOS Mobile App</p>
              <p className="text-[10px] text-stone-400 truncate">
                {deferredPrompt ? 'One-tap install available' : 'Install for offline & push alerts'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void installOrShowInstructions()}
            className="min-h-[44px] px-4 rounded-full bg-[#E5A23C] text-[#0D0D0C] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 active:scale-95 transition-transform"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download</span>
          </button>
        </div>
      )}
    </div>
  );
}
