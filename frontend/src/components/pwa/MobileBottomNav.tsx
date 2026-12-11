import { useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  BookMarked,
  Briefcase,
  CalendarCheck,
  Camera,
  ChevronRight,
  Code2,
  Compass,
  Download,
  FileText,
  FolderKanban,
  GraduationCap,
  HeartPulse,
  History,
  Home,
  Library,
  Lightbulb,
  ListOrdered,
  LogOut,
  Mail,
  Plus,
  ScrollText,
  Search,
  Settings,
  Sparkles,
  Trophy,
  UserPlus,
  X,
} from 'lucide-react';
import { Github } from '../ui/BrandIcons';
import { cn } from '../../lib/utils';
import { usePwaStore } from '../../stores/pwaStore';
import { useAuthStore } from '../../stores/authStore';
import { installOrShowInstructions } from '../../lib/pwa';
import { navigateWithTransition } from '../../lib/viewTransition';
import { api } from '../../lib/api';
import { toast } from 'sonner';

type RealmId = 'ALL' | 'CORE' | 'ENGINEERING' | 'CAREER' | 'KNOWLEDGE' | 'LIFE_SYSTEM';

interface SpatialModuleItem {
  label: string;
  desc: string;
  path: string;
  Icon: React.ElementType;
  realm: Exclude<RealmId, 'ALL'>;
  adminOnly?: boolean;
  tone?: 'emerald' | 'amber' | 'sky' | 'default';
}

const REALMS: { id: RealmId; label: string }[] = [
  { id: 'ALL', label: 'All Spaces' },
  { id: 'CORE', label: 'Core' },
  { id: 'ENGINEERING', label: 'Engineering' },
  { id: 'CAREER', label: 'Career' },
  { id: 'KNOWLEDGE', label: 'Knowledge' },
  { id: 'LIFE_SYSTEM', label: 'Life & System' },
];

const SPATIAL_MODULES: SpatialModuleItem[] = [
  // Core
  { label: 'Home Canvas', desc: 'Living focus, timeline & pulse', path: '/', Icon: Home, realm: 'CORE' },
  { label: 'Daily Planner', desc: 'Time-aligned tasks & schedule', path: '/planner', Icon: CalendarCheck, realm: 'CORE' },
  { label: 'Priorities', desc: 'Focus pillars & hour budgets', path: '/priority', Icon: ListOrdered, realm: 'CORE' },
  { label: 'Memory Captures', desc: 'Camera & OCR intake archive', path: '/captures', Icon: History, realm: 'CORE' },

  // Engineering
  { label: 'DSA Tracker', desc: 'Solved problems & spaced revisions', path: '/dsa', Icon: Code2, realm: 'ENGINEERING', tone: 'sky' },
  { label: 'DSA Concepts', desc: 'Algorithmic patterns & code', path: '/dsa-concepts', Icon: Lightbulb, realm: 'ENGINEERING', tone: 'sky' },
  { label: 'Projects', desc: 'Milestones, features & READMEs', path: '/projects', Icon: FolderKanban, realm: 'ENGINEERING' },
  { label: 'GitHub Pulse', desc: 'Commit streak & repo activity', path: '/github', Icon: Github, realm: 'ENGINEERING' },
  { label: 'Hackathons', desc: 'Upcoming events & submissions', path: '/hackathons', Icon: Trophy, realm: 'ENGINEERING' },

  // Career
  { label: 'Job Pipeline', desc: 'Applications, stages & resumes', path: '/jobs', Icon: Briefcase, realm: 'CAREER', tone: 'amber' },
  { label: 'Email Enquiries', desc: 'Cold outreach, replies & follow-ups', path: '/email-enquiries', Icon: Mail, realm: 'CAREER', tone: 'amber' },
  { label: 'Campus Drives', desc: 'College placement rounds', path: '/college-placement', Icon: GraduationCap, realm: 'CAREER' },
  { label: 'Contacts', desc: 'Recruiters, referrals & mentors', path: '/contacts', Icon: UserPlus, realm: 'CAREER' },

  // Knowledge
  { label: 'Notes Vault', desc: 'Markdown notes & tag search', path: '/notes', Icon: FileText, realm: 'KNOWLEDGE' },
  { label: 'Book Reader', desc: 'EPUB, PDF & reading progress', path: '/books', Icon: Library, realm: 'KNOWLEDGE' },
  { label: 'Resources', desc: 'Curated links & study guides', path: '/resources', Icon: BookMarked, realm: 'KNOWLEDGE' },

  // Life & System
  { label: 'DevOS Life', desc: 'Nutrition, hydration, movement & balance', path: '/life', Icon: HeartPulse, realm: 'LIFE_SYSTEM', tone: 'emerald' },
  { label: 'System Settings', desc: 'Profile, PWA, push & security', path: '/settings', Icon: Settings, realm: 'LIFE_SYSTEM' },
  { label: 'Audit Logs', desc: 'Security & API event stream', path: '/logs', Icon: ScrollText, realm: 'LIFE_SYSTEM', adminOnly: true },
];

