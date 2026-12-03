import { useEffect, useState } from 'react';
import { Camera, Mic, Shield, Laptop, Trash2, Loader2, Sparkles } from 'lucide-react';
import { api } from '../../lib/api';
import { Button } from '../ui/button';
import { toast } from 'sonner';

interface SessionRow {
  id: string;
  userAgent: string | null;
  ip: string | null;
  createdAt: string;
  expiresAt: string;
}

interface AssistantActionRow {
  id: string;
  toolName: string;
  riskLevel: string;
  status: string;
  summary: string;
  createdAt: string;
}

export function PrivacyDevicesPanel() {
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [actions, setActions] = useState<AssistantActionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [camPerm, setCamPerm] = useState<string>('prompt');
  const [micPerm, setMicPerm] = useState<string>('prompt');

  useEffect(() => {
    let active = true;

    if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'camera' as PermissionName })
        .then((status) => {
          if (active) setCamPerm(status.state);
        })
        .catch(() => undefined);
      navigator.permissions
        .query({ name: 'microphone' as PermissionName })
        .then((status) => {
          if (active) setMicPerm(status.state);
        })
        .catch(() => undefined);
    }

    Promise.all([
      api.get('/auth/sessions').catch(() => null),
      api.get('/assistant/actions').catch(() => null),
    ])
      .then(([sessRes, actRes]) => {
        if (!active) return;
        setSessions(sessRes?.data?.data || []);
        setActions(actRes?.data?.data || []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleRevokeSession = async (id: string) => {
    try {
      await api.delete(`/auth/sessions/${id}`);
      setSessions((prev) => prev.filter((s) => s.id !== id));
      toast.success('Session revoked');
    } catch {
      toast.error('Failed to revoke session');
    }
  };

  const handleRevokeOtherSessions = async () => {
    try {
      const res = await api.delete('/auth/sessions/others');
      const revoked = Number(res.data?.data?.revoked || 0);
      const sessRes = await api.get('/auth/sessions').catch(() => null);
      if (sessRes?.data?.data) {
        setSessions(sessRes.data.data);
      }
      toast.success(revoked > 0 ? `Signed out ${revoked} other session(s)` : 'No other active sessions found');
    } catch {
      toast.error('Failed to revoke other sessions');
    }
  };

  if (loading) {
    return (
      <div className="bg-card border border-border p-8 rounded-xl flex justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Device Hardware Permissions */}
      <div className="bg-card border border-border p-5 rounded-xl space-y-3">
        <h3 className="font-semibold text-foreground text-sm flex items-center gap-2">
          <Shield className="w-4 h-4 text-primary" />
          Hardware & Privacy Controls
        </h3>
        <p className="text-xs text-muted-foreground">
          DevOS never accesses your camera or microphone in the background. Permissions are requested only when you explicitly start a capture or push-to-talk recording.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3 rounded-lg bg-secondary/30 border border-border flex items-center justify-between">
            <span className="flex items-center gap-2 font-medium text-foreground">
              <Camera className="w-4 h-4 text-primary" /> Camera
            </span>
            <span className="px-2 py-0.5 rounded bg-secondary border border-border text-[11px] uppercase">
              {camPerm}
            </span>
          </div>
          <div className="p-3 rounded-lg bg-secondary/30 border border-border flex items-center justify-between">
            <span className="flex items-center gap-2 font-medium text-foreground">
              <Mic className="w-4 h-4 text-primary" /> Microphone
            </span>
            <span className="px-2 py-0.5 rounded bg-secondary border border-border text-[11px] uppercase">
              {micPerm}
            </span>
          </div>
        </div>
      </div>

      {/* Active Account Sessions */}
      <div className="bg-card border border-border p-5 rounded-xl space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold text-foreground text-sm flex items-center gap-2">
            <Laptop className="w-4 h-4 text-primary" />
            Active Account Sessions ({sessions.length})
          </h3>
          {sessions.length > 1 && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleRevokeOtherSessions}
              className="h-7 text-xs"
            >
              Sign out other devices
            </Button>
          )}
        </div>
        {sessions.length === 0 ? (
          <p className="text-xs text-muted-foreground">No active sessions found.</p>
        ) : (
          <div className="space-y-2">
            {sessions.map((s) => (
              <div key={s.id} className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-secondary/30 border border-border text-xs">
                <div className="min-w-0">
                  <p className="font-medium text-foreground truncate">{s.userAgent || 'Browser Session'}</p>
                  <p className="text-[11px] text-muted-foreground">
                    IP: {s.ip || 'Unknown'} · Started {new Date(s.createdAt).toLocaleString()}
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => handleRevokeSession(s.id)}
                  className="h-7 px-2 text-destructive hover:text-destructive shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* AI Assistant Audit History */}
      <div className="bg-card border border-border p-5 rounded-xl space-y-3">
        <h3 className="font-semibold text-foreground text-sm flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-primary" />
          Recent AI Assistant Actions ({actions.length})
        </h3>
        {actions.length === 0 ? (
          <p className="text-xs text-muted-foreground">No AI assistant tool actions recorded yet.</p>
        ) : (
          <div className="space-y-2 max-h-72 overflow-y-auto">
            {actions.map((a) => (
              <div key={a.id} className="p-2.5 rounded-lg bg-secondary/20 border border-border text-xs space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-foreground">{a.toolName}</span>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-secondary border border-border">
                    {a.status}
                  </span>
                </div>
                <p className="text-muted-foreground">{a.summary}</p>
                <p className="text-[10px] text-muted-foreground">
                  {new Date(a.createdAt).toLocaleString()} · Risk: {a.riskLevel}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
