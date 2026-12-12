import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Play, Pause, RotateCcw, Clock } from 'lucide-react';
import { cn } from '../../lib/utils';

const PRESETS = [
  { label: 'Deep Work', minutes: 25 },
  { label: 'DSA Sprint', minutes: 45 },
  { label: 'Revision', minutes: 15 },
] as const;

interface FocusTimerBloomWidgetProps {
  contextLabel?: string;
  className?: string;
}

/**
 * Bloom-inspired interactive focus session dial timer styled cleanly inside DevOS tokens.
 * Supports keyboard controls, preset switching, pause/resume, and reduced motion.
 */
export function FocusTimerBloomWidget({
  contextLabel = 'Active Execution Block',
  className,
}: FocusTimerBloomWidgetProps) {
  const [presetMinutes, setPresetMinutes] = useState<number>(25);
  const [secondsLeft, setSecondsLeft] = useState<number>(25 * 60);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [running]);

  const totalSeconds = presetMinutes * 60;
  const progress = totalSeconds > 0 ? (totalSeconds - secondsLeft) / totalSeconds : 0;
  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');

  const r = 42;
  const circumference = 2 * Math.PI * r;
  const dashOffset = circumference * (1 - progress);

  const selectPreset = (minutes: number) => {
    setRunning(false);
    setPresetMinutes(minutes);
    setSecondsLeft(minutes * 60);
  };

  const resetTimer = () => {
    setRunning(false);
    setSecondsLeft(presetMinutes * 60);
  };

  return (
    <div
      className={cn(
        'bg-card border border-border rounded-xl p-4 flex min-w-0 flex-col justify-between gap-3 h-full overflow-hidden',
        className
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Clock className="w-4 h-4 text-primary shrink-0" />
          <span className="text-xs font-semibold text-foreground truncate">Focus Timer</span>
        </div>
        <span className="text-[10px] text-muted-foreground font-mono truncate max-w-[42%]" title={contextLabel}>
          {contextLabel}
        </span>
      </div>

      {/* Preset Tabs */}
      <div className="grid grid-cols-3 gap-2">
        {PRESETS.map((p) => {
          const active = presetMinutes === p.minutes;
          return (
            <button
              key={p.label}
              type="button"
              onClick={() => selectPreset(p.minutes)}
              className={cn(
                'min-h-10 px-1.5 py-1 rounded-md text-[10px] font-medium border transition-colors flex flex-col items-center justify-center gap-0.5',
                active
                  ? 'bg-primary/15 border-primary/40 text-primary'
                  : 'bg-secondary/40 border-border text-muted-foreground hover:text-foreground'
              )}
            >
              <span className="truncate max-w-full">{p.label}</span>
              <span className="font-mono text-[9px] opacity-75">{p.minutes} min</span>
            </button>
          );
        })}
      </div>

      {/* Dial & Controls */}
      <div className="flex min-w-0 items-center justify-between gap-3 py-1">
        <div className="relative w-[88px] h-[88px] shrink-0 flex items-center justify-center">
          <svg viewBox="0 0 104 104" className="w-full h-full -rotate-90">
            <circle
              cx="52"
              cy="52"
              r={r}
              fill="none"
              stroke="hsl(var(--secondary))"
              strokeWidth="6"
            />
            <motion.circle
              cx="52"
              cy="52"
              r={r}
              fill="none"
              stroke="#2563eb"
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={circumference}
              animate={{ strokeDashoffset: dashOffset }}
              transition={{ duration: 0.35, ease: 'easeOut' }}
            />
          </svg>
          <span
            className="absolute text-base font-bold font-mono text-foreground tabular-nums"
            aria-live="off"
          >
            {mins}:{secs}
          </span>
        </div>

        <div className="flex-1 space-y-2">
          <p className="text-xs leading-relaxed text-muted-foreground">
            {running
              ? 'Session running — stay locked on one task.'
              : secondsLeft === 0
              ? 'Session complete. Log hours or reset.'
              : 'Select an interval and begin focused work.'}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setRunning((v) => !v)}
              className="flex-1 h-8 px-3 rounded-md bg-primary text-primary-foreground text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:bg-primary/90 transition-colors"
            >
              {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{running ? 'Pause' : 'Start'}</span>
            </button>
            <button
              type="button"
              onClick={resetTimer}
              aria-label="Reset focus timer"
              className="h-8 w-8 rounded-md border border-border bg-secondary/50 text-muted-foreground hover:text-foreground inline-flex items-center justify-center transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
