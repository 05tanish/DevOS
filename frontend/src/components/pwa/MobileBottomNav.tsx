import { useEffect, useRef } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, CalendarCheck, Camera, Sparkles, Menu, X,
  Code2, Lightbulb, FileText, BookMarked, Briefcase, GraduationCap,
  UserPlus, Library, FolderKanban, Trophy, ListOrdered, ScrollText,
  Settings, Download, LogOut, History
} from 'lucide-react';
import { Github } from '../ui/BrandIcons';
import { cn } from '../../lib/utils';
import { usePwaStore } from '../../stores/pwaStore';
import { installOrShowInstructions } from '../../lib/pwa';
import { useAuthStore } from '../../stores/authStore';
import { api } from '../../lib/api';
import { toast } from 'sonner';

const ALL_MOBILE_ROUTES = [
  { label: 'Dashboard', path: '/', Icon: LayoutDashboard },
  { label: 'Priority', path: '/priority', Icon: ListOrdered },
  { label: 'Planner', path: '/planner', Icon: CalendarCheck },
  { label: 'DSA Tracker', path: '/dsa', Icon: Code2 },
  { label: 'DSA Concepts', path: '/dsa-concepts', Icon: Lightbulb },
  { label: 'Notes', path: '/notes', Icon: FileText },
  { label: 'Resources', path: '/resources', Icon: BookMarked },
  { label: 'Job Tracker', path: '/jobs', Icon: Briefcase },
  { label: 'College Placement', path: '/college-placement', Icon: GraduationCap },
  { label: 'Contacts', path: '/contacts', Icon: UserPlus },
  { label: 'Books', path: '/books', Icon: Library },
  { label: 'GitHub', path: '/github', Icon: Github },
  { label: 'Projects', path: '/projects', Icon: FolderKanban },
  { label: 'Hackathons', path: '/hackathons', Icon: Trophy },
  { label: 'Capture History', path: '/captures', Icon: History },
  { label: 'Logs', path: '/logs', Icon: ScrollText, adminOnly: true },
  { label: 'Settings', path: '/settings', Icon: Settings },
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

      {/* Accessible Mobile Navigation Drawer */}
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
        className="m-0 ml-auto h-[100dvh] max-h-none w-[min(20rem,85dvw)] max-w-none border-l border-border bg-card p-0 text-foreground backdrop:bg-black/70"
      >
        <div className="flex flex-col h-full">
          <div className="flex items-center justify-between px-4 h-14 border-b border-border shrink-0 pt-[env(safe-area-inset-top)]">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-md bg-primary flex items-center justify-center">
                <span className="text-primary-foreground font-bold text-sm">D</span>
              </div>
              <div>
                <h1 id="mobile-drawer-title" className="text-sm font-bold text-foreground">
                  DevOS Workspace
                </h1>
                <p className="text-[10px] text-muted-foreground truncate max-w-[160px]">
                  {user?.profile?.name || user?.email}
                </p>
              </div>
            </div>
            <button
              type="button"
              autoFocus
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close navigation menu"
              className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-1">
            {ALL_MOBILE_ROUTES.map(({ label, path, Icon, adminOnly }) => {
              if (adminOnly && user?.role !== 'ADMIN') return null;
              return (
                <NavLink
                  key={path}
                  to={path}
                  end={path === '/'}
                  onClick={() => setMobileNavOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors',
                      isActive
                        ? 'bg-primary text-primary-foreground font-semibold'
                        : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
                    )
                  }
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{label}</span>
                </NavLink>
              );
            })}
          </div>

          <div className="border-t border-border p-3 space-y-2 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shrink-0">
            {!isStandalone && (
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  void installOrShowInstructions();
                }}
                className="flex items-center gap-2.5 w-full px-3 py-2 rounded-lg text-xs font-medium bg-primary/15 text-primary border border-primary/25 hover:bg-primary/20 transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>Install DevOS App</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className="flex items-center gap-2.5 w-full px-3 py-2 rounded-lg text-xs font-medium text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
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
