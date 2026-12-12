import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ArrowDown,
  ShieldCheck,
  Smartphone,
  Download,
  Code2,
  CalendarCheck,
  Briefcase,
  FileText,
  Camera,
  Sparkles,
  HeartPulse,
  Lock,
  CheckCircle2,
  WifiOff,
  RefreshCw,
} from 'lucide-react';
import { usePwaStore } from '../stores/pwaStore';
import { installOrShowInstructions } from '../lib/pwa';
import { HeroBladeCanvas } from '../components/three/HeroBladeCanvas';
import { MysticBladeStaticSvg } from '../components/three/MysticBladeStaticSvg';
import { AtmosphericFieldCanvas } from '../components/canvas/AtmosphericFieldCanvas';
import {
  CinematicReveal,
  HeroEntrance,
  StaggerGrid,
  StaggerCard,
} from '../components/motion/MotionPrimitives';
import { LandingProductStage } from '../components/landing/LandingProductStage';
import { ActivityRingsBloomWidget } from '../components/widgets/ActivityRingsBloomWidget';
import { FocusTimerBloomWidget } from '../components/widgets/FocusTimerBloomWidget';
import { PipelineFunnelBloomWidget } from '../components/widgets/PipelineFunnelBloomWidget';
import { Button } from '../components/ui/button';

const WORKSPACE_PILLARS = [
  {
    icon: CalendarCheck,
    title: 'Plan your day',
    desc: 'Set priorities, organize tasks, and see what deserves your attention next.',
  },
  {
    icon: Code2,
    title: 'Practice & build',
    desc: 'Track coding practice, revisit DSA concepts, and follow your GitHub activity.',
  },
  {
    icon: Briefcase,
    title: 'Move your career forward',
    desc: 'Keep applications, recruiter follow-ups, placement opportunities, and contacts together.',
  },
  {
    icon: FileText,
    title: 'Keep what you learn',
    desc: 'Collect notes and resources, and pick up your reading where you left off.',
  },
  {
    icon: Camera,
    title: 'Capture the useful bits',
    desc: 'Turn details from screenshots into suggestions you can review and save.',
  },
  {
    icon: HeartPulse,
    title: 'Make room for yourself',
    desc: 'Keep track of hydration, meals, workouts, and screen time alongside your goals.',
  },
];

