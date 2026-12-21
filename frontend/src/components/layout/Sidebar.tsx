import { NavLink, useNavigate } from 'react-router-dom';
import {
  ChevronLeft, ChevronRight, LogOut, User,
} from 'lucide-react';
import { DevosLogo } from '../brand/DevosLogo';
import { cn } from '../../lib/utils';
import { useUIStore } from '../../stores/uiStore';
import { useAuthStore } from '../../stores/authStore';
import { api } from '../../lib/api';
import { toast } from 'sonner';
import { WORKSPACE_SECTIONS } from './workspaceNavigation';
import { confirmOfflineLogout } from '../../lib/offlineMutations';
import { clearOfflineAccount } from '../../lib/offlineStore';

export function Sidebar() {
  const { sidebarCollapsed, toggleSidebar } = useUIStore();
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();

  const handleLogout = async () => {
    if (!(await confirmOfflineLogout(user?.id))) return;
    try {
      await api.post('/auth/logout');
    } catch {
      // ignore offline logout
    }
    if (user?.id) await clearOfflineAccount(user.id).catch(() => undefined);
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
      <nav aria-label="Workspace navigation" className="flex-1 overflow-y-auto py-3 px-2 space-y-4">
        {WORKSPACE_SECTIONS.map((section) => {
          const visibleItems = section.items.filter((item) =>
            item.path !== '/captures' && item.path !== '/life' && (!item.adminOnly || user?.role === 'ADMIN')
          );
          if (visibleItems.length === 0) return null;

          return (
            <section key={section.title} aria-label={section.title} className="space-y-0.5">
              {sidebarCollapsed ? (
                <div role="separator" aria-label={section.title} className="h-px bg-border mx-2 mb-2" />
              ) : (
                <h2 className="px-2.5 pb-1 text-[9px] font-semibold uppercase tracking-[0.12em] text-muted-foreground/80">
                  {section.title}
                </h2>
              )}
              {visibleItems.map(({ label, path, Icon }) => (
                <NavLink
                  key={path}
                  to={path}
                  end={path === '/'}
                  aria-label={sidebarCollapsed ? label : undefined}
                  title={sidebarCollapsed ? label : undefined}
                  className={({ isActive }) =>
                    cn(
                      'flex min-h-9 items-center gap-2.5 px-2.5 py-2 rounded-md text-sm transition-colors group relative focus-visible:outline-offset-2',
                      isActive
                        ? 'bg-primary text-primary-foreground font-semibold'
                        : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
                      sidebarCollapsed && 'justify-center px-2'
                    )
                  }
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  {!sidebarCollapsed && <span className="truncate text-[13px]">{label}</span>}
                </NavLink>
              ))}
            </section>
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
