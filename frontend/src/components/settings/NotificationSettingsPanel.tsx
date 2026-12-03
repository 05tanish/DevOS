import { useEffect, useState } from 'react';
import { Bell, Smartphone, Trash2, Send, Save, Loader2, Info } from 'lucide-react';
import { api } from '../../lib/api';
import {
  isWebPushSupported,
  subscribeBrowserToPush,
  unsubscribeBrowserFromPush,
} from '../../lib/pushClient';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { toast } from 'sonner';

interface PushSubItem {
  id: string;
  deviceLabel: string | null;
  isActive: boolean;
  lastSuccessAt: string | null;
  createdAt: string;
}

interface PreferenceItem {
  source: string;
  inAppEnabled: boolean;
  pushEnabled: boolean;
  telegramEnabled: boolean;
  emailEnabled: boolean;
}

const DEFAULT_SOURCES = [
  { source: 'DSA_REVISION', label: 'DSA Revisions Due' },
  { source: 'TASK_DUE', label: 'Tasks & Deadlines' },
  { source: 'INTERVIEW_DATE', label: 'Upcoming Interviews' },
  { source: 'PROJECT_DEADLINE', label: 'Project Deadlines' },
  { source: 'JOB_FOLLOWUP', label: 'Job Follow-ups' },
  { source: 'READING_GOAL', label: 'Reading Goals' },
];

