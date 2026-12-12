import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  LayoutDashboard,
  Code2,
  Briefcase,
  HeartPulse,
  CheckCircle2,
  Circle,
  ArrowRight,
  Flame,
  Mail,
  Droplets,
  Activity,
  Sparkles,
} from 'lucide-react';
import { cn } from '../../lib/utils';

type StageTab = 'dashboard' | 'dsa' | 'career' | 'life';

const TABS: Array<{
  id: StageTab;
  label: string;
  route: string;
  icon: React.ComponentType<{ className?: string }>;
  summary: string;
}> = [
  {
    id: 'dashboard',
    label: 'Command Dashboard',
    route: '/',
    icon: LayoutDashboard,
    summary: 'Customizable grid uniting today’s focus, active priority milestones, streaks, and 30-day activity trends.',
  },
  {
    id: 'dsa',
    label: 'DSA & Concepts',
    route: '/dsa',
    icon: Code2,
    summary: 'Spaced-repetition revision scheduling paired with LeetCode & GeeksforGeeks daily solved deltas and algorithm notes.',
  },
  {
    id: 'career',
    label: 'Jobs & Enquiries',
    route: '/jobs · /email-enquiries',
    icon: Briefcase,
    summary: 'Separate pipelines for formal applications (with per-job PDF resumes) and cold HR enquiries convertible into applications.',
  },
  {
    id: 'life',
    label: 'DEVOS LIFE (Vital)',
    route: '/life',
    icon: HeartPulse,
    summary: 'Physically isolated health database tracking hydration, nutrition, workouts, and screen balance away from dev telemetry.',
  },
];

/**
 * Interactive preview stage reproducing real DevOS modules inside authentic chrome.
 * Clearly labeled as illustrative preview data inside the existing DevOS design tokens.
 */
