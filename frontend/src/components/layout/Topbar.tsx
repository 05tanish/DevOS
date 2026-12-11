import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Search, Bell, Command, Download, ArrowLeft } from 'lucide-react';
import { useUIStore } from '../../stores/uiStore';
import { useAuthStore } from '../../stores/authStore';
import { usePwaStore } from '../../stores/pwaStore';
import { installOrShowInstructions } from '../../lib/pwa';
import { navigateWithTransition } from '../../lib/viewTransition';
import { NotificationCenterDrawer } from '../notifications/NotificationCenterDrawer';
import { MobileProfileSheet } from './MobileProfileSheet';
import { Button } from '../ui/button';
import { cn } from '../../lib/utils';

interface PageMeta {
  title: string;
  mobileTitle?: string;
  realm: string;
  desc: string;
}

const PAGE_TITLES: Record<string, PageMeta> = {
  '/':                  { title: 'Dashboard',      mobileTitle: 'DevOS',              realm: 'Living OS',   desc: 'Contextual focus & pulse'          },
  '/planner':           { title: 'Daily Planner',  mobileTitle: 'Planner',            realm: 'Execution',   desc: 'Timeline, priorities & schedule'   },
  '/priority':          { title: 'Priority Engine',mobileTitle: 'Priorities',         realm: 'Execution',   desc: 'Active pillars & hour focus'       },
  '/dsa':               { title: 'DSA Tracker',    mobileTitle: 'DSA Mastery',        realm: 'Engineering', desc: 'Problems & spaced revisions'       },
  '/dsa-concepts':      { title: 'DSA Concepts',   mobileTitle: 'DSA Concepts',       realm: 'Engineering', desc: 'Patterns, templates & notes'       },
  '/notes':             { title: 'Notes',          mobileTitle: 'Notes Vault',        realm: 'Knowledge',   desc: 'Markdown knowledge workspace'      },
  '/captures':          { title: 'Smart Captures', mobileTitle: 'Memory Captures',    realm: 'Core',        desc: 'Camera & OCR intake archive'       },
  '/resources':         { title: 'Resource Vault', mobileTitle: 'Resources',          realm: 'Knowledge',   desc: 'Bookmarks, PDFs & guides'          },
  '/placement':         { title: 'Placement Prep', mobileTitle: 'Placement Prep',     realm: 'Career',      desc: 'CS fundamentals & interview prep'  },
  '/college-placement': { title: 'Campus Drives',  mobileTitle: 'Campus Drives',      realm: 'Career',      desc: 'College placement tracking'        },
  '/contacts':          { title: 'Contacts',       mobileTitle: 'Network',            realm: 'Career',      desc: 'Referrals, HRs & mentors'          },
  '/jobs':              { title: 'Job Tracker',    mobileTitle: 'Job Pipeline',       realm: 'Career',      desc: 'Applications & stages'             },
  '/email-enquiries':   { title: 'Email Enquiries',mobileTitle: 'Email Enquiries',    realm: 'Career',      desc: 'Cold outreach, replies & follow-ups'},
  '/projects':          { title: 'Projects',       mobileTitle: 'Projects',           realm: 'Engineering', desc: 'Milestones & build progress'       },
  '/hackathons':        { title: 'Hackathons',     mobileTitle: 'Hackathons',         realm: 'Engineering', desc: 'Events, deadlines & teams'         },
  '/books':             { title: 'Book Library',   mobileTitle: 'Reader',             realm: 'Knowledge',   desc: 'Immersive reading & progress'      },
  '/github':            { title: 'GitHub Activity',mobileTitle: 'GitHub Pulse',       realm: 'Engineering', desc: 'Commits, streaks & activity'       },
  '/analytics':         { title: 'Analytics',      mobileTitle: 'Analytics',          realm: 'Core',        desc: 'Insights into your productivity'   },
  '/graph':             { title: 'Knowledge Graph',mobileTitle: 'Knowledge Graph',    realm: 'Knowledge',   desc: 'Connections across your notes'     },
  '/logs':              { title: 'Audit Logs',     mobileTitle: 'Audit Logs',         realm: 'System',      desc: 'Technical security & event stream' },
  '/life':              { title: 'DEVOS LIFE',     mobileTitle: 'DevOS Life',         realm: 'Wellbeing',   desc: 'Routines, hydration & balance'     },
  '/settings':          { title: 'Settings',       mobileTitle: 'System Settings',    realm: 'System',      desc: 'Profile, PWA, push & security'     },
};

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function Topbar() {
  const { pathname }           = useLocation();
  const navigate               = useNavigate();
  const { openCommandPalette } = useUIStore();
  const { user }               = useAuthStore();
  const { isStandalone, isOnline, setMobileNavOpen } = usePwaStore();
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  const page = PAGE_TITLES[pathname] ?? { title: 'DevOS', mobileTitle: 'DevOS', realm: 'Living OS', desc: '' };
  const isHome = pathname === '/';
  const isLife = pathname === '/life';
  const todayLabel = new Date().toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
  const firstName = user?.profile?.name?.split(' ')[0] || '';

  return (
    <>
      {/* Mobile Contextual Living OS Header (<768px) */}
      <header className="flex md:hidden items-center justify-between gap-3 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2.5 bg-[#0e0f11]/92 backdrop-blur-md border-b border-white/[0.06] shrink-0">
        {isHome ? (
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[11px] font-medium text-[#9B9993]">
              <span
                className={cn(
                  'w-1.5 h-1.5 rounded-full shrink-0',
                  isOnline ? 'bg-emerald-400' : 'bg-amber-400'
                )}
                aria-hidden="true"
              />
              <span className="uppercase tracking-[0.12em]">{todayLabel}</span>
              {isStandalone && <span className="text-[#6D6C68]">· OS</span>}
            </div>
            <h1 className="font-editorial-serif text-[27px] leading-[1.08] font-normal text-[#F3F1EC] tracking-tight mt-0.5">
              {getTimeGreeting()}{firstName ? `, ${firstName}` : ''}
            </h1>
          </div>
        ) : (
          <div className="min-w-0 flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => navigateWithTransition(navigate, '/')}
              aria-label="Back to Home"
              className="w-10 h-10 -ml-1 rounded-full bg-white/[0.04] border border-white/[0.08] text-[#C7C4BC] hover:text-[#F3F1EC] flex items-center justify-center shrink-0 active:scale-95 transition-transform"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <div className="min-w-0">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                className={cn(
                  'text-[10px] font-semibold uppercase tracking-[0.14em] block text-left',
                  isLife ? 'text-emerald-300' : 'text-[#E4A84B]'
                )}
              >
                {page.realm}
              </button>
              <h1 className="text-[19px] leading-tight font-semibold text-[#F3F1EC] tracking-tight truncate">
                {page.mobileTitle || page.title}
              </h1>
            </div>
          </div>
        )}

        <div className="flex items-center gap-1.5 shrink-0">
          {!isStandalone && (
            <button
              type="button"
              onClick={() => void installOrShowInstructions()}
              title="Install DevOS App"
              aria-label="Install DevOS App"
              className="h-11 px-3 rounded-full bg-[#E4A84B]/12 border border-[#E4A84B]/30 text-[#E4A84B] text-[11px] font-semibold inline-flex items-center gap-1.5 active:scale-95 transition-transform"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Install</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setNotifOpen(true)}
            title="Notifications"
            aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`}
            className="relative w-11 h-11 rounded-full bg-[#151619] border border-white/[0.085] text-[#F3F1EC] flex items-center justify-center active:scale-95 transition-transform"
          >
            <Bell className="w-4 h-4" aria-hidden="true" />
            {unreadCount > 0 && (
              <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#E4A84B] text-[#0E0F11] text-[9px] font-bold flex items-center justify-center tabular-nums">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            title={user?.profile?.name || user?.email || 'Profile & Settings'}
            aria-label="Open profile and account menu"
            className="w-11 h-11 rounded-full bg-[#1b1d22] border border-white/[0.14] flex items-center justify-center shrink-0 active:scale-95 transition-transform"
          >
            <span className="text-xs font-bold text-[#E4A84B] uppercase">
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
