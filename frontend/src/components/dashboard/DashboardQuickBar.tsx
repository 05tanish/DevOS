import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Camera, Sparkles, History, Download, Bell } from 'lucide-react';
import { api } from '../../lib/api';
import { usePwaStore } from '../../stores/pwaStore';
import { Button } from '../ui/button';

interface RecentCaptureSummary {
  id: string;
  title: string | null;
  detectedCategory: string | null;
  status: string;
  createdAt: string;
}

export function DashboardQuickBar() {
  const navigate = useNavigate();
  const { openCaptureModal, openAssistant, openInstallModal, isStandalone } = usePwaStore();
  const [recentCaptures, setRecentCaptures] = useState<RecentCaptureSummary[]>([]);
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  useEffect(() => {
    let active = true;
    Promise.all([
      api.get('/capture?limit=3').catch(() => null),
      api.get('/notifications?limit=5').catch(() => null),
    ]).then(([capRes, notifRes]) => {
      if (!active) return;
      if (capRes?.data?.data?.captures) {
        setRecentCaptures(capRes.data.data.captures);
      }
      if (typeof notifRes?.data?.data?.unreadCount === 'number') {
        setUnreadNotifications(notifRes.data.data.unreadCount);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="md:hidden bg-card border border-border rounded-xl p-4 space-y-3 shadow-sm">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" onClick={openCaptureModal} className="gap-1.5 text-xs">
            <Camera className="w-3.5 h-3.5" />
            Smart Capture
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={openAssistant} className="gap-1.5 text-xs">
            <Sparkles className="w-3.5 h-3.5 text-primary" />
            AI Assistant
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => navigate('/captures')}
            className="gap-1.5 text-xs"
          >
            <History className="w-3.5 h-3.5" />
            Captures
          </Button>
          {!isStandalone && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={openInstallModal}
              className="gap-1.5 text-xs text-primary border-primary/30"
            >
              <Download className="w-3.5 h-3.5" />
              Install App
            </Button>
          )}
        </div>

        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <Bell className="w-3.5 h-3.5 text-primary" />
            <span>{unreadNotifications} unread notification{unreadNotifications === 1 ? '' : 's'}</span>
          </span>
        </div>
      </div>

      {recentCaptures.length > 0 && (
        <div className="border-t border-border/60 pt-2.5 flex flex-wrap items-center gap-2 text-xs">
          <span className="text-[11px] font-medium text-muted-foreground">Recent Captures:</span>
          {recentCaptures.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => navigate('/captures')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-secondary/50 border border-border hover:bg-secondary text-[11px] text-foreground transition-colors"
            >
              <span className="font-medium truncate max-w-[160px]">{c.title || 'Capture'}</span>
              <span className="text-[10px] text-muted-foreground">
                {c.detectedCategory || 'AUTO'} · {c.status}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