export function NotificationSettingsPanel() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [testing, setTesting] = useState(false);

  const [vapidConfigured, setVapidConfigured] = useState(false);
  const [notifPush, setNotifPush] = useState(false);
  const [timezone, setTimezone] = useState(
    Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  );
  const [quietHoursStart, setQuietHoursStart] = useState('');
  const [quietHoursEnd, setQuietHoursEnd] = useState('');
  const [subscriptions, setSubscriptions] = useState<PushSubItem[]>([]);
  const [preferences, setPreferences] = useState<Record<string, PreferenceItem>>({});
  const [permission, setPermission] = useState<string>(
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );

  const loadSettings = async () => {
    try {
      const res = await api.get('/notifications/settings');
      const data = res.data?.data;
      setVapidConfigured(Boolean(data?.vapid?.configured));
      setNotifPush(Boolean(data?.profile?.notifPush));
      if (data?.profile?.timezone) setTimezone(data.profile.timezone);
      setQuietHoursStart(data?.profile?.quietHoursStart || '');
      setQuietHoursEnd(data?.profile?.quietHoursEnd || '');
      setSubscriptions(data?.subscriptions || []);

      const prefMap: Record<string, PreferenceItem> = {};
      for (const s of DEFAULT_SOURCES) {
        prefMap[s.source] = {
          source: s.source,
          inAppEnabled: true,
          pushEnabled: true,
          telegramEnabled: true,
          emailEnabled: false,
        };
      }
      for (const p of data?.preferences || []) {
        prefMap[p.source] = p;
      }
      setPreferences(prefMap);
    } catch {
      toast.error('Failed to load notification settings');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    api.get('/notifications/settings')
      .then((res) => {
        if (!active) return;
        const data = res.data?.data;
        setVapidConfigured(Boolean(data?.vapid?.configured));
        setNotifPush(Boolean(data?.profile?.notifPush));
        if (data?.profile?.timezone) setTimezone(data.profile.timezone);
        setQuietHoursStart(data?.profile?.quietHoursStart || '');
        setQuietHoursEnd(data?.profile?.quietHoursEnd || '');
        setSubscriptions(data?.subscriptions || []);

        const prefMap: Record<string, PreferenceItem> = {};
        for (const s of DEFAULT_SOURCES) {
          prefMap[s.source] = {
            source: s.source,
            inAppEnabled: true,
            pushEnabled: true,
            telegramEnabled: true,
            emailEnabled: false,
          };
        }
        for (const p of data?.preferences || []) {
          prefMap[p.source] = p;
        }
        setPreferences(prefMap);
      })
      .catch(() => {
        if (active) toast.error('Failed to load notification settings');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleEnablePush = async () => {
    setPushBusy(true);
    try {
      const result = await subscribeBrowserToPush();
      setPermission(result.permission);
      if (result.subscribed) {
        setNotifPush(true);
        toast.success('Web Push enabled for this device');
        await loadSettings();
      } else {
        toast.warning(result.reason || 'Push could not be enabled');
      }
    } catch {
      toast.error('Failed to subscribe to Web Push');
    } finally {
      setPushBusy(false);
    }
  };

  const handleDisablePush = async () => {
    setPushBusy(true);
    try {
      await unsubscribeBrowserFromPush();
      await api.patch('/notifications/settings', { notifPush: false });
      setNotifPush(false);
      toast.success('Push disabled on this browser');
      await loadSettings();
    } catch {
      toast.error('Failed to disable Web Push');
    } finally {
      setPushBusy(false);
    }
  };

  const handleRemoveSub = async (id: string) => {
    try {
      await api.delete(`/notifications/push/subscriptions/${id}`);
      setSubscriptions((prev) => prev.filter((s) => s.id !== id));
      toast.success('Device subscription removed');
    } catch {
      toast.error('Failed to remove device');
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await api.patch('/notifications/settings', {
        timezone,
        quietHoursStart: quietHoursStart || null,
        quietHoursEnd: quietHoursEnd || null,
        notifPush,
        preferences: Object.values(preferences),
      });
      toast.success('Notification preferences saved');
    } catch (err: unknown) {
      const maybeErr = err as { response?: { data?: { message?: string } } };
      toast.error(maybeErr?.response?.data?.message || 'Failed to save preferences');
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    try {
      await api.post('/notifications/test');
      toast.success('Test notification dispatched');
    } catch {
      toast.error('Failed to dispatch test notification');
    } finally {
      setTesting(false);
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
      {/* Web Push & Browser Permission */}
      <div className="bg-card border border-border p-5 rounded-xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-semibold text-foreground text-sm flex items-center gap-2">
              <Bell className="w-4 h-4 text-primary" />
              Web Push & In-App Notifications
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Browser permission: <strong className="text-foreground">{permission}</strong> · VAPID:{' '}
              <strong className="text-foreground">{vapidConfigured ? 'Configured' : 'Not configured'}</strong>
            </p>
          </div>
          <Button type="button" size="sm" variant="outline" onClick={handleTest} disabled={testing} className="gap-1.5 text-xs">
            {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            Test Notification
          </Button>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            onClick={handleEnablePush}
            disabled={pushBusy || !isWebPushSupported()}
            className="gap-1.5 text-xs"
          >
            {pushBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Smartphone className="w-3.5 h-3.5" />}
            Enable Push on This Device
          </Button>
          {notifPush && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleDisablePush}
              disabled={pushBusy}
              className="text-xs"
            >
              Disable Push on This Browser
            </Button>
          )}
        </div>

        <div className="rounded-lg bg-secondary/40 border border-border p-3 flex items-start gap-2 text-[11px] text-muted-foreground">
          <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-primary" />
          <span>
            Web Push sends generic non-sensitive alerts only. On iOS, Web Push requires iOS 16.4+ and opening DevOS from your Home Screen. In-app reminders remain active even if push is disabled.
          </span>
        </div>

        {subscriptions.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-border">
            <p className="text-xs font-semibold text-foreground">Subscribed Devices ({subscriptions.length})</p>
            <div className="space-y-2">
              {subscriptions.map((sub) => (
                <div key={sub.id} className="flex items-center justify-between p-2.5 rounded-lg bg-secondary/30 border border-border text-xs">
                  <div>
                    <p className="font-medium text-foreground">{sub.deviceLabel || 'Browser Device'}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {sub.isActive ? 'Active' : 'Inactive'} · Added {new Date(sub.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => handleRemoveSub(sub.id)}
                    className="h-7 px-2 text-destructive hover:text-destructive"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Timezone & Quiet Hours */}
      <div className="bg-card border border-border p-5 rounded-xl space-y-4">
        <h3 className="font-semibold text-foreground text-sm">Timezone & Quiet Hours</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="space-y-1">
            <label className="text-muted-foreground">Timezone (IANA)</label>
            <Input
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              placeholder="Asia/Kolkata"
            />
          </div>
          <div className="space-y-1">
            <label className="text-muted-foreground">Quiet Hours Start</label>
            <Input
              type="time"
              value={quietHoursStart}
              onChange={(e) => setQuietHoursStart(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <label className="text-muted-foreground">Quiet Hours End</label>
            <Input
              type="time"
              value={quietHoursEnd}
              onChange={(e) => setQuietHoursEnd(e.target.value)}
            />
          </div>
        </div>

        {/* Source Matrix */}
        <div className="space-y-2 pt-2 border-t border-border">
          <p className="text-xs font-semibold text-foreground">Channel Preferences</p>
          <div className="space-y-2">
            {DEFAULT_SOURCES.map(({ source, label }) => {
              const pref = preferences[source] || {
                source,
                inAppEnabled: true,
                pushEnabled: true,
                telegramEnabled: true,
                emailEnabled: false,
              };
              const toggle = (field: 'inAppEnabled' | 'pushEnabled' | 'telegramEnabled') => {
                setPreferences((prev) => ({
                  ...prev,
                  [source]: { ...pref, [field]: !pref[field] },
                }));
              };

              return (
                <div key={source} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-lg bg-secondary/20 border border-border text-xs">
                  <span className="font-medium text-foreground">{label}</span>
                  <div className="flex items-center gap-4 text-[11px] text-muted-foreground">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input type="checkbox" checked={pref.inAppEnabled} onChange={() => toggle('inAppEnabled')} />
                      In-App
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input type="checkbox" checked={pref.pushEnabled} onChange={() => toggle('pushEnabled')} />
                      Push
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input type="checkbox" checked={pref.telegramEnabled} onChange={() => toggle('telegramEnabled')} />
                      Telegram
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex justify-end pt-2 border-t border-border">
          <Button type="button" onClick={handleSave} disabled={saving} className="gap-1.5 text-xs">
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Save Notification Preferences
          </Button>
        </div>
      </div>
    </div>
  );
}
