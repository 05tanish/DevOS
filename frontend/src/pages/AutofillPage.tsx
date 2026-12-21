import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FileText,
  KeyRound,
  Loader2,
  RefreshCw,
  Save,
  Shield,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { api, getAxiosErrorMessage } from '../lib/api';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Progress } from '../components/ui/progress';
import { ProfileSectionsEditor } from '../components/autofill/ProfileSectionsEditor';
import { AnswersVaultPanel } from '../components/autofill/AnswersVaultPanel';
import { DocumentsVaultPanel } from '../components/autofill/DocumentsVaultPanel';
import { SecurityPrivacyPanel } from '../components/autofill/SecurityPrivacyPanel';
import {
  EMPTY_APPLICATION_PROFILE,
  type ApplicationAnswer,
  type ApplicationProfilePayload,
  type ApplicationProfileResponse,
  type AutofillAuditEvent,
  type AutofillDocument,
  type AutofillFieldMapping,
  type AutofillSitePolicy,
} from '../types/autofill';

type ActiveTab = 'profile' | 'answers' | 'documents' | 'security';

export function AutofillPage() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('profile');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);

  const [profile, setProfile] = useState<ApplicationProfilePayload>(EMPTY_APPLICATION_PROFILE);
  const [version, setVersion] = useState(0);
  const [completeness, setCompleteness] = useState(0);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);

  const [answers, setAnswers] = useState<ApplicationAnswer[]>([]);
  const [documents, setDocuments] = useState<AutofillDocument[]>([]);
  const [mappings, setMappings] = useState<AutofillFieldMapping[]>([]);
  const [sitePolicies, setSitePolicies] = useState<AutofillSitePolicy[]>([]);
  const [auditEvents, setAuditEvents] = useState<AutofillAuditEvent[]>([]);

  const loadAll = useCallback(async () => {
    try {
      const [profRes, ansRes, docRes, mapRes, polRes, auditRes] = await Promise.all([
        api.get('/autofill/profile'),
        api.get('/autofill/answers'),
        api.get('/autofill/documents'),
        api.get('/autofill/mappings'),
        api.get('/autofill/site-policies'),
        api.get('/autofill/audit'),
      ]);

      const pData: ApplicationProfileResponse = profRes.data?.data;
      if (pData) {
        setProfile(pData.profile);
        setVersion(pData.version);
        setCompleteness(pData.completeness);
        setLastSyncedAt(pData.lastSyncedAt);
      }
      setAnswers(ansRes.data?.data || []);
      setDocuments(docRes.data?.data || []);
      setMappings(mapRes.data?.data || []);
      setSitePolicies(polRes.data?.data || []);
      setAuditEvents(auditRes.data?.data || []);
      setDirty(false);
    } catch (err) {
      toast.error(getAxiosErrorMessage(err, 'Failed to load Autofill Assistant workspace'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // This is an async initial read; loadAll updates React state after the network requests settle.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadAll();
  }, [loadAll]);

  const handleSaveProfile = async () => {
    setSaving(true);
    try {
      const res = await api.put('/autofill/profile', {
        profile,
        ...(version > 0 ? { expectedVersion: version } : {}),
      });
      const updated: ApplicationProfileResponse = res.data?.data;
      if (updated) {
        setProfile(updated.profile);
        setVersion(updated.version);
        setCompleteness(updated.completeness);
      }
      setDirty(false);
      toast.success(`Application profile saved (v${updated?.version || version + 1})`);
      const auditRes = await api.get('/autofill/audit');
      setAuditEvents(auditRes.data?.data || []);
    } catch (err) {
      toast.error(getAxiosErrorMessage(err, 'Failed to save application profile'));
    } finally {
      setSaving(false);
    }
  };

  const handleImportFromDevOS = async () => {
    setImporting(true);
    try {
      const res = await api.post('/autofill/profile/import-devos');
      const updated: ApplicationProfileResponse = res.data?.data;
      if (updated) {
        setProfile(updated.profile);
        setVersion(updated.version);
        setCompleteness(updated.completeness);
      }
      setDirty(false);
      toast.success('Merged missing fields from your DevOS profile & projects');
    } catch (err) {
      toast.error(getAxiosErrorMessage(err, 'Failed to sync from DevOS profile'));
    } finally {
      setImporting(false);
    }
  };

  const refreshSecondary = async () => {
    const [ansRes, docRes, mapRes, polRes, auditRes] = await Promise.all([
      api.get('/autofill/answers'),
      api.get('/autofill/documents'),
      api.get('/autofill/mappings'),
      api.get('/autofill/site-policies'),
      api.get('/autofill/audit'),
    ]);
    setAnswers(ansRes.data?.data || []);
    setDocuments(docRes.data?.data || []);
    setMappings(mapRes.data?.data || []);
    setSitePolicies(polRes.data?.data || []);
    setAuditEvents(auditRes.data?.data || []);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-xs text-muted-foreground gap-2">
        <Loader2 className="w-4 h-4 animate-spin" /> Loading encrypted application profile…
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="rounded-xl border border-border bg-card p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold text-foreground tracking-tight">
                Job Application Autofill Assistant
              </h2>
              <Badge variant="outline" className="font-mono text-[11px]">
                v{version}
              </Badge>
              {dirty && (
                <Badge className="text-[10px] bg-amber-500/15 text-amber-400 border-amber-500/30">
                  Unsaved edits
                </Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground max-w-2xl">
              Maintain one AES-256-GCM encrypted application profile, verified answers, and resume versions synced to your Chrome extension—always reviewed before filling.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/settings?tab=extension"
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-border bg-background text-xs font-medium text-foreground hover:bg-secondary transition-colors"
            >
              <KeyRound className="w-3.5 h-3.5" /> Extension Token
            </Link>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleImportFromDevOS}
              disabled={importing}
            >
              {importing ? (
                <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
              )}
              Sync from DevOS
            </Button>
            {activeTab === 'profile' && (
              <Button type="button" size="sm" onClick={handleSaveProfile} disabled={saving}>
                {saving ? (
                  <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5 mr-1.5" />
                )}
                Save Profile
              </Button>
            )}
          </div>
        </div>

        {/* Profile Completeness & Status */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-border/70">
          <div className="space-y-1.5 md:col-span-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">Profile Completeness</span>
              <span className="font-mono font-semibold text-foreground">{completeness}%</span>
            </div>
            <Progress value={completeness} className="h-2" />
          </div>
          <div className="flex items-center justify-between md:justify-end gap-4 text-xs text-muted-foreground">
            <span>{answers.filter((a) => a.isApproved).length} approved Q&As</span>
            <span>{documents.length} vault docs</span>
            <span>
              {lastSyncedAt
                ? `Synced ${new Date(lastSyncedAt).toLocaleDateString()}`
                : 'Not yet synced'}
            </span>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-1.5 pt-1">
          {(
            [
              { id: 'profile', label: 'Application Profile', icon: UserCheck },
              { id: 'answers', label: `Answers & AI (${answers.length})`, icon: Sparkles },
              { id: 'documents', label: `Resumes & Docs (${documents.length})`, icon: FileText },
              { id: 'security', label: 'Privacy & Mappings', icon: Shield },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                activeTab === id
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-secondary/50 text-muted-foreground hover:text-foreground hover:bg-secondary'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Tab Content */}
      {activeTab === 'profile' && (
        <div className="space-y-4">
          <ProfileSectionsEditor
            profile={profile}
            onChange={(next) => {
              setProfile(next);
              setDirty(true);
            }}
          />
          <div className="flex justify-end pb-6">
            <Button type="button" onClick={handleSaveProfile} disabled={saving}>
              {saving ? (
                <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
              ) : (
                <Save className="w-4 h-4 mr-1.5" />
              )}
              Save Application Profile
            </Button>
          </div>
        </div>
      )}

      {activeTab === 'answers' && (
        <AnswersVaultPanel answers={answers} onRefresh={refreshSecondary} />
      )}

      {activeTab === 'documents' && (
        <DocumentsVaultPanel documents={documents} onRefresh={refreshSecondary} />
      )}

      {activeTab === 'security' && (
        <SecurityPrivacyPanel
          mappings={mappings}
          sitePolicies={sitePolicies}
          auditEvents={auditEvents}
          onRefresh={refreshSecondary}
          onAllDeleted={loadAll}
        />
      )}
    </div>
  );
}

export default AutofillPage;
