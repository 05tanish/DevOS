import { useState } from 'react';
import { motion } from 'motion/react';
import { Briefcase } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface FunnelStageItem {
  stage: string;
  label: string;
  count: number;
  color: string;
}

interface PipelineFunnelBloomWidgetProps {
  stages?: FunnelStageItem[];
  badgeText?: string;
  className?: string;
}

const DEFAULT_STAGES: FunnelStageItem[] = [
  { stage: 'WISHLIST', label: 'Wishlist', count: 14, color: '#64748b' },
  { stage: 'APPLIED', label: 'Applied', count: 22, color: '#2563eb' },
  { stage: 'OA', label: 'Online Assessment', count: 9, color: '#0ea5e9' },
  { stage: 'INTERVIEW', label: 'Interview', count: 5, color: '#f59e0b' },
  { stage: 'OFFER', label: 'Offer', count: 2, color: '#22c55e' },
];

/**
 * Bloom-inspired interactive conversion funnel for DevOS Career / Job Pipeline stages.
 */
export function PipelineFunnelBloomWidget({
  stages = DEFAULT_STAGES,
  badgeText,
  className,
}: PipelineFunnelBloomWidgetProps) {
  const [selectedStage, setSelectedStage] = useState<string>(stages[1]?.stage || stages[0].stage);
  const maxCount = Math.max(1, ...stages.map((s) => s.count));
  const totalCount = stages.reduce((acc, s) => acc + s.count, 0);
  const active = stages.find((s) => s.stage === selectedStage) || stages[0];

  return (
    <div
      className={cn(
        'bg-card border border-border rounded-xl p-4 flex flex-col justify-between gap-3 h-full',
        className
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Briefcase className="w-4 h-4 text-primary shrink-0" />
          <span className="text-xs font-semibold text-foreground truncate">Pipeline Funnel</span>
        </div>
        {badgeText && (
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-secondary text-muted-foreground border border-border shrink-0">
            {badgeText}
          </span>
        )}
      </div>

      <div className="space-y-2">
        {stages.map((item) => {
          const widthPct = Math.max(8, Math.round((item.count / maxCount) * 100));
          const isSelected = item.stage === selectedStage;
          return (
            <button
              key={item.stage}
              type="button"
              onClick={() => setSelectedStage(item.stage)}
              className={cn(
                'w-full text-left rounded-lg px-2.5 py-1.5 border transition-colors',
                isSelected
                  ? 'bg-secondary border-primary/40'
                  : 'bg-secondary/25 border-border/50 hover:bg-secondary/50'
              )}
            >
              <div className="flex items-center justify-between text-[11px] mb-1">
                <span className="font-medium text-foreground">{item.label}</span>
                <span className="font-mono font-semibold text-foreground tabular-nums">
                  {item.count}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-background/80 overflow-hidden">
                <motion.div
                  className="h-full rounded-full"
                  style={{ backgroundColor: item.color }}
                  initial={{ width: 0 }}
                  whileInView={{ width: `${widthPct}%` }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                />
              </div>
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between text-[11px] text-muted-foreground border-t border-border/50 pt-2">
        <span>
          Stage: <strong className="text-foreground">{active.label}</strong>
        </span>
        <span className="font-mono tabular-nums">
          {totalCount > 0 ? Math.round((active.count / totalCount) * 100) : 0}% of active funnel
        </span>
      </div>
    </div>
  );
}