export function LandingProductStage() {
  const [activeTab, setActiveTab] = useState<StageTab>('dashboard');
  const current = TABS.find((t) => t.id === activeTab) || TABS[0];

  return (
    <div className="bg-card border border-border rounded-xl overflow-hidden shadow-2xl">
      {/* Window Header & Module Tabs */}
      <div className="border-b border-border px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-background/60">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="w-2.5 h-2.5 rounded-full bg-border" />
            <span className="w-2.5 h-2.5 rounded-full bg-border" />
            <span className="w-2.5 h-2.5 rounded-full bg-primary/70" />
          </div>
          <span className="text-[11px] font-mono text-muted-foreground truncate">
            devos.app{current.route}
          </span>
          <span className="hidden sm:inline-block text-[10px] font-mono px-2 py-0.5 rounded bg-secondary border border-border text-muted-foreground">
            Interactive Preview
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Product module previews">
          {TABS.map((tab) => {
            const active = tab.id === activeTab;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border transition-colors',
                  active
                    ? 'bg-primary text-primary-foreground border-primary'
                    : 'bg-secondary/50 text-muted-foreground border-border hover:text-foreground hover:bg-secondary'
                )}
              >
                <tab.icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Stage Body */}
      <div className="p-5 md:p-6 bg-background/40">
        <p className="text-xs text-muted-foreground mb-5 max-w-2xl">{current.summary}</p>

        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          >
            {activeTab === 'dashboard' && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Active Priority Preview */}
                <div className="bg-card border border-border rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    <span>Current Active Priority</span>
                    <span className="text-primary">Active</span>
                  </div>
                  <p className="text-sm font-semibold text-foreground">
                    Distributed Systems &amp; System Design Prep
                  </p>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-muted-foreground">
                      <span>Progress</span>
                      <span className="text-foreground font-semibold font-mono">68%</span>
                    </div>
                    <div className="h-2 bg-secondary rounded-full overflow-hidden">
                      <div className="h-full bg-primary rounded-full w-[68%]" />
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center pt-1">
                    <div className="bg-secondary/40 rounded p-1.5">
                      <p className="text-[10px] text-muted-foreground">Daily</p>
                      <p className="text-xs font-bold text-foreground">2.5h</p>
                    </div>
                    <div className="bg-secondary/40 rounded p-1.5">
                      <p className="text-[10px] text-muted-foreground">Left</p>
                      <p className="text-xs font-bold text-foreground">14h</p>
                    </div>
                    <div className="bg-secondary/40 rounded p-1.5">
                      <p className="text-[10px] text-muted-foreground">Finish</p>
                      <p className="text-xs font-bold text-foreground">6 days</p>
                    </div>
                  </div>
                </div>

                {/* Today's Tasks Status Cycle Preview */}
                <div className="bg-card border border-border rounded-xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    <span>Today&apos;s Planner</span>
                    <span className="text-emerald-400">3 / 5 done</span>
                  </div>
                  <div className="space-y-2 text-xs">
                    <div className="flex items-center gap-2 text-muted-foreground line-through">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span className="truncate">Implement rate limiter middleware</span>
                    </div>
                    <div className="flex items-center gap-2 text-foreground">
                      <ArrowRight className="w-3.5 h-3.5 text-primary shrink-0" />
                      <span className="truncate flex-1">Revise sliding window patterns</span>
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-primary/15 text-primary font-medium">
                        In Progress
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-foreground">
                      <Circle className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                      <span className="truncate">Send 2 HR follow-up emails</span>
                    </div>
                  </div>
                </div>

                {/* Streak & Enquiries Summary Preview */}
                <div className="bg-card border border-border rounded-xl p-4 flex flex-col justify-between gap-3">
                  <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    <span>Developer &amp; Outreach Cadence</span>
                    <Flame className="w-3.5 h-3.5 text-amber-400" />
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="bg-secondary/40 border border-border/50 rounded-lg p-2.5">
                      <p className="text-[10px] text-muted-foreground">GitHub Streak</p>
                      <p className="text-lg font-bold font-mono text-foreground mt-0.5">14d</p>
                    </div>
                    <div className="bg-secondary/40 border border-border/50 rounded-lg p-2.5">
                      <p className="text-[10px] text-muted-foreground">DSA Revisions</p>
                      <p className="text-lg font-bold font-mono text-amber-400 mt-0.5">3 due</p>
                    </div>
                    <div className="bg-secondary/40 border border-border/50 rounded-lg p-2.5">
                      <p className="text-[10px] text-muted-foreground">Job Pipeline</p>
                      <p className="text-lg font-bold font-mono text-primary mt-0.5">18</p>
                    </div>
                    <div className="bg-secondary/40 border border-border/50 rounded-lg p-2.5">
                      <p className="text-[10px] text-muted-foreground">Replies</p>
                      <p className="text-lg font-bold font-mono text-emerald-400 mt-0.5">6</p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'dsa' && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-card border border-border rounded-xl p-4 space-y-3">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Difficulty Distribution
                  </span>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-lg p-2">
                      <p className="text-base font-bold font-mono text-emerald-400">112</p>
                      <p className="text-[10px] text-muted-foreground">Easy</p>
                    </div>
                    <div className="bg-amber-500/10 border border-amber-500/20 rounded-lg p-2">
                      <p className="text-base font-bold font-mono text-amber-400">198</p>
                      <p className="text-[10px] text-muted-foreground">Medium</p>
                    </div>
                    <div className="bg-rose-500/10 border border-rose-500/20 rounded-lg p-2">
                      <p className="text-base font-bold font-mono text-rose-400">51</p>
                      <p className="text-[10px] text-muted-foreground">Hard</p>
                    </div>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Daily activity logs store net new daily solves (`todayDelta`) rather than inflating graphs with lifetime totals.
                  </p>
                </div>

                <div className="md:col-span-2 bg-card border border-border rounded-xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      Scheduled Spaced-Repetition Queue
                    </span>
                    <span className="text-[10px] font-mono text-primary">Day +1 · +3 · +7 · +21</span>
                  </div>
                  {[
                    { title: 'LRU Cache', topic: 'DESIGN · HASHING', diff: 'MEDIUM', interval: 'Pass #3 due today' },
                    { title: 'Course Schedule II', topic: 'GRAPH · TOPO SORT', diff: 'MEDIUM', interval: 'Pass #2 in 2 days' },
                    { title: 'Median of Two Sorted Arrays', topic: 'BINARY SEARCH', diff: 'HARD', interval: 'Before Placement' },
                  ].map((item) => (
                    <div
                      key={item.title}
                      className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-secondary/40 border border-border/60 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-foreground truncate">{item.title}</p>
                        <p className="text-[10px] font-mono text-muted-foreground">{item.topic}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="text-[10px] font-mono text-primary block">{item.interval}</span>
                        <span className="text-[10px] text-muted-foreground">{item.diff}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'career' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-card border border-border rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      Application Stages &amp; Expiry Guard
                    </span>
                    <span className="text-[10px] font-mono text-muted-foreground">Cloudinary + Supabase</span>
                  </div>
                  <div className="grid grid-cols-4 gap-2 text-center">
                    {[
                      { stage: 'Applied', count: 11, cls: 'text-foreground' },
                      { stage: 'OA', count: 4, cls: 'text-sky-400' },
                      { stage: 'Interview', count: 3, cls: 'text-amber-400' },
                      { stage: 'Offer', count: 1, cls: 'text-emerald-400' },
                    ].map((col) => (
                      <div key={col.stage} className="bg-secondary/40 border border-border/50 rounded-lg p-2.5">
                        <p className={cn('text-lg font-bold font-mono', col.cls)}>{col.count}</p>
                        <p className="text-[10px] text-muted-foreground">{col.stage}</p>
                      </div>
                    ))}
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Per-application custom PDF resumes stored privately. Applications older than 3 months transition cleanly to Expired.
                  </p>
                </div>

                <div className="bg-card border border-border rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-primary" />
                      Cold Email Enquiries (Isolated Ledger)
                    </span>
                    <span className="text-[10px] font-mono text-emerald-400">Traceable Convert</span>
                  </div>
                  <div className="space-y-2 text-xs">
                    <div className="flex items-center justify-between p-2.5 rounded-lg bg-secondary/40 border border-border/60">
                      <div>
                        <p className="font-medium text-foreground">Stripe · engineering-careers@</p>
                        <p className="text-[10px] text-muted-foreground">Resume v4.2 · Follow-up scheduled</p>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-400 text-[10px]">
                        Follow-up
                      </span>
                    </div>
                    <div className="flex items-center justify-between p-2.5 rounded-lg bg-secondary/40 border border-border/60">
                      <div>
                        <p className="font-medium text-foreground">Linear · talent@</p>
                        <p className="text-[10px] text-muted-foreground">Converted → Linked Job Record</p>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-[10px]">
                        Converted
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'life' && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-card border border-emerald-500/25 rounded-xl p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-foreground flex items-center gap-1.5">
                      <Droplets className="w-4 h-4 text-sky-400" />
                      Hydration Target
                    </span>
                    <span className="font-mono text-sky-400 font-semibold">2,400 / 3,000 ml</span>
                  </div>
                  <div className="h-2 bg-secondary rounded-full overflow-hidden">
                    <div className="h-full bg-sky-400 rounded-full w-[80%]" />
                  </div>
                  <p className="text-[11px] text-muted-foreground">Offline queue syncs automatically when reconnected.</p>
                </div>

                <div className="bg-card border border-emerald-500/25 rounded-xl p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-foreground flex items-center gap-1.5">
                      <Activity className="w-4 h-4 text-emerald-400" />
                      Movement &amp; Workouts
                    </span>
                    <span className="font-mono text-emerald-400 font-semibold">45 min</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Strength &amp; cardio entries isolated inside `HEALTH_DATABASE_URL`, physically separated from work analytics.
                  </p>
                </div>

                <div className="bg-card border border-emerald-500/25 rounded-xl p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-foreground flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-emerald-400" />
                      Consent-Gated AI Coach
                    </span>
                    <span className="text-[10px] font-mono text-emerald-400">Opt-In Only</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Personal health data never flows into LLM prompts unless explicit user consent is granted in Goals &amp; Privacy.
                  </p>
                </div>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
