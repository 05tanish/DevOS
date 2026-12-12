import { useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  CalendarCheck,
  Camera,
  Sparkles,
  Menu,
  X,
  Code2,
  Lightbulb,
  FileText,
  BookMarked,
  Briefcase,
  Mail,
  GraduationCap,
  UserPlus,
  Library,
  FolderKanban,
  Trophy,
  ListOrdered,
  ScrollText,
  Settings,
  Download,
  LogOut,
  History,
  Plus,
  Search,
  ChevronRight,
  HeartPulse,
} from 'lucide-react';
import { Github } from '../ui/BrandIcons';
import { cn } from '../../lib/utils';
import { usePwaStore } from '../../stores/pwaStore';
import { useAuthStore } from '../../stores/authStore';
import { installOrShowInstructions } from '../../lib/pwa';
import { api } from '../../lib/api';
import { toast } from 'sonner';

interface WorkspaceRouteItem {
  label: string;
  desc: string;
  path: string;
  Icon: React.ElementType;
  adminOnly?: boolean;
}

interface WorkspaceSection {
  title: string;
  items: WorkspaceRouteItem[];
}

const WORKSPACE_SECTIONS: WorkspaceSection[] = [
  {
    title: 'Daily Execution',
    items: [
      { label: 'Dashboard', desc: 'Insights & daily overview', path: '/', Icon: LayoutDashboard },
      { label: 'Planner', desc: 'Tasks, deadlines & status', path: '/planner', Icon: CalendarCheck },
      { label: 'Priorities', desc: 'Focus goals & allocations', path: '/priority', Icon: ListOrdered },
      { label: 'Captures', desc: 'Camera & OCR archive', path: '/captures', Icon: History },
    ],
  },
  {
    title: 'Career & DSA Prep',
    items: [
      { label: 'DSA Tracker', desc: 'Problems & spaced revisions', path: '/dsa', Icon: Code2 },
      { label: 'DSA Concepts', desc: 'Patterns & templates', path: '/dsa-concepts', Icon: Lightbulb },
      { label: 'Job Tracker', desc: 'Applications & stages', path: '/jobs', Icon: Briefcase },
      { label: 'Email Enquiries', desc: 'Cold outreach, replies & follow-ups', path: '/email-enquiries', Icon: Mail },
      { label: 'Placement', desc: 'Campus drive rounds', path: '/college-placement', Icon: GraduationCap },
      { label: 'Contacts', desc: 'Referrals & recruiters', path: '/contacts', Icon: UserPlus },
    ],
  },
  {
    title: 'Knowledge & Projects',
    items: [
      { label: 'Projects', desc: 'Milestones & architecture', path: '/projects', Icon: FolderKanban },
      { label: 'Notes', desc: 'Markdown docs & tags', path: '/notes', Icon: FileText },
      { label: 'Resources', desc: 'Bookmarks & guides', path: '/resources', Icon: BookMarked },
      { label: 'Books', desc: 'Reading log & highlights', path: '/books', Icon: Library },
      { label: 'GitHub', desc: 'Commits & coding streak', path: '/github', Icon: Github },
      { label: 'Hackathons', desc: 'Events & submissions', path: '/hackathons', Icon: Trophy },
    ],
  },
  {
    title: 'Personal Wellbeing',
    items: [
      { label: 'DEVOS LIFE', desc: 'Nutrition, water, steps & screen time', path: '/life', Icon: HeartPulse },
    ],
  },
  {
    title: 'System & Account',
    items: [
      { label: 'Settings', desc: 'Profile, push & security', path: '/settings', Icon: Settings },
      { label: 'Audit Logs', desc: 'Admin system activity', path: '/logs', Icon: ScrollText, adminOnly: true },
    ],
  },
];

