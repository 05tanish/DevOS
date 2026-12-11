import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  User as UserIcon,
  KeyRound,
  Bell,
  Lock,
  Code2,
  ShieldCheck,
  Download,
  LogOut,
  X,
  ChevronRight,
  Palette,
} from 'lucide-react';
import { useAuthStore } from '../../stores/authStore';
import { usePwaStore } from '../../stores/pwaStore';
import { installOrShowInstructions } from '../../lib/pwa';
import { api } from '../../lib/api';
import { toast } from 'sonner';
import { cn } from '../../lib/utils';

interface MobileProfileSheetProps {
  open: boolean;
  onClose: () => void;
}

export function MobileProfileSheet({ open, onClose }: MobileProfileSheetProps) {
  const navigate = useNavigate();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const { user, logout } = useAuthStore();
  const { isStandalone } = usePwaStore();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleNavigate = (path: string) => {
    onClose();
    navigate(path);
  };

  const handleLogout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // ignore network errors on signout
    }
    onClose();
    logout();
    navigate('/login');
    toast.success('Signed out');
  };

  const displayName = user?.profile?.name || user?.email?.split('@')[0] || 'Developer';
  const initial = (user?.profile?.name || user?.email || 'D').charAt(0).toUpperCase();

  const items = [
    {
      label: 'Profile Information',
      desc: 'Name, bio, GitHub, LeetCode & social handles',
      path: '/settings?tab=profile',
      Icon: UserIcon,
    },
    {
      label: 'Account & Password',
      desc: 'Update password and account credentials',
      path: '/settings?tab=password',
      Icon: KeyRound,
    },
    {
      label: 'Preferences & Push Alerts',
      desc: 'Timezone, quiet hours, Web Push & reminders',
      path: '/settings?tab=notifications',
      Icon: Bell,
    },
    {
      label: 'Security & Active Sessions',
      desc: 'Hardware permissions & device revocation',
      path: '/settings?tab=privacy',
      Icon: Lock,
    },
    {
      label: 'Chrome Extension & Sync',
      desc: 'Manage capture extension tokens',
      path: '/settings?tab=extension',
      Icon: Code2,
    },
    ...(user?.role === 'ADMIN'
      ? [
          {
            label: 'User Management',
            desc: 'Administer workspace accounts',
            path: '/settings?tab=users',
            Icon: ShieldCheck,
          },
        ]
      : []),
  ];

  return (
    <dialog
      id="mobile-profile-sheet"
      ref={dialogRef}
      aria-labelledby="mobile-profile-title"
      onClose={onClose}
      onPointerUp={(e) => {
        const dialog = dialogRef.current;
        if (!dialog) return;
        const r = dialog.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) {
          onClose();
        }
      }}
      className="md:hidden m-0 mt-auto mx-auto w-full max-w-lg max-h-[88svh] rounded-t-[26px] border-t border-white/[0.12] bg-[#111215] p-0 text-[#F3F1EC] shadow-2xl backdrop:bg-black/75"
    >
      <div className="flex flex-col max-h-[88svh]">
        <div className="pt-2.5 flex justify-center shrink-0" aria-hidden="true">
          <div className="w-10 h-1 rounded-full bg-white/[0.14]" />
        </div>
        {/* Header with Profile Summary */}
        <div className="flex items-center justify-between gap-3 px-5 pt-3 pb-4 border-b border-white/[0.08] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-full bg-amber-500/20 border border-amber-400/35 flex items-center justify-center shrink-0">
              <span className="text-base font-bold text-[#E5A23C]">{initial}</span>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 id="mobile-profile-title" className="text-base font-semibold text-[#F5F3EE] truncate">
                  {displayName}
                </h1>
                <span
                  className={cn(
                    'text-[10px] font-semibold px-2 py-0.5 rounded-full border shrink-0',
                    user?.role === 'ADMIN'
                      ? 'bg-amber-500/15 border-amber-400/30 text-[#E5A23C]'
                      : 'bg-white/[0.06] border-white/[0.12] text-stone-300'
                  )}
                >
                  {user?.role || 'USER'}
                </span>
              </div>
              <p className="text-xs text-stone-400 truncate mt-0.5">{user?.email}</p>
            </div>
          </div>

          <button
            type="button"
            autoFocus
            onClick={onClose}
            aria-label="Close profile menu"
            className="w-11 h-11 rounded-full bg-white/[0.06] border border-white/[0.1] text-stone-300 flex items-center justify-center shrink-0 active:scale-95 transition-transform"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Menu Items */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {items.map(({ label, desc, path, Icon }) => (
            <button
              key={path}
              type="button"
              onClick={() => handleNavigate(path)}
              className="w-full min-h-[54px] px-3.5 py-3 rounded-2xl bg-white/[0.04] border border-white/[0.07] hover:bg-white/[0.08] flex items-center justify-between gap-3 text-left active:scale-[0.99] transition-all"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-white/[0.06] border border-white/[0.08] flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4 text-[#E5A23C]" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#F5F3EE] truncate">{label}</p>
                  <p className="text-[11px] text-stone-400 truncate">{desc}</p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-stone-500 shrink-0" />
            </button>
          ))}

          {/* System Runtime & Theme Readout */}
          <div className="px-3.5 py-2.5 rounded-2xl bg-[#151619] border border-white/[0.075] space-y-1.5 text-xs text-[#9B9993]">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2">
                <Palette className="w-3.5 h-3.5" aria-hidden="true" />
                Appearance
              </span>
              <span className="font-medium text-[#F3F1EC]">Graphite Living OS</span>
            </div>
            <div className="flex items-center justify-between border-t border-white/[0.06] pt-1.5">
              <span>PWA Mode</span>
              <span className={cn('font-medium', isStandalone ? 'text-emerald-400' : 'text-[#E4A84B]')}>
                {isStandalone ? 'Installed Standalone' : 'Browser Session'}
              </span>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 pt-3 border-t border-white/[0.08] space-y-2 pb-[calc(1rem+env(safe-area-inset-bottom))] shrink-0">
          {!isStandalone && (
            <button
              type="button"
              onClick={() => {
                onClose();
                void installOrShowInstructions();
              }}
              className="w-full min-h-[46px] px-4 rounded-xl bg-amber-500/15 border border-amber-400/30 text-[#E5A23C] text-xs font-semibold flex items-center justify-center gap-2 active:scale-[0.99] transition-transform"
            >
              <Download className="w-4 h-4" />
              <span>Install DevOS Mobile App</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleLogout}
            className="w-full min-h-[46px] px-4 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-300 text-xs font-semibold flex items-center justify-center gap-2 active:scale-[0.99] transition-transform"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </dialog>
  );
}
