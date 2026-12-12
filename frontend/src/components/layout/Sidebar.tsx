import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, CalendarCheck, Code2, FileText,
  BookMarked, Briefcase, Library, Mail,
  Settings, ChevronLeft, ChevronRight, LogOut, User,
  FolderKanban, Trophy, ListOrdered, Lightbulb, ScrollText, UserPlus, GraduationCap
} from 'lucide-react';
import { Github } from '../ui/BrandIcons';
import { DevosLogo } from '../brand/DevosLogo';
import { cn } from '../../lib/utils';
import { useUIStore } from '../../stores/uiStore';
import { useAuthStore } from '../../stores/authStore';
import { api } from '../../lib/api';
import { toast } from 'sonner';

const NAV = [
  { label: 'Dashboard',       path: '/',           Icon: LayoutDashboard },
  { label: 'Priority',        path: '/priority',   Icon: ListOrdered },
  { label: 'Planner',         path: '/planner',    Icon: CalendarCheck },
  { label: 'DSA Tracker',     path: '/dsa',            Icon: Code2 },
  { label: 'DSA Concepts',    path: '/dsa-concepts',   Icon: Lightbulb },
  { label: 'Notes',           path: '/notes',          Icon: FileText },

  { label: 'Resources',       path: '/resources',  Icon: BookMarked },
  { label: 'Job Tracker',     path: '/jobs',       Icon: Briefcase },
  { label: 'Email Enquiries', path: '/email-enquiries', Icon: Mail },
  { label: 'College Placement', path: '/college-placement', Icon: GraduationCap },
  { label: 'Contacts',        path: '/contacts',   Icon: UserPlus },
  { label: 'Books',           path: '/books',      Icon: Library },
  { label: 'GitHub',          path: '/github',     Icon: Github },
  { label: '—', path: 'divider-1', Icon: null, isDivider: true },
  { label: 'Projects',        path: '/projects',      Icon: FolderKanban },
  { label: 'Hackathons',      path: '/hackathons',    Icon: Trophy },
  { label: 'Logs',            path: '/logs',          Icon: ScrollText, adminOnly: true },
  { label: '—', path: 'divider-2', Icon: null, isDivider: true },
  { label: 'Settings',        path: '/settings',   Icon: Settings },
];

export function Sidebar() {
  const { sidebarCollapsed, toggleSidebar } = useUIStore();
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();

  const handleLogout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // ignore offline logout
    }
    logout();
    navigate('/login');
    toast.success('Logged out successfully');
  };

  return (
    <aside
      className={cn(
        'hidden md:flex flex-col h-[100dvh] border-r border-border transition-all duration-200 shrink-0',
        'bg-card',           // solid card color — no transparency
        sidebarCollapsed ? 'w-14' : 'w-56'
      )}
    >
      {/* ── Brand / Logo ─────────────────────────────────────────── */}
      <div className={cn(
        'flex items-center h-14 px-3 border-b border-border gap-2.5 overflow-hidden shrink-0',
        sidebarCollapsed && 'justify-center'
      )}>
        {user?.profile?.logoUrl ? (
          <div className="w-7 h-7 rounded-md bg-black border border-border flex items-center justify-center shrink-0 overflow-hidden">
            <img src={user.profile.logoUrl} alt="Logo" className="w-full h-full object-contain p-0.5" />
          </div>
        ) : (
          <DevosLogo className="w-7 h-7 rounded-md" />
        )}
        {!sidebarCollapsed && (
          <div className="overflow-hidden">
            <span className="font-bold text-sm text-foreground tracking-tight block">DevOS</span>
            <span className="text-[10px] text-muted-foreground">Personal Workspace</span>
          </div>
        )}
      </div>

      {/* ── Nav Links ────────────────────────────────────────────── */}
      <nav className="flex-1 overflow-y-auto py-3 px-2 space-y-0.5">
        {NAV.map(({ label, path, Icon, isDivider, adminOnly }) => {
          if (isDivider) {
            return (
              <div key={path} className="h-px bg-border my-2 mx-2" />
            );
          }

          // Hide admin-only items from non-admin users
          if (adminOnly && user?.role !== 'ADMIN') return null;

          return (
            <NavLink
              key={path}
              to={path}
              end={path === '/'}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-2.5 px-2.5 py-2 rounded-md text-sm transition-colors group relative',
                  isActive
                    ? 'bg-primary text-primary-foreground font-semibold'
                    : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
                  sidebarCollapsed && 'justify-center px-2'
                )
              }
              title={sidebarCollapsed ? label : undefined}
            >
              {Icon && <Icon className="w-4 h-4 shrink-0" />}
              {!sidebarCollapsed && (
                <span className="truncate text-[13px]">{label}</span>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* ── Footer ───────────────────────────────────────────────── */}
      <div className="border-t border-border p-2 space-y-1 shrink-0">
        {/* User info */}
        <button
          onClick={() => navigate('/settings')}
          className={cn(
            'flex items-center gap-2 w-full px-2 py-2 rounded-md transition-colors text-left',
            'hover:bg-secondary',
            sidebarCollapsed && 'justify-center'
          )}
          title={sidebarCollapsed ? (user?.profile?.name || user?.email) : undefined}
        >
          <div className="w-7 h-7 rounded-full bg-primary/15 border border-primary/25 flex items-center justify-center shrink-0">
            <User className="w-3.5 h-3.5 text-primary" />
          </div>
          {!sidebarCollapsed && (
            <div className="overflow-hidden flex-1 min-w-0">
              <p className="text-xs font-semibold text-foreground truncate">
                {user?.profile?.name || 'User'}
              </p>
              <p className="text-[10px] text-muted-foreground truncate">{user?.email}</p>
            </div>
          )}
        </button>

        {/* Logout */}
        <button
          onClick={handleLogout}
          className={cn(
            'flex items-center gap-2 w-full px-2 py-1.5 rounded-md text-muted-foreground',
            'hover:text-destructive hover:bg-destructive/10 transition-colors text-[13px]',
            sidebarCollapsed && 'justify-center'
          )}
          title={sidebarCollapsed ? 'Logout' : undefined}
        >
          <LogOut className="w-4 h-4 shrink-0" />
          {!sidebarCollapsed && <span>Logout</span>}
        </button>

        {/* Collapse toggle */}
        <button
          onClick={toggleSidebar}
          className={cn(
            'flex items-center gap-2 w-full px-2 py-1.5 rounded-md text-muted-foreground',
            'hover:bg-secondary hover:text-foreground transition-colors text-[13px]',
            sidebarCollapsed && 'justify-center'
          )}
          title={sidebarCollapsed ? 'Expand' : 'Collapse'}
        >
          {sidebarCollapsed
            ? <ChevronRight className="w-4 h-4 shrink-0" />
            : <><ChevronLeft className="w-4 h-4 shrink-0" /><span>Collapse</span></>
          }
        </button>
      </div>
    </aside>
  );
}