export function MobileBottomNav() {
  const navigate = useNavigate();
  const { user, logout } = useAuthStore();
  const {
    mobileNavOpen,
    setMobileNavOpen,
    openCaptureModal,
    openAssistant,
    isStandalone,
  } = usePwaStore();

  const [query, setQuery] = useState('');
  const drawerRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = drawerRef.current;
    if (!dialog) return;

    if (mobileNavOpen && !dialog.open) {
      setQuery('');
      dialog.showModal();
    } else if (!mobileNavOpen && dialog.open) {
      dialog.close();
    }
  }, [mobileNavOpen]);

  const filteredSections = useMemo(() => {
    const q = query.trim().toLowerCase();
    return WORKSPACE_SECTIONS.map((section) => ({
      ...section,
      items: section.items.filter((item) => {
        if (item.adminOnly && user?.role !== 'ADMIN') return false;
        if (!q) return true;
        return item.label.toLowerCase().includes(q) || item.desc.toLowerCase().includes(q);
      }),
    })).filter((s) => s.items.length > 0);
  }, [query, user?.role]);

  const handleQuickAction = (fn: () => void) => {
    setMobileNavOpen(false);
    fn();
  };

  const handleLogout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // ignore logout error
    }
    setMobileNavOpen(false);
    logout();
    navigate('/login');
    toast.success('Logged out successfully');
  };

  return (
    <>
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#0d0d0c]/95 backdrop-blur-xl border-t border-white/[0.08] pb-[max(0.35rem,env(safe-area-inset-bottom))]"
      >
        <div className="grid grid-cols-5 items-center h-16 px-1">
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              cn(
                'min-h-[48px] flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl text-[11px] font-medium transition-colors',
                isActive ? 'text-[#F5F3EE]' : 'text-stone-500 hover:text-stone-300'
              )
            }
          >
            <LayoutDashboard className="w-[18px] h-[18px]" />
            <span>Home</span>
          </NavLink>

          <button
            type="button"
            onClick={openCaptureModal}
            aria-label="Open Smart Camera Capture"
            className="min-h-[48px] flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl text-[11px] font-medium text-stone-500 hover:text-stone-300 transition-colors"
          >
            <Camera className="w-[18px] h-[18px]" />
            <span>Capture</span>
          </button>

          <NavLink
            to="/planner"
            className={({ isActive }) =>
              cn(
                'min-h-[48px] flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl text-[11px] font-medium transition-colors',
                isActive ? 'text-[#F5F3EE]' : 'text-stone-500 hover:text-stone-300'
              )
            }
          >
            <CalendarCheck className="w-[18px] h-[18px]" />
            <span>Tasks</span>
          </NavLink>

          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            aria-expanded={mobileNavOpen}
            aria-controls="mobile-nav-drawer"
            className="min-h-[48px] flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl text-[11px] font-medium text-stone-500 hover:text-stone-300 transition-colors"
          >
            <Menu className="w-[18px] h-[18px]" />
            <span>Workspace</span>
          </button>

          <button
            type="button"
            onClick={openAssistant}
            className="min-h-[48px] flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl text-[11px] font-medium text-stone-500 hover:text-[#E5A23C] transition-colors"
          >
            <Sparkles className="w-[18px] h-[18px]" />
            <span>Assistant</span>
          </button>
        </div>
      </nav>

      {/* Redesigned One-Handed Mobile Workspace Hub */}
      <dialog
        id="mobile-nav-drawer"
        ref={drawerRef}
        aria-labelledby="mobile-drawer-title"
        onClose={() => setMobileNavOpen(false)}
        onPointerUp={(e) => {
          const dialog = drawerRef.current;
          if (!dialog) return;
          const r = dialog.getBoundingClientRect();
          if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) {
            setMobileNavOpen(false);
          }
        }}
        className="md:hidden m-0 mt-auto mx-auto w-full max-w-lg h-[90svh] max-h-[90svh] rounded-t-[26px] border-t border-white/[0.12] bg-[#121211] p-0 text-[#F5F3EE] shadow-2xl backdrop:bg-black/75"
      >
        <div className="flex flex-col h-full">
          {/* Sticky Header + Search */}
          <div className="px-4 pt-4 pb-3 border-b border-white/[0.08] space-y-3 shrink-0">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-black border border-white/15 flex items-center justify-center shrink-0 overflow-hidden">
                  <img src="/logo.png" alt="DevOS" className="w-full h-full object-contain" />
                </div>
                <div className="min-w-0">
                  <h1 id="mobile-drawer-title" className="text-base font-semibold text-[#F5F3EE] leading-tight">
                    Workspace
                  </h1>
                  <p className="text-[11px] text-stone-400 truncate">
                    All DevOS modules & quick actions
                  </p>
                </div>
              </div>
              <button
                type="button"
                autoFocus
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close workspace menu"
                className="w-11 h-11 rounded-full bg-white/[0.06] border border-white/[0.1] text-stone-300 flex items-center justify-center shrink-0 active:scale-95 transition-transform"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-stone-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search tools, DSA, jobs, notes..."
                aria-label="Search workspace modules"
                className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-white/[0.05] border border-white/[0.1] text-base text-[#F5F3EE] placeholder:text-stone-500 focus:outline-none focus:border-amber-400/50"
              />
            </div>
          </div>

          {/* Scrollable Quick Actions + Grouped Navigation */}
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
            {!query.trim() && (
              <div className="space-y-2">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-400 px-1">
                  Quick Actions
                </p>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => handleQuickAction(() => navigate('/planner?action=new'))}
                    className="min-h-[56px] p-2.5 rounded-2xl bg-amber-500/15 border border-amber-400/30 flex flex-col items-center justify-center gap-1 text-[#E5A23C] active:scale-95 transition-transform"
                  >
                    <Plus className="w-4 h-4" />
                    <span className="text-[11px] font-semibold">New Task</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickAction(openCaptureModal)}
                    className="min-h-[56px] p-2.5 rounded-2xl bg-white/[0.05] border border-white/[0.09] flex flex-col items-center justify-center gap-1 text-[#F5F3EE] active:scale-95 transition-transform"
                  >
                    <Camera className="w-4 h-4 text-amber-300" />
                    <span className="text-[11px] font-medium">Smart Scan</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickAction(openAssistant)}
                    className="min-h-[56px] p-2.5 rounded-2xl bg-white/[0.05] border border-white/[0.09] flex flex-col items-center justify-center gap-1 text-[#F5F3EE] active:scale-95 transition-transform"
                  >
                    <Sparkles className="w-4 h-4 text-emerald-400" />
                    <span className="text-[11px] font-medium">Ask AI</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => handleQuickAction(() => navigate('/life'))}
                  className="w-full min-h-[54px] px-3.5 py-2.5 rounded-2xl bg-gradient-to-r from-emerald-500/15 to-amber-500/10 border border-emerald-400/30 flex items-center justify-between gap-3 text-left active:scale-[0.98] transition-transform"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/35 flex items-center justify-center shrink-0">
                      <HeartPulse className="w-4 h-4 text-emerald-300" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#F5F3EE]">DEVOS LIFE (Vital)</p>
                      <p className="text-[10px] text-stone-400 truncate">Private nutrition, water, workouts &amp; screen time</p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-emerald-300 shrink-0" />
                </button>
              </div>
            )}

            {filteredSections.length === 0 ? (
              <div className="py-10 text-center text-xs text-stone-400">
                No workspace section matches "{query}".
              </div>
            ) : (
              filteredSections.map((section) => (
                <div key={section.title} className="space-y-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-400 px-1">
                    {section.title}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {section.items.map(({ label, desc, path, Icon }) => (
                      <NavLink
                        key={path}
                        to={path}
                        end={path === '/'}
                        onClick={() => setMobileNavOpen(false)}
                        className={({ isActive }) =>
                          cn(
                            'min-h-[60px] p-3 rounded-2xl border flex items-center gap-2.5 transition-all active:scale-[0.98]',
                            isActive
                              ? 'bg-amber-500/15 border-amber-400/35 text-[#F5F3EE]'
                              : 'bg-white/[0.035] border-white/[0.075] text-stone-300 hover:bg-white/[0.06]'
                          )
                        }
                      >
                        <div className="w-8 h-8 rounded-xl bg-white/[0.06] border border-white/[0.08] flex items-center justify-center shrink-0">
                          <Icon className="w-4 h-4 text-[#E5A23C]" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <p className="text-xs font-semibold truncate">{label}</p>
                            <ChevronRight className="w-3 h-3 text-stone-500 shrink-0" />
                          </div>
                          <p className="text-[10px] text-stone-400 truncate mt-0.5">{desc}</p>
                        </div>
                      </NavLink>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Sticky Footer */}
          <div className="border-t border-white/[0.08] px-4 py-3 flex items-center gap-2 pb-[calc(0.85rem+env(safe-area-inset-bottom))] shrink-0">
            {!isStandalone && (
              <button
                type="button"
                onClick={() => handleQuickAction(() => void installOrShowInstructions())}
                className="flex-1 min-h-[44px] px-3 rounded-xl bg-amber-500/15 text-[#E5A23C] border border-amber-400/30 text-xs font-semibold flex items-center justify-center gap-2 active:scale-[0.98] transition-transform"
              >
                <Download className="w-4 h-4" />
                <span>Install App</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className={cn(
                'min-h-[44px] px-4 rounded-xl bg-white/[0.05] border border-white/[0.08] text-stone-300 hover:text-rose-300 text-xs font-medium flex items-center justify-center gap-2 active:scale-[0.98] transition-transform',
                isStandalone ? 'w-full' : ''
              )}
            >
              <LogOut className="w-4 h-4" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