const REALM_TITLES: Record<Exclude<RealmId, 'ALL'>, string> = {
  CORE: 'Core Execution',
  ENGINEERING: 'Engineering & Practice',
  CAREER: 'Career & Outreach',
  KNOWLEDGE: 'Knowledge Sanctuary',
  LIFE_SYSTEM: 'Personal Life & System',
};

export function MobileBottomNav() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { user, logout } = useAuthStore();
  const {
    mobileNavOpen,
    setMobileNavOpen,
    openCaptureModal,
    openAssistant,
    isStandalone,
  } = usePwaStore();

  const [query, setQuery] = useState('');
  const [activeRealm, setActiveRealm] = useState<RealmId>('ALL');
  const drawerRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = drawerRef.current;
    if (!dialog) return;

    if (mobileNavOpen && !dialog.open) {
      dialog.showModal();
    } else if (!mobileNavOpen && dialog.open) {
      dialog.close();
    }
  }, [mobileNavOpen]);

  const closeSpatialNav = () => {
    setQuery('');
    setMobileNavOpen(false);
  };

  const groupedModules = useMemo(() => {
    const q = query.trim().toLowerCase();
    const visible = SPATIAL_MODULES.filter((item) => {
      if (item.adminOnly && user?.role !== 'ADMIN') return false;
      if (!q && activeRealm !== 'ALL' && item.realm !== activeRealm) return false;
      if (!q) return true;
      return (
        item.label.toLowerCase().includes(q) ||
        item.desc.toLowerCase().includes(q) ||
        REALM_TITLES[item.realm].toLowerCase().includes(q)
      );
    });

    const realmsOrder: Exclude<RealmId, 'ALL'>[] = [
      'CORE',
      'ENGINEERING',
      'CAREER',
      'KNOWLEDGE',
      'LIFE_SYSTEM',
    ];

    return realmsOrder
      .map((realm) => ({
        realm,
        title: REALM_TITLES[realm],
        items: visible.filter((item) => item.realm === realm),
      }))
      .filter((group) => group.items.length > 0);
  }, [query, activeRealm, user?.role]);

  const handleQuickAction = (fn: () => void) => {
    closeSpatialNav();
    fn();
  };

  const handleNavigateModule = (path: string) => {
    closeSpatialNav();
    navigateWithTransition(navigate, path);
  };

  const handleLogout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // ignore logout error
    }
    closeSpatialNav();
    logout();
    navigate('/login');
    toast.success('Signed out');
  };

  return (
    <>
      {/* Spatial Primary OS Dock */}
      <nav
        aria-label="Primary mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#0e0f11]/95 backdrop-blur-xl border-t border-white/[0.08] pb-[max(0.35rem,env(safe-area-inset-bottom,0px))]"
      >
        <div className="grid grid-cols-5 items-center h-[62px] px-1.5">
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              cn(
                'min-h-[48px] flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl text-[10px] font-medium transition-colors',
                isActive ? 'text-[#E4A84B]' : 'text-[#8C8A84] hover:text-[#F3F1EC]'
              )
            }
          >
            <Home className="w-[18px] h-[18px]" aria-hidden="true" />
            <span>Home</span>
          </NavLink>

          <NavLink
            to="/planner"
            className={({ isActive }) =>
              cn(
                'min-h-[48px] flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl text-[10px] font-medium transition-colors',
                isActive ? 'text-[#E4A84B]' : 'text-[#8C8A84] hover:text-[#F3F1EC]'
              )
            }
          >
            <CalendarCheck className="w-[18px] h-[18px]" aria-hidden="true" />
            <span>Timeline</span>
          </NavLink>

          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={openCaptureModal}
              aria-label="Open Smart Capture"
              className="w-12 h-12 -mt-3 rounded-full mobile-fab-glow text-[#E4A84B] flex items-center justify-center active:scale-95 transition-transform"
            >
              <Camera className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            aria-expanded={mobileNavOpen}
            aria-controls="mobile-nav-drawer"
            className={cn(
              'min-h-[48px] flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl text-[10px] font-medium transition-colors',
              mobileNavOpen ? 'text-[#E4A84B]' : 'text-[#8C8A84] hover:text-[#F3F1EC]'
            )}
          >
            <Compass className="w-[18px] h-[18px]" aria-hidden="true" />
            <span>Spaces</span>
          </button>

          <button
            type="button"
            onClick={openAssistant}
            className="min-h-[48px] flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl text-[10px] font-medium text-[#8C8A84] hover:text-[#E4A84B] transition-colors"
          >
            <Sparkles className="w-[18px] h-[18px]" aria-hidden="true" />
            <span>AI</span>
          </button>
        </div>
      </nav>

      {/* Layered Spatial OS Navigator */}
      <dialog
        id="mobile-nav-drawer"
        ref={drawerRef}
        aria-labelledby="mobile-drawer-title"
        onClose={() => {
          setQuery('');
          setMobileNavOpen(false);
        }}
        onPointerUp={(e) => {
          const dialog = drawerRef.current;
          if (!dialog) return;
          const r = dialog.getBoundingClientRect();
          if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) {
            closeSpatialNav();
          }
        }}
        className="md:hidden m-0 mt-auto mx-auto w-full max-w-lg h-[90svh] max-h-[90svh] rounded-t-[26px] border-t border-white/[0.12] bg-[#111215] p-0 text-[#F3F1EC] shadow-2xl backdrop:bg-black/75"
      >
        <div className="flex flex-col h-full">
          {/* Header + Command Search */}
          <div className="px-4 pt-3.5 pb-3 border-b border-white/[0.08] space-y-3 shrink-0">
            <div className="w-10 h-1 rounded-full bg-white/[0.14] mx-auto" aria-hidden="true" />
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#E4A84B]">
                  Spatial Navigation
                </p>
                <h1 id="mobile-drawer-title" className="text-lg font-semibold text-[#F3F1EC] leading-tight">
                  DevOS Spaces
                </h1>
              </div>
              <button
                type="button"
                autoFocus
                onClick={closeSpatialNav}
                aria-label="Close spaces menu"
                className="w-11 h-11 rounded-full bg-[#191a1f] border border-white/[0.09] text-[#C7C4BC] flex items-center justify-center shrink-0 active:scale-95 transition-transform"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-[#6D6C68] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Jump to module, tool, or setting..."
                aria-label="Search DevOS spaces"
                className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-[#18191e] border border-white/[0.09] text-base text-[#F3F1EC] placeholder:text-[#6D6C68]"
              />
            </div>

            {!query.trim() && (
              <div
                role="tablist"
                aria-label="OS Realms"
                className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5"
              >
                {REALMS.map((realm) => {
                  const selected = activeRealm === realm.id;
                  return (
                    <button
                      key={realm.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setActiveRealm(realm.id)}
                      className={cn(
                        'min-h-[34px] px-3 rounded-full border text-xs font-medium whitespace-nowrap transition-colors shrink-0',
                        selected
                          ? 'bg-[#E4A84B]/15 text-[#E4A84B] border-[#E4A84B]/35'
                          : 'bg-[#17181c] border-white/[0.07] text-[#9B9993]'
                      )}
                    >
                      {realm.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Scrollable Quick Bar + Layered Spatial Lists */}
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
            {!query.trim() && (
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => handleQuickAction(() => navigate('/planner?action=new'))}
                  className="min-h-[46px] px-3 rounded-xl bg-[#E4A84B]/14 border border-[#E4A84B]/30 flex items-center justify-center gap-1.5 text-xs font-semibold text-[#E4A84B] active:scale-[0.98] transition-transform"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Task</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickAction(openCaptureModal)}
                  className="min-h-[46px] px-3 rounded-xl bg-[#18191e] border border-white/[0.08] flex items-center justify-center gap-1.5 text-xs font-medium text-[#F3F1EC] active:scale-[0.98] transition-transform"
                >
                  <Camera className="w-3.5 h-3.5 text-[#E4A84B]" aria-hidden="true" />
                  <span>Capture</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickAction(openAssistant)}
                  className="min-h-[46px] px-3 rounded-xl bg-[#18191e] border border-white/[0.08] flex items-center justify-center gap-1.5 text-xs font-medium text-[#F3F1EC] active:scale-[0.98] transition-transform"
                >
                  <Sparkles className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  <span>Ask AI</span>
                </button>
              </div>
            )}

            {groupedModules.length === 0 ? (
              <div className="py-12 text-center text-xs text-[#8C8A84]">
                No space matches "{query}".
              </div>
            ) : (
              groupedModules.map((group) => (
                <section key={group.realm} className="space-y-2">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8C8A84] px-1">
                    {group.title}
                  </p>
                  <div className="rounded-2xl bg-[#151619] border border-white/[0.075] overflow-hidden os-hairline-list">
                    {group.items.map(({ label, desc, path, Icon, tone }) => {
                      const isActive = path === '/' ? pathname === '/' : pathname.startsWith(path);
                      const iconColor =
                        tone === 'emerald'
                          ? 'text-emerald-300'
                          : tone === 'sky'
                          ? 'text-sky-300'
                          : tone === 'amber'
                          ? 'text-[#E4A84B]'
                          : 'text-[#C7C4BC]';

                      return (
                        <button
                          key={path}
                          type="button"
                          onClick={() => handleNavigateModule(path)}
                          className={cn(
                            'w-full min-h-[56px] px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition-colors active:bg-white/[0.04]',
                            isActive && 'bg-[#E4A84B]/[0.07]'
                          )}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className={cn(
                                'w-9 h-9 rounded-xl border flex items-center justify-center shrink-0',
                                isActive
                                  ? 'bg-[#E4A84B]/15 border-[#E4A84B]/35'
                                  : 'bg-[#1b1d22] border-white/[0.07]'
                              )}
                            >
                              <Icon className={cn('w-4 h-4', isActive ? 'text-[#E4A84B]' : iconColor)} aria-hidden="true" />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className={cn('text-sm font-medium truncate', isActive ? 'text-[#F3F1EC]' : 'text-[#E5E2DC]')}>
                                  {label}
                                </span>
                                {isActive && (
                                  <span className="w-1.5 h-1.5 rounded-full bg-[#E4A84B] shrink-0" aria-hidden="true" />
                                )}
                              </div>
                              <p className="text-[11px] text-[#8C8A84] truncate">{desc}</p>
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-[#6D6C68] shrink-0" aria-hidden="true" />
                        </button>
                      );
                    })}
                  </div>
                </section>
              ))
            )}
          </div>

          {/* Safe-Area Footer */}
          <div className="border-t border-white/[0.08] px-4 py-3 flex items-center gap-2 pb-[calc(0.85rem+env(safe-area-inset-bottom,0px))] shrink-0">
            {!isStandalone && (
              <button
                type="button"
                onClick={() => handleQuickAction(() => void installOrShowInstructions())}
                className="flex-1 min-h-[44px] px-3 rounded-xl bg-[#E4A84B]/14 text-[#E4A84B] border border-[#E4A84B]/30 text-xs font-semibold flex items-center justify-center gap-2 active:scale-[0.98] transition-transform"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>Install PWA</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className={cn(
                'min-h-[44px] px-4 rounded-xl bg-[#18191e] border border-white/[0.08] text-[#C7C4BC] hover:text-rose-300 text-xs font-medium flex items-center justify-center gap-2 active:scale-[0.98] transition-transform',
                isStandalone ? 'w-full' : ''
              )}
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
