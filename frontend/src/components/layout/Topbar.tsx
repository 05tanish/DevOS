import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Search, Bell, Command, Download } from 'lucide-react';
import { useUIStore } from '../../stores/uiStore';
import { useAuthStore } from '../../stores/authStore';
import { usePwaStore } from '../../stores/pwaStore';
import { installOrShowInstructions } from '../../lib/pwa';
import { NotificationCenterDrawer } from '../notifications/NotificationCenterDrawer';
import { MobileProfileSheet } from './MobileProfileSheet';
import { DevosLogo } from '../brand/DevosLogo';
import { Button } from '../ui/button';
import { cn } from '../../lib/utils';

const PAGE_TITLES: Record<string, { title: string; mobileTitle?: string; desc: string }> = {
  '/':          { title: 'Dashboard',      mobileTitle: 'Insights',           desc: 'Personalized performance analysis'     },
  '/planner':   { title: 'Daily Planner',  mobileTitle: 'Your Upcoming Task', desc: 'Data-driven recommendations for you'   },
  '/priority':  { title: 'Priority Engine',mobileTitle: 'Priorities',         desc: 'Active goals & hour allocations'       },
  '/dsa':       { title: 'DSA Tracker',    mobileTitle: 'DSA Mastery',        desc: 'Solve problems, track revisions'       },
  '/dsa-concepts': { title: 'DSA Concepts', mobileTitle: 'DSA Patterns',      desc: 'Templates & concept library'           },
  '/notes':     { title: 'Notes',          mobileTitle: 'Knowledge Vault',    desc: 'Capture & organize your notes'         },
  '/captures':  { title: 'Smart Captures', mobileTitle: 'Smart Captures',     desc: 'Camera & OCR intake history'           },
  '/resources': { title: 'Resource Vault', mobileTitle: 'Resource Vault',     desc: 'Bookmarks, PDFs & references'          },
  '/placement': { title: 'Placement Prep', mobileTitle: 'Placement Prep',     desc: 'CS fundamentals & interview prep'      },
  '/college-placement': { title: 'Campus Drives', mobileTitle: 'Campus Drives', desc: 'College placement tracking'          },
  '/contacts':  { title: 'Contacts',       mobileTitle: 'Network & Contacts', desc: 'Referrals, HRs & mentors'              },
  '/jobs':      { title: 'Job Tracker',    mobileTitle: 'Job Tracker',        desc: 'Track applications & follow-ups'       },
  '/email-enquiries': { title: 'Email Enquiries', mobileTitle: 'Email Enquiries', desc: 'Outreach tracking & follow-ups'    },
  '/projects':  { title: 'Projects',       mobileTitle: 'Projects',           desc: 'Milestones & build progress'           },
  '/hackathons':{ title: 'Hackathons',     mobileTitle: 'Hackathons',         desc: 'Events, teams & submissions'           },
  '/books':     { title: 'Book Library',   mobileTitle: 'Reading List',       desc: 'Read, annotate & track your books'     },
  '/github':    { title: 'GitHub Activity',mobileTitle: 'GitHub Activity',    desc: 'Commits, streaks & project log'        },
  '/analytics': { title: 'Analytics',      mobileTitle: 'Analytics',          desc: 'Insights into your productivity'       },
  '/graph':     { title: 'Knowledge Graph',mobileTitle: 'Knowledge Graph',    desc: 'Visualize connections in your notes'   },
  '/logs':      { title: 'Audit Logs',     mobileTitle: 'Audit Logs',         desc: 'System security & activity log'        },
  '/life':      { title: 'DEVOS LIFE',     mobileTitle: 'DevOS Life',         desc: 'Health, nutrition & wellbeing'         },
  '/settings':  { title: 'Settings',       mobileTitle: 'Settings',           desc: 'Profile, notifications & security'     },
};

export function Topbar() {
  const { pathname }           = useLocation();
  const { openCommandPalette } = useUIStore();
  const { user }               = useAuthStore();
  const { isStandalone }       = usePwaStore();
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const page = PAGE_TITLES[pathname] ?? { title: 'DevOS', mobileTitle: 'DevOS', desc: '' };

  return (
    <>
      {/* Mobile Editorial Top Header (<768px) */}
      <header className="flex md:hidden items-center justify-between gap-3 px-4 pt-[max(0.85rem,env(safe-area-inset-top))] pb-3 bg-[#0e0e0d]/90 backdrop-blur-md border-b border-white/[0.06] shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <DevosLogo className="w-8 h-8 rounded-lg border-white/15" />
          <div className="min-w-0">
            <h1 className="font-editorial-serif italic text-[24px] leading-none font-normal text-[#F5F3EE] tracking-tight truncate">
              {page.mobileTitle || page.title}
            </h1>
            {page.desc && (
              <p className="text-[11px] text-stone-400 mt-1 truncate">{page.desc}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!isStandalone && (
            <button
              type="button"
              onClick={() => void installOrShowInstructions()}
              title="Install DevOS App"
              aria-label="Download DevOS App"
              className="h-11 px-3.5 rounded-full bg-amber-500/15 border border-amber-400/35 text-[#E5A23C] text-xs font-semibold inline-flex items-center gap-1.5 active:scale-95 transition-transform"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Install</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setNotifOpen(true)}
            title="Notifications"
            aria-label="Notifications"
            className="relative w-11 h-11 rounded-full bg-white/[0.06] border border-white/[0.1] text-[#F5F3EE] flex items-center justify-center active:scale-95 transition-transform"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#E5A23C] text-[#0D0D0C] text-[9px] font-bold flex items-center justify-center">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            title={user?.profile?.name || user?.email || 'Profile & Settings'}
            aria-label="Open profile and account menu"
            className="w-11 h-11 rounded-full bg-gradient-to-br from-amber-500/30 via-stone-700/60 to-stone-900 border border-white/[0.18] flex items-center justify-center shrink-0 active:scale-95 transition-transform"
          >
            <span className="text-xs font-bold text-[#F5F3EE] uppercase">
              {(user?.profile?.name || user?.email || 'U').charAt(0)}
            </span>
          </button>
        </div>
      </header>

      {/* Preserved Desktop Topbar (>=768px) */}
      <header className="hidden md:flex h-14 border-b border-border items-center justify-between px-5 bg-background shrink-0 pt-[env(safe-area-inset-top)]">
        {/* Left: page title */}
        <div className="flex flex-col">
          <h1 className="text-sm font-semibold text-foreground leading-tight">{page.title}</h1>
          {page.desc && (
            <span className="text-[10px] text-muted-foreground hidden sm:block">{page.desc}</span>
          )}
        </div>

        {/* Right: actions */}
        <div className="flex items-center gap-2">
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
      </header>

      <NotificationCenterDrawer
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        onUnreadCountChange={setUnreadCount}
      />
      <MobileProfileSheet
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
      />
    </>
  );
}
