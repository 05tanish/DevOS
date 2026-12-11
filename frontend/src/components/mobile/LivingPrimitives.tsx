import React from 'react';
import { Sparkles, X } from 'lucide-react';
import { cn } from '../../lib/utils';

interface MobileSectionHeaderProps {
  title: string;
  meta?: string;
  action?: React.ReactNode;
  className?: string;
}

export function MobileSectionHeader({ title, meta, action, className }: MobileSectionHeaderProps) {
  return (
    <div className={cn('flex items-baseline justify-between gap-3 pb-2 border-b border-white/[0.07]', className)}>
      <div className="min-w-0 flex items-baseline gap-2">
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#9B9993]">
          {title}
        </h2>
        {meta && <span className="text-[11px] font-mono text-[#6D6C68] tabular-nums">{meta}</span>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export interface MobileSegmentOption<T extends string> {
  value: T;
  label: string;
  count?: number;
}

interface MobileSegmentedRailProps<T extends string> {
  options: MobileSegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
  className?: string;
  accent?: 'amber' | 'emerald' | 'sky';
}

export function MobileSegmentedRail<T extends string>({
  options,
  value,
  onChange,
  ariaLabel = 'Filter options',
  className,
  accent = 'amber',
}: MobileSegmentedRailProps<T>) {
  const activeStyle =
    accent === 'emerald'
      ? 'bg-emerald-400/15 text-emerald-300 border-emerald-400/35'
      : accent === 'sky'
      ? 'bg-sky-400/15 text-sky-300 border-sky-400/35'
      : 'bg-[#E4A84B]/15 text-[#E4A84B] border-[#E4A84B]/35';

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn('flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5', className)}
    >
      {options.map((opt) => {
        const selected = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(opt.value)}
            className={cn(
              'min-h-[38px] px-3.5 rounded-full border text-xs font-medium whitespace-nowrap transition-colors shrink-0 inline-flex items-center gap-1.5 active:scale-[0.98]',
              selected
                ? activeStyle
                : 'bg-[#151619] border-white/[0.08] text-[#9B9993] hover:text-[#F3F1EC]'
            )}
          >
            <span>{opt.label}</span>
            {opt.count !== undefined && (
              <span className={cn('text-[10px] font-mono tabular-nums', selected ? 'opacity-90' : 'text-[#6D6C68]')}>
                {opt.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export interface MobileMetricItem {
  label: string;
  value: string | number;
  tone?: 'default' | 'amber' | 'emerald' | 'sky' | 'rose';
}

export function MobileMetricStrip({
  items,
  className,
}: {
  items: MobileMetricItem[];
  className?: string;
}) {
  const toneClass: Record<NonNullable<MobileMetricItem['tone']>, string> = {
    default: 'text-[#F3F1EC]',
    amber: 'text-[#E4A84B]',
    emerald: 'text-emerald-400',
    sky: 'text-sky-400',
    rose: 'text-rose-400',
  };

  return (
    <div
      className={cn(
        'grid divide-x divide-white/[0.08] rounded-2xl bg-[#151619] border border-white/[0.075]',
        items.length === 2 ? 'grid-cols-2' : items.length === 4 ? 'grid-cols-4' : 'grid-cols-3',
        className
      )}
    >
      {items.map((item) => (
        <div key={item.label} className="px-3 py-2.5 text-center min-w-0">
          <p className={cn('text-lg font-semibold tabular-nums leading-tight', toneClass[item.tone || 'default'])}>
            {item.value}
          </p>
          <p className="text-[10px] font-medium uppercase tracking-wider text-[#8C8A84] truncate mt-0.5">
            {item.label}
          </p>
        </div>
      ))}
    </div>
  );
}

interface MobileAmbientBannerProps {
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  onDismiss?: () => void;
  tone?: 'amber' | 'rose' | 'sky' | 'emerald';
  className?: string;
}

export function MobileAmbientBanner({
  title,
  message,
  actionLabel,
  onAction,
  onDismiss,
  tone = 'amber',
  className,
}: MobileAmbientBannerProps) {
  const toneBorder =
    tone === 'rose'
      ? 'border-rose-400/25 bg-rose-500/[0.07]'
      : tone === 'sky'
      ? 'border-sky-400/25 bg-sky-500/[0.07]'
      : tone === 'emerald'
      ? 'border-emerald-400/25 bg-emerald-500/[0.07]'
      : 'border-[#E4A84B]/25 bg-[#E4A84B]/[0.07]';

  const iconTint =
    tone === 'rose'
      ? 'text-rose-300'
      : tone === 'sky'
      ? 'text-sky-300'
      : tone === 'emerald'
      ? 'text-emerald-300'
      : 'text-[#E4A84B]';

  return (
    <div className={cn('rounded-2xl border px-3.5 py-3 flex items-start gap-3', toneBorder, className)}>
      <Sparkles className={cn('w-4 h-4 shrink-0 mt-0.5', iconTint)} aria-hidden="true" />
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#D7D4CC]">
            {title}
          </p>
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label={`Dismiss ${title}`}
              className="w-7 h-7 -mr-1 -mt-1 rounded-full text-[#8C8A84] hover:text-[#F3F1EC] flex items-center justify-center"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
        <p className="text-xs text-[#C7C4BC] leading-relaxed">{message}</p>
        {actionLabel && onAction && (
          <button
            type="button"
            onClick={onAction}
            className={cn('min-h-[34px] text-xs font-semibold inline-flex items-center gap-1 pt-0.5', iconTint)}
          >
            {actionLabel} →
          </button>
        )}
      </div>
    </div>
  );
}

interface MobileEmptyStateProps {
  icon: React.ElementType;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function MobileEmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
}: MobileEmptyStateProps) {
  return (
    <div className="rounded-2xl border border-dashed border-white/[0.1] bg-[#151619]/60 px-5 py-9 text-center space-y-3">
      <div className="w-10 h-10 rounded-full bg-white/[0.05] border border-white/[0.08] flex items-center justify-center mx-auto">
        <Icon className="w-4 h-4 text-[#9B9993]" aria-hidden="true" />
      </div>
      <div className="space-y-1 max-w-xs mx-auto">
        <p className="text-sm font-medium text-[#F3F1EC]">{title}</p>
        <p className="text-xs text-[#8C8A84] leading-relaxed">{description}</p>
      </div>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="min-h-[42px] px-4 rounded-full bg-[#E4A84B] text-[#0E0F11] text-xs font-semibold inline-flex items-center justify-center active:scale-95 transition-transform"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