export default function LandingPage() {
  const { isStandalone, deferredPrompt } = usePwaStore();

  return (
    <div className="min-h-screen bg-background text-foreground selection:bg-primary/30 selection:text-foreground">
      {/* Scene 01 — Restrained Navigation */}
      <header className="sticky top-0 z-30 border-b border-border/80 bg-background/85 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5 shrink-0">
            <div className="w-8 h-8 rounded-lg bg-black border border-border flex items-center justify-center overflow-hidden p-0.5">
              <MysticBladeStaticSvg />
            </div>
            <span className="font-semibold text-base tracking-tight text-foreground">DevOS</span>
          </Link>

          <nav aria-label="Landing sections" className="hidden md:flex items-center gap-6 text-xs text-muted-foreground">
            <a href="#experience" className="hover:text-foreground transition-colors">Workspace</a>
            <a href="#capabilities" className="hover:text-foreground transition-colors">What you can do</a>
            <a href="#workspace" className="hover:text-foreground transition-colors">Modules</a>
            <a href="#security" className="hover:text-foreground transition-colors">Privacy</a>
            <a href="#pwa" className="hover:text-foreground transition-colors">Install</a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {!isStandalone && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void installOrShowInstructions()}
                className="hidden sm:inline-flex h-8 text-xs gap-1.5"
              >
                <Download className="w-3.5 h-3.5 text-primary" />
                <span>Install App</span>
              </Button>
            )}
            <Button asChild size="sm" className="h-8 text-xs gap-1.5">
              <Link to="/login">
                <span>Sign In</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </Button>
          </div>
        </div>
      </header>

      {/* Scene 02 — Cinematic Hero + Three.js Mystic Blade + Canvas 2D Backdrop */}
      <section className="relative overflow-hidden border-b border-border">
        <div className="absolute inset-0 pointer-events-none">
          <AtmosphericFieldCanvas density={38} showConnections />
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(680px 420px at 72% 45%, rgba(37, 99, 235, 0.12), transparent 68%)',
            }}
          />
        </div>

        <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 py-14 md:py-20 lg:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
            <div className="lg:col-span-7 space-y-6">
              <HeroEntrance delay={0.04}>
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-card border border-border text-[11px] font-mono text-muted-foreground">
                  <span className="w-1.5 h-1.5 rounded-full bg-primary" />
                  <span>PERSONAL OPERATING SYSTEM FOR DEVELOPERS</span>
                </div>
              </HeroEntrance>

              <HeroEntrance delay={0.1}>
                <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-foreground leading-[1.12]">
                  Build with focus.{' '}
                  <span className="font-serif italic font-normal text-primary">
                    Move forward.
                  </span>{' '}
                </h1>
              </HeroEntrance>

              <HeroEntrance delay={0.16}>
                <p className="text-sm sm:text-base text-muted-foreground max-w-xl leading-relaxed">
                  Make progress without scattering your attention. DevOS brings planning, coding
                  practice, career steps, notes, and personal routines into one workspace.
                </p>
              </HeroEntrance>

              <HeroEntrance delay={0.22}>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Button asChild size="lg" className="h-10 px-5 text-sm gap-2">
                    <Link to="/login">
                      <span>Open DevOS</span>
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  </Button>
                  <Button asChild variant="outline" size="lg" className="h-10 px-5 text-sm gap-2">
                    <a href="#experience">
                      <span>See the workspace</span>
                      <ArrowDown className="w-4 h-4" />
                    </a>
                  </Button>
                </div>
              </HeroEntrance>

              <HeroEntrance delay={0.28}>
                <div className="grid grid-cols-3 gap-4 pt-4 border-t border-border/70 max-w-lg text-xs">
                  <div>
                    <p className="font-mono font-semibold text-foreground">Plan</p>
                    <p className="text-muted-foreground mt-0.5">Choose what matters</p>
                  </div>
                  <div>
                    <p className="font-mono font-semibold text-foreground">Practice</p>
                    <p className="text-muted-foreground mt-0.5">Build a steady rhythm</p>
                  </div>
                  <div>
                    <p className="font-mono font-semibold text-foreground">Progress</p>
                    <p className="text-muted-foreground mt-0.5">Keep moving forward</p>
                  </div>
                </div>
              </HeroEntrance>
            </div>

            {/* Seamless 3D Hero Stage */}
            <div className="lg:col-span-5 relative flex flex-col items-center justify-center">
              <div
                className="relative w-full h-[340px] sm:h-[420px] lg:h-[460px] flex items-center justify-center"
                style={{
                  maskImage: 'radial-gradient(closest-side, black 78%, transparent 100%)',
                  WebkitMaskImage: 'radial-gradient(closest-side, black 78%, transparent 100%)',
                }}
              >
                <HeroBladeCanvas className="w-full h-full" />
              </div>
              <div className="mt-1 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-card/80 border border-border/80 text-[10px] font-mono text-muted-foreground">
                <span className="w-1.5 h-1.5 rounded-full bg-primary" />
                <span>THE DEVOS EMBLEM</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Scene 03 — Genuine Product Experience Stage */}
      <section id="experience" className="py-16 md:py-20 border-b border-border scroll-mt-14">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-8">
          <CinematicReveal>
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-mono uppercase tracking-wider text-primary">
                A look inside DevOS
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                A clearer view of what you’re working toward.
              </h2>
              <p className="text-sm text-muted-foreground">
                Explore how planning, learning, and career tracking fit together. The preview uses
                example values; your workspace reflects your own activity.
              </p>
            </div>
          </CinematicReveal>

          <CinematicReveal delay={0.08}>
            <LandingProductStage />
          </CinematicReveal>
        </div>
      </section>

      {/* Scene 04 — Interactive Capabilities Powered by Selected Bloom Widgets */}
      <section id="capabilities" className="py-16 md:py-20 border-b border-border bg-card/25 scroll-mt-14">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-8">
          <CinematicReveal>
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="max-w-2xl space-y-2">
                <p className="text-xs font-mono uppercase tracking-wider text-primary">
                  Your progress, at a glance
                </p>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                  Small signals that help you find your next step.
                </h2>
                <p className="text-sm text-muted-foreground">
                  Explore a few ways to see your daily rhythm, focus time, and career pipeline.
                  These examples use sample values; your dashboard uses your own data.
                </p>
              </div>
              <span className="text-[11px] font-mono text-muted-foreground border border-border rounded-md px-2.5 py-1 bg-card self-start md:self-auto">
                Try the controls
              </span>
            </div>
          </CinematicReveal>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <CinematicReveal delay={0.04}>
              <ActivityRingsBloomWidget badgeText="Interactive Demo" />
            </CinematicReveal>
            <CinematicReveal delay={0.1}>
              <FocusTimerBloomWidget contextLabel="Deep Work Session" />
            </CinematicReveal>
            <CinematicReveal delay={0.16}>
              <PipelineFunnelBloomWidget badgeText="Sample Pipeline" />
            </CinematicReveal>
          </div>
        </div>
      </section>

      {/* Scene 05 — Connected Operating System Architecture */}
      <section id="workspace" className="py-16 md:py-20 border-b border-border scroll-mt-14">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
            <div className="lg:col-span-4 lg:sticky lg:top-24 lg:self-start space-y-4">
              <CinematicReveal>
                <p className="text-xs font-mono uppercase tracking-wider text-primary">
                  One workspace, many parts of your life
                </p>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                  Keep your momentum between the things that matter.
                </h2>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Move from today’s priorities to study, career follow-ups, and saved notes without
                  losing context. Press `⌘K` or `Ctrl+K` to jump to any module.
                </p>
                <div className="pt-2">
                  <Button asChild variant="outline" size="sm" className="gap-1.5 text-xs">
                    <Link to="/login">
                      <Sparkles className="w-3.5 h-3.5 text-primary" />
                      <span>Explore Assistant &amp; Smart Capture</span>
                    </Link>
                  </Button>
                </div>
              </CinematicReveal>
            </div>

            <div className="lg:col-span-8">
              <StaggerGrid className="grid grid-cols-1 sm:grid-cols-2 sm:gap-x-10">
                {WORKSPACE_PILLARS.map((pillar, index) => (
                  <StaggerCard key={pillar.title}>
                    <div className="grid grid-cols-[2.25rem_1fr] gap-x-3 border-t border-border py-5 sm:py-6 group">
                      <div className="flex flex-col items-center gap-3">
                        <span className="text-[10px] font-mono text-muted-foreground">0{index + 1}</span>
                        <pillar.icon className="w-4 h-4 text-primary" aria-hidden="true" />
                      </div>
                      <div className="space-y-1.5">
                        <h3 className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors">{pillar.title}</h3>
                        <p className="text-xs text-muted-foreground leading-relaxed">{pillar.desc}</p>
                      </div>
                    </div>
                  </StaggerCard>
                ))}
              </StaggerGrid>
            </div>
          </div>
        </div>
      </section>

      {/* Scene 06 — Privacy & user control */}
      <section id="security" className="py-16 md:py-20 border-b border-border bg-card/25 scroll-mt-14">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-5">
            <CinematicReveal>
              <p className="text-xs font-mono uppercase tracking-wider text-emerald-400">
                Privacy &amp; control
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground mt-1">
                Your work belongs in a space of your own.
              </h2>
              <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
                Keep your plans, applications, notes, and routines together in your workspace. When
                DevOS offers help, you stay in control of what gets added or changed.
              </p>
            </CinematicReveal>

            <CinematicReveal delay={0.1}>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {[
                  { icon: Lock, text: 'Your work, organized in your own account' },
                  { icon: ShieldCheck, text: 'You choose what to keep and what to change' },
                  { icon: CheckCircle2, text: 'Review suggestions before they are saved' },
                  { icon: HeartPulse, text: 'Personal routines are yours to track' },
                ].map((item) => (
                  <div
                    key={item.text}
                    className="flex items-start gap-2.5 p-3 rounded-lg bg-card border border-border"
                  >
                    <item.icon className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                    <span className="text-foreground/90">{item.text}</span>
                  </div>
                ))}
              </div>
            </CinematicReveal>
          </div>

          <div className="lg:col-span-5">
            <CinematicReveal delay={0.12}>
              <div className="rounded-xl border border-border bg-card p-6 sm:p-8">
                <p className="text-[10px] font-mono uppercase tracking-[0.18em] text-muted-foreground">A little more focus, every day</p>
                <div className="mt-8 space-y-5">
                  {[
                    { icon: CalendarCheck, label: 'Plan the day ahead' },
                    { icon: Code2, label: 'Build a steady practice' },
                    { icon: Briefcase, label: 'Move your career forward' },
                  ].map((item, index) => (
                    <div key={item.label} className="flex items-center gap-4">
                      <span className="w-9 h-9 rounded-lg border border-border bg-secondary flex items-center justify-center text-primary">
                        <item.icon className="w-4 h-4" />
                      </span>
                      <span className="text-sm font-medium">{item.label}</span>
                      <span className="ml-auto text-[10px] font-mono text-muted-foreground">0{index + 1}</span>
                    </div>
                  ))}
                </div>
                <div className="mt-8 pt-4 border-t border-border text-xs text-muted-foreground">
                  Your pace. Your priorities.
                </div>
              </div>
            </CinematicReveal>
          </div>
        </div>
      </section>

      {/* Scene 07 — PWA Showcase & Restrained Final CTA */}
      <section id="pwa" className="py-16 md:py-24 scroll-mt-14">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 text-center space-y-6">
          <CinematicReveal>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-card border border-border text-[11px] font-mono text-muted-foreground">
              <Smartphone className="w-3.5 h-3.5 text-primary" />
              <span>DEVOS ON YOUR DEVICES</span>
            </div>
            <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-foreground mt-4">
              Take your workspace with you.
            </h2>
            <p className="text-sm text-muted-foreground max-w-2xl mx-auto mt-3 leading-relaxed">
              Add DevOS to your desktop or phone for quick access. See your connection status and
              get a clear prompt when an update is ready.
            </p>
          </CinematicReveal>

          <CinematicReveal delay={0.08}>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-left max-w-3xl mx-auto pt-2">
              <div className="bg-card border border-border rounded-xl p-4 space-y-1.5">
                <Download className="w-4 h-4 text-primary" />
                <p className="text-xs font-semibold text-foreground">One tap away</p>
                <p className="text-[11px] text-muted-foreground">
                  Launch it from your home screen or app list.
                </p>
              </div>
              <div className="bg-card border border-border rounded-xl p-4 space-y-1.5">
                <WifiOff className="w-4 h-4 text-amber-400" />
                <p className="text-xs font-semibold text-foreground">Know where you stand</p>
                <p className="text-[11px] text-muted-foreground">
                  DevOS shows when you’re online or offline.
                </p>
              </div>
              <div className="bg-card border border-border rounded-xl p-4 space-y-1.5">
                <RefreshCw className="w-4 h-4 text-emerald-400" />
                <p className="text-xs font-semibold text-foreground">Stay up to date</p>
                <p className="text-[11px] text-muted-foreground">
                  You’ll see when a new version is ready.
                </p>
              </div>
            </div>
          </CinematicReveal>

          <CinematicReveal delay={0.14}>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-4">
              <Button asChild size="lg" className="h-10 px-6 text-sm gap-2">
                <Link to="/login">
                  <span>Enter DevOS</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </Button>
              {!isStandalone && (
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  onClick={() => void installOrShowInstructions()}
                  className="h-10 px-6 text-sm gap-2"
                >
                  <Download className="w-4 h-4 text-primary" />
                  <span>{deferredPrompt ? 'Install DevOS' : 'How to install'}</span>
                </Button>
              )}
            </div>
          </CinematicReveal>

          <footer className="pt-10 border-t border-border/70 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-muted-foreground">
            <span className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-md bg-black border border-border overflow-hidden inline-flex items-center justify-center p-0.5">
                <MysticBladeStaticSvg />
              </span>
              <span>DevOS Personal Operating System</span>
            </span>
            <span className="font-mono text-[11px]">Your workspace · Desktop &amp; mobile</span>
          </footer>
        </div>
      </section>
    </div>
  );
}
