import { useState } from 'react';
import { Download, Globe, ShieldAlert, ShieldCheck, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { api, getAxiosErrorMessage } from '../../lib/api';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Badge } from '../ui/badge';
import type {
  AutofillAuditEvent,
  AutofillFieldMapping,
  AutofillSiteMode,
  AutofillSitePolicy,
} from '../../types/autofill';

interface Props {
  mappings: AutofillFieldMapping[];
  sitePolicies: AutofillSitePolicy[];
  auditEvents: AutofillAuditEvent[];
  onRefresh: () => Promise<void>;
  onAllDeleted: () => Promise<void>;
}

export function SecurityPrivacyPanel({
  mappings,
  sitePolicies,
  auditEvents,
  onRefresh,
  onAllDeleted,
}: Props) {
  const [domainInput, setDomainInput] = useState('');
  const [modeInput, setModeInput] = useState<AutofillSiteMode>('ALLOW');
  const [confirmDeleteText, setConfirmDeleteText] = useState('');
  const [deletingAll, setDeletingAll] = useState(false);

  const handleAddSitePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!domainInput.trim()) return;
    try {
      await api.post('/autofill/site-policies', {
        domain: domainInput.trim(),
        mode: modeInput,
      });
      setDomainInput('');
      toast.success('Website access rule saved');
      await onRefresh();
    } catch (err) {
      toast.error(getAxiosErrorMessage(err, 'Failed to save website rule'));
    }
  };

  const handleDeletePolicy = async (id: string) => {
    try {
      await api.delete(`/autofill/site-policies/${id}`);
      toast.success('Website rule removed');
      await onRefresh();
    } catch (err) {
      toast.error(getAxiosErrorMessage(err, 'Failed to remove website rule'));
    }
  };

  const handleDeleteMapping = async (id: string) => {
    try {
      await api.delete(`/autofill/mappings/${id}`);
      toast.success('Saved field mapping removed');
      await onRefresh();
    } catch (err) {
      toast.error(getAxiosErrorMessage(err, 'Failed to remove field mapping'));
    }
  };

  const handleExportProfile = async () => {
    try {
      const res = await api.get('/autofill/export');
      const jsonStr = JSON.stringify(res.data?.data ?? res.data, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `devos-autofill-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success('Autofill profile exported');
      await onRefresh();
    } catch (err) {
      toast.error(getAxiosErrorMessage(err, 'Failed to export autofill data'));
    }
  };

  const handleDeleteAll = async () => {
    if (confirmDeleteText.trim() !== 'DELETE AUTOFILL') {
      toast.error('Type DELETE AUTOFILL to confirm permanent erasure.');
      return;
    }
    setDeletingAll(true);
    try {
      await api.delete('/autofill/all');
      setConfirmDeleteText('');
      toast.success('All autofill profile data and encrypted documents erased');
      await onAllDeleted();
    } catch (err) {
      toast.error(getAxiosErrorMessage(err, 'Failed to delete autofill data'));
    } finally {
      setDeletingAll(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Website Access Controls */}
      <section className="rounded-xl border border-border bg-card p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Globe className="w-4 h-4 text-primary" />
          <div>
            <h3 className="text-sm font-semibold text-foreground">Explicit Website Access Controls</h3>
            <p className="text-xs text-muted-foreground">
              Control which career portals can request profile syncing from your DevOS extension. Blocked sites receive zero profile data.
            </p>
          </div>
        </div>

        <form onSubmit={handleAddSitePolicy} className="flex flex-wrap gap-2">
          <Input
            value={domainInput}
            onChange={(e) => setDomainInput(e.target.value)}
            placeholder="boards.greenhouse.io or jobs.lever.co"
            className="flex-1 min-w-[220px] bg-background/80 h-9 text-sm font-mono"
          />
          <select
            value={modeInput}
            onChange={(e) => setModeInput(e.target.value as AutofillSiteMode)}
            className="h-9 rounded-md border border-input bg-background/80 px-3 text-sm text-foreground"
          >
            <option value="ALLOW">Allow (Review before fill)</option>
            <option value="ASK_ALWAYS">Ask Every Time</option>
            <option value="BLOCK">Block Completely</option>
          </select>
          <Button type="submit" size="sm">
            Save Site Rule
          </Button>
        </form>

        {sitePolicies.length > 0 && (
          <div className="divide-y divide-border rounded-lg border border-border">
            {sitePolicies.map((pol) => (
              <div key={pol.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono text-foreground truncate">{pol.domain}</span>
                  <Badge
                    variant={pol.mode === 'BLOCK' ? 'destructive' : 'secondary'}
                    className="text-[10px]"
                  >
                    {pol.mode}
                  </Badge>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeletePolicy(pol.id)}
                  className="text-destructive hover:underline"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Learned Field Mappings */}
      <section className="rounded-xl border border-border bg-card p-5 space-y-3">
        <div>
          <h3 className="text-sm font-semibold text-foreground">
            Saved Field Mapping Overrides ({mappings.length})
          </h3>
          <p className="text-xs text-muted-foreground">
            Portal-specific field corrections you confirmed in the Chrome extension.
          </p>
        </div>
        {mappings.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            No custom mappings saved yet. When you correct an uncertain field in the extension, save it to remember for next time.
          </p>
        ) : (
          <div className="divide-y divide-border rounded-lg border border-border">
            {mappings.map((m) => (
              <div key={m.id} className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-muted-foreground">{m.domain}</span>
                    <span className="text-foreground font-medium">"{m.rawLabel}"</span>
                    <span className="text-muted-foreground">→</span>
                    <Badge variant="outline" className="font-mono text-[10px]">
                      {m.targetPath}
                    </Badge>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteMapping(m.id)}
                  className="text-destructive hover:underline"
                >
                  Delete
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Audit Trail */}
      <section className="rounded-xl border border-border bg-card p-5 space-y-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <h3 className="text-sm font-semibold text-foreground">Autofill Audit History</h3>
        </div>
        {auditEvents.length === 0 ? (
          <p className="text-xs text-muted-foreground">No autofill audit events recorded yet.</p>
        ) : (
          <div className="max-h-56 overflow-y-auto divide-y divide-border rounded-lg border border-border">
            {auditEvents.map((ev) => (
              <div key={ev.id} className="px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-foreground">{ev.action}</span>
                  {ev.metadata && (
                    <span className="text-muted-foreground font-mono text-[11px]">
                      {JSON.stringify(ev.metadata)}
                    </span>
                  )}
                </div>
                <span className="text-muted-foreground text-[11px]">
                  {new Date(ev.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Export & Permanent Erasure */}
      <section className="rounded-xl border border-destructive/40 bg-card p-5 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-destructive" />
          <div>
            <h3 className="text-sm font-semibold text-foreground">Data Portability & Erasure</h3>
            <p className="text-xs text-muted-foreground">
              Export your complete decrypted profile or permanently wipe all stored autofill records and encrypted documents.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button type="button" variant="outline" size="sm" onClick={handleExportProfile}>
            <Download className="w-3.5 h-3.5 mr-1.5" /> Export JSON Backup
          </Button>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={confirmDeleteText}
              onChange={(e) => setConfirmDeleteText(e.target.value)}
              placeholder='Type DELETE AUTOFILL'
              className="w-48 h-9 text-xs font-mono bg-background/80"
            />
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={deletingAll}
              onClick={handleDeleteAll}
            >
              <Trash2 className="w-3.5 h-3.5 mr-1.5" />
              Erase All Autofill Data
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
