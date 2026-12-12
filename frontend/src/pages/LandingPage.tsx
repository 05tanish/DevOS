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
import { SecurityHealthBloomWidget } from '../components/widgets/SecurityHealthBloomWidget';
import { Button } from '../components/ui/button';

const WORKSPACE_PILLARS = [
  {
    icon: CalendarCheck,
    title: 'Priority & Planner',
    desc: 'Sequential goal queue with hour-based timeline estimates, daily time budgets, and three-state task progression.',
  },
  {
    icon: Code2,
    title: 'DSA & GitHub Telemetry',
    desc: 'Spaced-repetition review intervals paired with algorithm concepts, LeetCode/GFG daily deltas, and commit streaks.',
  },
  {
    icon: Briefcase,
    title: 'Job Pipeline & Enquiries',
    desc: 'Full application tracking with per-job private resumes alongside an isolated cold HR email enquiry ledger.',
  },
  {
    icon: FileText,
    title: 'Markdown Notes & Books',
    desc: 'Structured knowledge base with EPUB/PDF/TXT reader progress, AI note summaries, and resource folders.',
  },
  {
    icon: Camera,
    title: 'Smart Capture & Assistant',
    desc: 'Upload or photograph screenshots to extract jobs, tasks, notes, or DSA problems with confirmation-gated AI tools.',
  },
  {
    icon: HeartPulse,
    title: 'DEVOS LIFE Sandbox',
    desc: 'Hydration, nutrition, workouts, and screen habits stored in a dedicated, physically isolated health database.',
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
            <a href="#experience" className="hover:text-foreground transition-colors">Experience</a>
            <a href="#capabilities" className="hover:text-foreground transition-colors">Capabilities</a>
            <a href="#workspace" className="hover:text-foreground transition-colors">Architecture</a>
            <a href="#security" className="hover:text-foreground transition-colors">Security</a>
            <a href="#pwa" className="hover:text-foreground transition-colors">PWA</a>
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
                  One private system for{' '}
                  <span className="font-serif italic font-normal text-primary">
                    engineering craft
                  </span>{' '}
                  and career execution.
                </h1>
              </HeroEntrance>

              <HeroEntrance delay={0.16}>
                <p className="text-sm sm:text-base text-muted-foreground max-w-xl leading-relaxed">
                  DevOS unifies daily time-budgeted planning, spaced-repetition DSA mastery,
                  GitHub commit streaks, job &amp; cold-email pipelines, technical notes, and an
                  isolated wellness log inside one installable PWA — secured by server-side
                  httpOnly authentication.
                </p>
              </HeroEntrance>

              <HeroEntrance delay={0.22}>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Button asChild size="lg" className="h-10 px-5 text-sm gap-2">
                    <Link to="/login">
                      <span>Enter Workspace</span>
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  </Button>
                  <Button asChild variant="outline" size="lg" className="h-10 px-5 text-sm gap-2">
                    <a href="#experience">
                      <span>Explore Product</span>
                      <ArrowDown className="w-4 h-4" />
                    </a>
                  </Button>
                </div>
              </HeroEntrance>

              <HeroEntrance delay={0.28}>
                <div className="grid grid-cols-3 gap-4 pt-4 border-t border-border/70 max-w-lg text-xs">
                  <div>
                    <p className="font-mono font-semibold text-foreground">17+ Modules</p>
                    <p className="text-muted-foreground mt-0.5">Planner to Placement</p>
                  </div>
                  <div>
                    <p className="font-mono font-semibold text-foreground">Isolated Health DB</p>
                    <p className="text-muted-foreground mt-0.5">Strict privacy boundary</p>
                  </div>
                  <div>
                    <p className="font-mono font-semibold text-foreground">PWA Ready</p>
                    <p className="text-muted-foreground mt-0.5">Desktop &amp; Mobile</p>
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
                <span>MYSTIC HOODED BLADE · INTERACTIVE 3D RELIEF</span>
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
                Scene 03 · Product Interface
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                Inspect every core DevOS surface before signing in.
              </h2>
              <p className="text-sm text-muted-foreground">
                Built around high-density flat surfaces, zero visual clutter, and keyboard-first
                workflows. Switch modules below to preview real implemented structures.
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
                  Scene 04 · Interactive Widgets
                </p>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                  Tactile widgets wired to real workflows.
                </h2>
                <p className="text-sm text-muted-foreground">
                  Try the interactive rings, focus timer, and pipeline funnel below. Inside your
                  authenticated Dashboard, these bind directly to live workspace state.
                </p>
              </div>
              <span className="text-[11px] font-mono text-muted-foreground border border-border rounded-md px-2.5 py-1 bg-card self-start md:self-auto">
                Click stages &amp; controls to test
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
                  Scene 05 · Coherent System
                </p>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                  Every domain connected, nothing duplicated.
                </h2>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Instead of fragmenting tasks across Trello, Notion, spreadsheets, and reminders,
                  DevOS links priorities, daily study, career outreach, and AI capture through one
                  command palette (`⌘K`).
                </p>
                <div className="pt-2">
                  <Button asChild variant="outline" size="sm" className="gap-1.5 text-xs">
                    <Link to="/login">
                      <Sparkles className="w-3.5 h-3.5 text-primary" />
                      <span>Try Assistant &amp; Smart Capture inside DevOS</span>
                    </Link>
                  </Button>
                </div>
              </CinematicReveal>
            </div>

            <div className="lg:col-span-8">
              <StaggerGrid className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {WORKSPACE_PILLARS.map((pillar) => (
                  <StaggerCard key={pillar.title}>
                    <div className="bg-card border border-border rounded-xl p-5 h-full space-y-2.5 hover:border-muted-foreground/40 transition-colors">
                      <div className="w-9 h-9 rounded-lg bg-secondary border border-border flex items-center justify-center text-primary">
                        <pillar.icon className="w-4 h-4" />
                      </div>
                      <h3 className="text-sm font-semibold text-foreground">{pillar.title}</h3>
                      <p className="text-xs text-muted-foreground leading-relaxed">{pillar.desc}</p>
                    </div>
                  </StaggerCard>
                ))}
              </StaggerGrid>
            </div>
          </div>
        </div>
      </section>

      {/* Scene 06 — Honest Security & System Philosophy */}
      <section id="security" className="py-16 md:py-20 border-b border-border bg-card/25 scroll-mt-14">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-5">
            <CinematicReveal>
              <p className="text-xs font-mono uppercase tracking-wider text-emerald-400">
                Scene 06 · Security by Design
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground mt-1">
                Built like private infrastructure, not an ad-hoc tracker.
              </h2>
              <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
                Every workflow in DevOS enforces tenant scoping on the backend: server-set
                httpOnly auth cookies, strict origin CSRF protection, Zod input validation,
                magic-byte file scanning for private resumes &amp; captures, scheduled retention
                cleanup, and an isolated health database that refuses main-DB fallback.
              </p>
            </CinematicReveal>

            <CinematicReveal delay={0.1}>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {[
                  { icon: Lock, text: 'No JWT tokens stored in browser localStorage' },
                  { icon: ShieldCheck, text: 'Confirmation gates on destructive AI tool actions' },
                  { icon: CheckCircle2, text: 'Automated 1-week task & 3-month expired job purge' },
                  { icon: RefreshCw, text: 'Audit logs with strict ADMIN role enforcement' },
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
              <SecurityHealthBloomWidget />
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
              <span>INSTALLABLE STANDALONE PWA</span>
            </div>
            <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-foreground mt-4">
              Run DevOS as an installed desktop &amp; mobile app.
            </h2>
            <p className="text-sm text-muted-foreground max-w-2xl mx-auto mt-3 leading-relaxed">
              Versioned static shell caching, controlled Service Worker update banners, offline
              recovery fallback, and safe-area-aware mobile navigation — while never caching private
              API payloads in the browser cache.
            </p>
          </CinematicReveal>

          <CinematicReveal delay={0.08}>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-left max-w-3xl mx-auto pt-2">
              <div className="bg-card border border-border rounded-xl p-4 space-y-1.5">
                <Download className="w-4 h-4 text-primary" />
                <p className="text-xs font-semibold text-foreground">Standalone Mode</p>
                <p className="text-[11px] text-muted-foreground">
                  Launches without browser chrome with 5 quick app shortcuts.
                </p>
              </div>
              <div className="bg-card border border-border rounded-xl p-4 space-y-1.5">
                <WifiOff className="w-4 h-4 text-amber-400" />
                <p className="text-xs font-semibold text-foreground">Honest Offline Handling</p>
                <p className="text-[11px] text-muted-foreground">
                  Explicit offline shell &amp; DEVOS LIFE queued mutation sync.
                </p>
              </div>
              <div className="bg-card border border-border rounded-xl p-4 space-y-1.5">
                <RefreshCw className="w-4 h-4 text-emerald-400" />
                <p className="text-xs font-semibold text-foreground">Controlled Updates</p>
                <p className="text-[11px] text-muted-foreground">
                  Prompted update banner avoids interrupting unsaved notes or forms.
                </p>
              </div>
            </div>
          </CinematicReveal>

          <CinematicReveal delay={0.14}>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-4">
              <Button asChild size="lg" className="h-10 px-6 text-sm gap-2">
                <Link to="/login">
                  <span>Open DevOS</span>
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
                  <span>{deferredPrompt ? 'Install App Now' : 'Install Instructions'}</span>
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
            <span className="font-mono text-[11px]">Private Workspace · Three.js + React + PWA</span>
          </footer>
        </div>
      </section>
    </div>
  );
}
