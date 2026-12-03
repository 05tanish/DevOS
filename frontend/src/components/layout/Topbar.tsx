import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Search, Bell, Command, Download } from 'lucide-react';
import { useUIStore } from '../../stores/uiStore';
import { useAuthStore } from '../../stores/authStore';
import { usePwaStore } from '../../stores/pwaStore';
import { NotificationCenterDrawer } from '../notifications/NotificationCenterDrawer';
import { Button } from '../ui/button';
import { cn } from '../../lib/utils';

const PAGE_TITLES: Record<string, { title: string; desc: string }> = {
  '/':          { title: 'Dashboard',      desc: 'Your productivity overview'            },
  '/planner':   { title: 'Daily Planner',  desc: 'Manage tasks by scope & priority'      },
  '/dsa':       { title: 'DSA Tracker',    desc: 'Solve problems, track revisions'       },
  '/notes':     { title: 'Notes',          desc: 'Capture & organize your knowledge'     },

  '/resources': { title: 'Resource Vault', desc: 'Bookmarks, PDFs & references'          },
  '/placement': { title: 'Placement Prep', desc: 'CS fundamentals & interview prep'      },
  '/jobs':      { title: 'Job Tracker',    desc: 'Track applications & follow-ups'       },
  '/books':     { title: 'Book Library',   desc: 'Read, annotate & track your books'     },
  '/github':    { title: 'GitHub Activity',desc: 'Commits, streaks & project log'        },
  '/analytics': { title: 'Analytics',      desc: 'Insights into your productivity'       },
  '/graph':     { title: 'Knowledge Graph',desc: 'Visualize connections in your notes'   },
  '/settings':  { title: 'Settings',       desc: 'Profile, preferences & integrations'   },
};

export function Topbar() {
  const { pathname }           = useLocation();
  const { openCommandPalette } = useUIStore();
  const { user }               = useAuthStore();
  const { isStandalone, openInstallModal } = usePwaStore();
  const [notifOpen, setNotifOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const page = PAGE_TITLES[pathname] ?? { title: 'DevOS', desc: '' };

  return (
    <header className="h-14 border-b border-border flex items-center justify-between px-5 bg-background shrink-0 pt-[env(safe-area-inset-top)]">
      {/* Left: page title */}
      <div className="flex flex-col">
        <h1 className="text-sm font-semibold text-foreground leading-tight">{page.title}</h1>
        {page.desc && (
          <span className="text-[10px] text-muted-foreground hidden sm:block">{page.desc}</span>
        )}
      </div>

      {/* Right: actions */}
      <div className="flex items-center gap-2">
        {/* Mobile-only Install PWA shortcut */}
        {!isStandalone && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={openInstallModal}
            className="text-muted-foreground hover:text-foreground hover:bg-secondary md:hidden"
            title="Install DevOS App"
            aria-label="Install DevOS App"
          >
            <Download className="w-4 h-4" />
          </Button>
        )}

        {/* Command palette trigger */}
        <button
          onClick={openCommandPalette}
          id="command-palette-trigger"
          className={cn(
            'flex items-center gap-2 px-3 py-1.5 rounded-md transition-colors text-xs',
            'border border-border bg-secondary text-muted-foreground',
            'hover:border-primary/40 hover:text-foreground hover:bg-accent'
          )}
        >
          <Search className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline">Search...</span>
          <kbd className="hidden sm:inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[9px] font-mono bg-background rounded border border-border text-muted-foreground">
            <Command className="w-2.5 h-2.5" />K
          </kbd>
        </button>

        {/* Notification bell */}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => setNotifOpen(true)}
          className="relative text-muted-foreground hover:text-foreground hover:bg-secondary"
          title="Notifications"
          aria-label="Notifications"
        >
          <Bell className="w-4 h-4" />
          {unreadCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-primary text-primary-foreground text-[9px] font-bold flex items-center justify-center">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </Button>

        {/* User avatar (small) */}
        <div
          className="w-7 h-7 rounded-full bg-primary/15 border border-primary/25 flex items-center justify-center cursor-pointer shrink-0"
          title={user?.profile?.name || user?.email}
        >
          <span className="text-[10px] font-bold text-primary uppercase">
            {(user?.profile?.name || user?.email || 'U').charAt(0)}
          </span>
        </div>
      </div>

      <NotificationCenterDrawer
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        onUnreadCountChange={setUnreadCount}
      />
    </header>
  );
}
