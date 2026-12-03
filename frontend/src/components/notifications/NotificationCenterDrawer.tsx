import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, Check, CheckCheck, Clock, RefreshCw, X, Loader2 } from 'lucide-react';
import { api } from '../../lib/api';
import { Button } from '../ui/button';
import { cn } from '../../lib/utils';
import { toast } from 'sonner';

export interface NotificationItem {
  id: string;
  source: string;
  priority: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
  title: string;
  message: string;
  actionUrl: string | null;
  readAt: string | null;
  createdAt: string;
}

interface NotificationCenterDrawerProps {
  open: boolean;
  onClose: () => void;
  onUnreadCountChange: (count: number) => void;
}

export function NotificationCenterDrawer({
  open,
  onClose,
  onUnreadCountChange,
}: NotificationCenterDrawerProps) {
  const navigate = useNavigate();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchNotifications = useCallback(async (sync = false) => {
    setLoading(true);
    try {
      const res = await api.get(`/notifications${sync ? '?sync=true' : ''}`);
      const list = (res.data?.data?.notifications || []) as NotificationItem[];
      const unread = Number(res.data?.data?.unreadCount || 0);
      setNotifications(list);
      onUnreadCountChange(unread);
    } catch {
      // ignore initial background poll failure
    } finally {
      setLoading(false);
    }
  }, [onUnreadCountChange]);

  useEffect(() => {
    let active = true;
    const run = async (sync: boolean) => {
      try {
        const res = await api.get(`/notifications${sync ? '?sync=true' : ''}`);
        if (!active) return;
        const list = (res.data?.data?.notifications || []) as NotificationItem[];
        const unread = Number(res.data?.data?.unreadCount || 0);
        setNotifications(list);
        onUnreadCountChange(unread);
      } catch {
        // ignore initial background poll failure
      }
    };
    run(true);
    const interval = window.setInterval(() => run(false), 60_000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [onUnreadCountChange]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      void api.get('/notifications?sync=true')
        .then((res) => {
          setNotifications((res.data?.data?.notifications || []) as NotificationItem[]);
          onUnreadCountChange(Number(res.data?.data?.unreadCount || 0));
        })
        .catch(() => undefined);
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open, onUnreadCountChange]);

  const handleMarkRead = async (item: NotificationItem) => {
    try {
      if (!item.readAt) {
        await api.patch(`/notifications/${item.id}/read`);
      }
      if (item.actionUrl && item.actionUrl.startsWith('/')) {
        onClose();
        navigate(item.actionUrl);
      } else {
        fetchNotifications(false);
      }
    } catch {
      toast.error('Failed to update notification');
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await api.post('/notifications/read-all');
      fetchNotifications(false);
    } catch {
      toast.error('Failed to mark all as read');
    }
  };

  const handleDismiss = async (id: string) => {
    try {
      await api.patch(`/notifications/${id}/dismiss`);
      setNotifications((prev) => prev.filter((n) => n.id !== id));
      fetchNotifications(false);
    } catch {
      toast.error('Failed to dismiss notification');
    }
  };

  const handleSnooze = async (id: string) => {
    try {
      await api.patch(`/notifications/${id}/snooze`, { minutes: 60 });
      setNotifications((prev) => prev.filter((n) => n.id !== id));
      toast.success('Snoozed for 1 hour');
      fetchNotifications(false);
    } catch {
      toast.error('Failed to snooze notification');
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="notif-center-title"
      onClose={onClose}
      onPointerUp={(e) => {
        const dialog = dialogRef.current;
        if (!dialog) return;
        const r = dialog.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) {
          onClose();
        }
      }}
      className="m-0 ml-auto h-[100dvh] max-h-none w-[min(24rem,92dvw)] max-w-none border-l border-border bg-card p-0 text-foreground backdrop:bg-black/70"
    >
      <div className="flex flex-col h-full">
        <div className="flex items-center justify-between px-4 h-14 border-b border-border shrink-0">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-primary" />
            <h1 id="notif-center-title" className="text-sm font-semibold text-foreground">
              Notifications
            </h1>
          </div>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              size="icon"
              variant="ghost"
              onClick={() => fetchNotifications(true)}
              aria-label="Sync notifications"
              className="h-8 w-8"
            >
              <RefreshCw className={cn('w-3.5 h-3.5', loading && 'animate-spin')} />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              onClick={handleMarkAllRead}
              title="Mark all read"
              aria-label="Mark all read"
              className="h-8 w-8"
            >
              <CheckCheck className="w-3.5 h-3.5" />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              onClick={onClose}
              aria-label="Close notifications"
              className="h-8 w-8"
            >
              <X className="w-4 h-4" />
            </Button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {loading && notifications.length === 0 ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
            </div>
          ) : notifications.length === 0 ? (
            <div className="text-center py-12 px-4 space-y-2">
              <Bell className="w-7 h-7 text-muted-foreground mx-auto" />
              <p className="text-sm font-medium text-foreground">All caught up</p>
              <p className="text-xs text-muted-foreground">
                Due DSA revisions, planner deadlines, and interviews appear here automatically.
              </p>
            </div>
          ) : (
            notifications.map((item) => (
              <div
                key={item.id}
                className={cn(
                  'rounded-lg border p-3 space-y-2 transition-colors',
                  item.readAt
                    ? 'bg-secondary/20 border-border/60'
                    : 'bg-secondary/50 border-primary/30'
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleMarkRead(item)}
                    className="text-left flex-1 min-w-0"
                  >
                    <p className="text-xs font-semibold text-foreground">{item.title}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{item.message}</p>
                  </button>
                  <span className="text-[10px] text-muted-foreground shrink-0">
                    {item.priority}
                  </span>
                </div>

                <div className="flex items-center justify-between pt-1 border-t border-border/40 text-[11px] text-muted-foreground">
                  <span>{new Date(item.createdAt).toLocaleString()}</span>
                  <div className="flex items-center gap-1">
                    {!item.readAt && (
                      <button
                        type="button"
                        onClick={() => handleMarkRead({ ...item, actionUrl: null })}
                        className="p-1 hover:text-foreground"
                        title="Mark read"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleSnooze(item.id)}
                      className="p-1 hover:text-foreground"
                      title="Snooze 1h"
                    >
                      <Clock className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDismiss(item.id)}
                      className="p-1 hover:text-destructive"
                      title="Dismiss"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="border-t border-border p-3 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-full text-xs"
            onClick={() => {
              onClose();
              navigate('/settings?tab=notifications');
            }}
          >
            Notification & Push Settings
          </Button>
        </div>
      </div>
    </dialog>
  );
}
