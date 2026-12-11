import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRightLeft,
  ArrowUpDown,
  Briefcase,
  Calendar,
  CheckCircle2,
  Edit2,
  ExternalLink,
  Eye,
  FileText,
  Globe,
  Loader2,
  Mail,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { api } from '../lib/api';
import type { EmailEnquiry, EmailEnquiryStatus } from '../types';
import {
  EMAIL_ENQUIRY_STATUSES,
  EMAIL_ENQUIRY_STATUS_LABELS,
} from '../lib/constants';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Badge } from '../components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../components/ui/dialog';
import {
  JobFormDialog,
  type JobFormContactItem,
  type JobFormResumeItem,
  type JobFormSubmitPayload,
} from '../components/jobs/JobFormDialog';
import { cn } from '../lib/utils';
import { toast } from 'sonner';
import {
  MobileAmbientBanner,
  MobileMetricStrip,
  MobileSegmentedRail,
} from '../components/mobile/LivingPrimitives';

const STATUS_BADGE_STYLES: Record<EmailEnquiryStatus, string> = {
  SENT: 'bg-sky-500/10 text-sky-400 border-sky-500/25',
  REPLIED: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25',
  FOLLOW_UP_REQUIRED: 'bg-amber-500/10 text-amber-400 border-amber-500/25',
  NO_RESPONSE: 'bg-zinc-500/10 text-zinc-400 border-zinc-500/25',
  REJECTED: 'bg-rose-500/10 text-rose-400 border-rose-500/25',
  CONVERTED_TO_APPLICATION: 'bg-violet-500/10 text-violet-400 border-violet-500/25',
};

function isOverdueFollowUp(enquiry: EmailEnquiry): boolean {
  if (!enquiry.followUpDate) return false;
  if (enquiry.status === 'REJECTED' || enquiry.status === 'CONVERTED_TO_APPLICATION') {
    return false;
  }
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(enquiry.followUpDate);
  return due < today;
}

function formatDateInput(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().split('T')[0];
}

function formatDisplayDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function normalizeWebsiteUrl(raw?: string | null): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function getErrorMessage(err: unknown, fallback: string): string {
  if (typeof err === 'object' && err !== null && 'response' in err) {
    const msg = (err as { response?: { data?: { message?: unknown } } }).response?.data?.message;
    if (typeof msg === 'string' && msg.trim()) return msg;
  }
  return fallback;
}

export function EmailEnquiriesPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [enquiries, setEnquiries] = useState<EmailEnquiry[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters & sorting
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<EmailEnquiryStatus | 'ALL'>('ALL');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'dateSent' | 'followUpDate' | 'companyName'>('dateSent');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  // Create/Edit Enquiry Modal (strictly 9 fields)
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingEnquiry, setEditingEnquiry] = useState<EmailEnquiry | null>(null);
  const [saving, setSaving] = useState(false);

  const [companyName, setCompanyName] = useState('');
  const [companyWebsite, setCompanyWebsite] = useState('');
  const [hrEmail, setHrEmail] = useState('');
  const [dateSent, setDateSent] = useState('');
  const [resumeAttached, setResumeAttached] = useState(false);
  const [resumeVersion, setResumeVersion] = useState('');
  const [status, setStatus] = useState<EmailEnquiryStatus>('SENT');
  const [followUpDate, setFollowUpDate] = useState('');
  const [notes, setNotes] = useState('');

  // Detail modal
  const [detailEnquiry, setDetailEnquiry] = useState<EmailEnquiry | null>(null);

  // Convert-to-Job modal (reuses existing Job Application creation dialog)
  const [convertingEnquiry, setConvertingEnquiry] = useState<EmailEnquiry | null>(null);
  const [contacts, setContacts] = useState<JobFormContactItem[]>([]);
  const [resumes, setResumes] = useState<JobFormResumeItem[]>([]);

  const fetchEnquiries = useCallback(async () => {
    try {
      const res = await api.get('/email-enquiries', { params: { limit: 200 } });
      const list: EmailEnquiry[] = res.data?.data?.enquiries || [];
      setEnquiries(list);
      setDetailEnquiry((prev) => (prev ? list.find((e) => e.id === prev.id) || null : null));
    } catch {
      toast.error('Failed to fetch email enquiries');
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      api.get('/email-enquiries', { params: { limit: 200 } })
        .then((res) => {
          if (!active) return;
          setEnquiries(res.data?.data?.enquiries || []);
        })
        .catch(() => {
          if (active) toast.error('Failed to fetch email enquiries');
        }),
      api.get('/jobs/resumes').then((r) => { if (active) setResumes(r.data?.data || []); }).catch(() => {}),
      api.get('/contacts').then((r) => { if (active) setContacts(r.data?.data || []); }).catch(() => {}),
    ]).finally(() => {
      if (active) setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const queryEnquiryId = searchParams.get('enquiryId');
  const activeDetailEnquiry = useMemo(() => {
    if (detailEnquiry) return detailEnquiry;
    if (queryEnquiryId) {
      return enquiries.find((e) => e.id === queryEnquiryId) || null;
    }
    return null;
  }, [detailEnquiry, queryEnquiryId, enquiries]);

  const summary = useMemo(() => {
    let repliesReceived = 0;
    let followUpsRequired = 0;
    let overdueCount = 0;
    for (const e of enquiries) {
      if (e.status === 'REPLIED') repliesReceived += 1;
      if (e.status === 'FOLLOW_UP_REQUIRED') followUpsRequired += 1;
      if (isOverdueFollowUp(e)) overdueCount += 1;
    }
    return {
      total: enquiries.length,
      repliesReceived,
      followUpsRequired,
      overdueCount,
    };
  }, [enquiries]);

  const filteredEnquiries = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = enquiries.filter((e) => {
      if (statusFilter !== 'ALL' && e.status !== statusFilter) return false;
      if (overdueOnly && !isOverdueFollowUp(e)) return false;
      if (!q) return true;
      return (
        e.companyName.toLowerCase().includes(q) ||
        e.hrEmail.toLowerCase().includes(q) ||
        (e.resumeVersion && e.resumeVersion.toLowerCase().includes(q)) ||
        (e.notes && e.notes.toLowerCase().includes(q))
      );
    });

    return [...list].sort((a, b) => {
      let cmp: number;
      if (sortBy === 'companyName') {
        cmp = a.companyName.localeCompare(b.companyName);
      } else if (sortBy === 'followUpDate') {
        const aTime = a.followUpDate ? new Date(a.followUpDate).getTime() : Number.MAX_SAFE_INTEGER;
        const bTime = b.followUpDate ? new Date(b.followUpDate).getTime() : Number.MAX_SAFE_INTEGER;
        cmp = aTime - bTime;
      } else {
        cmp = new Date(a.dateSent).getTime() - new Date(b.dateSent).getTime();
      }
      return sortOrder === 'asc' ? cmp : -cmp;
    });
  }, [enquiries, search, statusFilter, overdueOnly, sortBy, sortOrder]);

  const openCreateModal = () => {
    setEditingEnquiry(null);
    setCompanyName('');
    setCompanyWebsite('');
    setHrEmail('');
    setDateSent(new Date().toISOString().split('T')[0]);
    setResumeAttached(false);
    setResumeVersion('');
    setStatus('SENT');
    setFollowUpDate('');
    setNotes('');
    setIsFormOpen(true);
  };

  const openEditModal = (enquiry: EmailEnquiry) => {
    setEditingEnquiry(enquiry);
    setCompanyName(enquiry.companyName);
    setCompanyWebsite(enquiry.companyWebsite || '');
    setHrEmail(enquiry.hrEmail);
    setDateSent(formatDateInput(enquiry.dateSent) || new Date().toISOString().split('T')[0]);
    setResumeAttached(Boolean(enquiry.resumeAttached));
    setResumeVersion(enquiry.resumeVersion || '');
    setStatus(enquiry.status);
    setFollowUpDate(formatDateInput(enquiry.followUpDate));
    setNotes(enquiry.notes || '');
    setIsFormOpen(true);
  };

  const handleSaveEnquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyName.trim()) return toast.error('Company name is required');
    if (!hrEmail.trim()) return toast.error('HR / Recipient email is required');

    const normalizedWebsite = normalizeWebsiteUrl(companyWebsite);
    const payload = {
      companyName: companyName.trim(),
      companyWebsite: normalizedWebsite || null,
      hrEmail: hrEmail.trim(),
      dateSent: new Date(dateSent).toISOString(),
      resumeAttached,
      resumeVersion: resumeVersion.trim() || null,
      status,
      followUpDate: followUpDate ? new Date(followUpDate).toISOString() : null,
      notes: notes.trim() || null,
    };

    setSaving(true);
    try {
      if (editingEnquiry) {
        await api.patch(`/email-enquiries/${editingEnquiry.id}`, payload);
        toast.success('Email enquiry updated');
      } else {
        await api.post('/email-enquiries', payload);
        toast.success('Email enquiry logged');
      }
      setIsFormOpen(false);
      await fetchEnquiries();
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to save email enquiry'));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteEnquiry = async (enquiry: EmailEnquiry) => {
    if (!confirm(`Delete email enquiry for "${enquiry.companyName}"?`)) return;
    try {
      await api.delete(`/email-enquiries/${enquiry.id}`);
      toast.success('Email enquiry deleted');
      if (detailEnquiry?.id === enquiry.id) setDetailEnquiry(null);
      await fetchEnquiries();
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to delete email enquiry'));
    }
  };

  const handleStartConversion = (enquiry: EmailEnquiry) => {
    if (enquiry.convertedJobId || enquiry.status === 'CONVERTED_TO_APPLICATION') {
      toast.info('This enquiry has already been converted to a job application.');
      return;
    }
    setDetailEnquiry(null);
    setConvertingEnquiry(enquiry);
  };

  const handleConvertSubmit = async (payload: JobFormSubmitPayload) => {
    if (!convertingEnquiry) return;
    try {
      const res = await api.post(`/email-enquiries/${convertingEnquiry.id}/convert`, payload);
      const createdJobId = res.data?.data?.job?.id;
      toast.success('Converted to Job Application', {
        action: createdJobId
          ? {
              label: 'View Application',
              onClick: () => navigate(`/jobs?highlightJobId=${createdJobId}`),
            }
          : undefined,
      });
      setConvertingEnquiry(null);
      await fetchEnquiries();
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to convert enquiry'));
    }
  };

  const closeDetailModal = () => {
    setDetailEnquiry(null);
    if (searchParams.has('enquiryId')) {
      const next = new URLSearchParams(searchParams);
      next.delete('enquiryId');
      setSearchParams(next, { replace: true });
    }
  };

  const convertInitialValues = useMemo(() => {
    if (!convertingEnquiry) return null;
    return {
      company: convertingEnquiry.companyName,
      jobUrl: convertingEnquiry.companyWebsite || '',
      status: 'APPLIED' as const,
      appliedDate: new Date().toISOString().split('T')[0],
    };
  }, [convertingEnquiry]);

  return (
    <div className="space-y-6">
      {/* ── MOBILE LIVING OS ENQUIRIES HEADER & CONTROLS (<768px) ──── */}
      <div className="md:hidden space-y-4">
        <div className="flex items-center justify-between gap-2">
          <Link
            to="/jobs"
            className="min-h-[40px] px-3 rounded-full bg-[#151619] border border-white/[0.08] text-xs font-medium text-[#C7C4BC] inline-flex items-center gap-1.5"
          >
            <Briefcase className="w-3.5 h-3.5 text-[#E4A84B]" />
            <span>Job Pipeline</span>
          </Link>
          <Button
            type="button"
            onClick={openCreateModal}
            className="min-h-[42px] px-4 rounded-full bg-[#E4A84B] text-[#0E0F11] hover:bg-[#E4A84B]/90 text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5 mr-1.5" /> Log Enquiry
          </Button>
        </div>

        <MobileMetricStrip
          items={[
            { label: 'Enquiries', value: summary.total, tone: 'default' },
            { label: 'Replied', value: summary.repliesReceived, tone: 'emerald' },
            { label: 'Follow-ups', value: summary.followUpsRequired, tone: summary.followUpsRequired > 0 ? 'amber' : 'default' },
          ]}
        />

        {summary.overdueCount > 0 && (
          <MobileAmbientBanner
            title="Follow-ups Overdue"
            message={`${summary.overdueCount} company ${summary.overdueCount === 1 ? 'enquiry is' : 'enquiries are'} past the scheduled follow-up date.`}
            tone="rose"
            actionLabel={overdueOnly ? 'Show All' : 'Filter Overdue'}
            onAction={() => setOverdueOnly((v) => !v)}
          />
        )}

        <div className="space-y-2.5">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6D6C68]" />
            <Input
              placeholder="Search company, HR email, resume..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-10 min-h-[44px]"
            />
          </div>

          <MobileSegmentedRail
            ariaLabel="Filter email enquiries by status"
            value={statusFilter}
            onChange={(val) => setStatusFilter(val)}
            options={[
              { value: 'ALL', label: 'All', count: summary.total },
              ...EMAIL_ENQUIRY_STATUSES.map((st) => ({
                value: st,
                label: EMAIL_ENQUIRY_STATUS_LABELS[st],
              })),
            ]}
          />
        </div>
      </div>

      {/* Desktop Header */}
      <div className="hidden md:flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-foreground flex items-center gap-2">
            <Mail className="w-5 h-5 text-primary" />
            <span>Email Enquiries</span>
          </h2>
          <p className="text-sm text-muted-foreground mt-0.5">
            Track independent cold outreach to companies &amp; HR teams separately from job applications
          </p>
        </div>
        <div className="flex flex-wrap sm:flex-nowrap gap-2">
          <Button variant="outline" asChild className="flex-1 sm:flex-initial min-h-[44px] sm:min-h-0">
            <Link to="/jobs">
              <Briefcase className="w-4 h-4 mr-2" />
              Job Applications
            </Link>
          </Button>
          <Button
            onClick={openCreateModal}
            className="flex-1 sm:flex-initial min-h-[44px] sm:min-h-0 bg-primary text-primary-foreground"
          >
            <Plus className="w-4 h-4 mr-2" />
            Log Enquiry
          </Button>
        </div>
      </div>

      {/* Desktop Summary Stats */}
      <div className="hidden md:grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-card border border-border rounded-xl p-4">
          <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Total Enquiries</p>
          <p className="text-2xl font-bold text-foreground tabular-nums mt-1">{summary.total}</p>
        </div>
        <div className="bg-card border border-border rounded-xl p-4">
          <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Replies Received</p>
          <p className="text-2xl font-bold text-emerald-400 tabular-nums mt-1">{summary.repliesReceived}</p>
        </div>
        <div className="bg-card border border-border rounded-xl p-4">
          <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Follow-ups Required</p>
          <p className="text-2xl font-bold text-amber-400 tabular-nums mt-1">{summary.followUpsRequired}</p>
        </div>
        <button
          type="button"
          onClick={() => setOverdueOnly((v) => !v)}
          className={cn(
            'text-left bg-card border rounded-xl p-4 transition-colors',
            overdueOnly ? 'border-rose-500/60 bg-rose-500/5' : 'border-border hover:border-muted-foreground/40'
          )}
        >
          <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider flex items-center justify-between">
            <span>Overdue Follow-ups</span>
            {overdueOnly && <span className="text-[10px] text-rose-400 font-semibold">Filtered</span>}
          </p>
          <p className={cn('text-2xl font-bold tabular-nums mt-1', summary.overdueCount > 0 ? 'text-rose-400' : 'text-foreground')}>
            {summary.overdueCount}
          </p>
        </button>
      </div>

      {/* Desktop Search, Filters & Sorting */}
      <div className="hidden md:block bg-card border border-border rounded-xl p-4 space-y-3">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search company, HR email, resume version, notes..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 bg-secondary/30"
            />
          </div>

          <div className="flex flex-wrap sm:flex-nowrap gap-2">
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as EmailEnquiryStatus | 'ALL')}
              className="h-10 px-3 bg-secondary border border-border rounded-md text-xs sm:text-sm text-foreground focus:outline-none flex-1 sm:flex-initial"
            >
              <option value="ALL">All Statuses</option>
              {EMAIL_ENQUIRY_STATUSES.map((st) => (
                <option key={st} value={st}>{EMAIL_ENQUIRY_STATUS_LABELS[st]}</option>
              ))}
            </select>

            <select
              aria-label="Sort enquiries by"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'dateSent' | 'followUpDate' | 'companyName')}
              className="h-10 px-3 bg-secondary border border-border rounded-md text-xs sm:text-sm text-foreground focus:outline-none flex-1 sm:flex-initial"
            >
              <option value="dateSent">Sort: Date Sent</option>
              <option value="followUpDate">Sort: Follow-up Date</option>
              <option value="companyName">Sort: Company Name</option>
            </select>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setSortOrder((o) => (o === 'desc' ? 'asc' : 'desc'))}
              className="h-10 px-3 shrink-0"
              title="Toggle sort direction"
            >
              <ArrowUpDown className="w-4 h-4 mr-1.5" />
              {sortOrder === 'desc' ? 'Newest / Z-A' : 'Oldest / A-Z'}
            </Button>
          </div>
        </div>

        {/* Status Quick Pills */}
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => { setStatusFilter('ALL'); setOverdueOnly(false); }}
            className={cn(
              'px-2.5 py-1 rounded-full text-xs font-medium border transition-colors',
              statusFilter === 'ALL' && !overdueOnly
                ? 'bg-primary text-primary-foreground border-primary'
                : 'bg-secondary/40 text-muted-foreground border-border hover:text-foreground'
            )}
          >
            All ({summary.total})
          </button>
          {EMAIL_ENQUIRY_STATUSES.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={cn(
                'px-2.5 py-1 rounded-full text-xs font-medium border transition-colors',
                statusFilter === st
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-secondary/40 text-muted-foreground border-border hover:text-foreground'
              )}
            >
              {EMAIL_ENQUIRY_STATUS_LABELS[st]}
            </button>
          ))}
        </div>
      </div>

      {/* Content: Desktop Table & Mobile Card List */}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-8 h-8 text-primary animate-spin" />
        </div>
      ) : filteredEnquiries.length === 0 ? (
        <div className="bg-card border border-dashed border-border rounded-xl p-10 text-center space-y-3">
          <Mail className="w-10 h-10 text-muted-foreground mx-auto opacity-60" />
          <div className="space-y-1">
            <p className="text-sm font-semibold text-foreground">
              {enquiries.length === 0 ? 'No email enquiries logged yet' : 'No matching email enquiries'}
            </p>
            <p className="text-xs text-muted-foreground">
              {enquiries.length === 0
                ? 'Log your first cold email enquiry to an HR team or company.'
                : 'Try adjusting your search or status filter.'}
            </p>
          </div>
          {enquiries.length === 0 && (
            <Button onClick={openCreateModal} size="sm" className="bg-primary text-primary-foreground">
              <Plus className="w-4 h-4 mr-1.5" /> Log First Enquiry
            </Button>
          )}
        </div>
      ) : (
        <>
          {/* Desktop Table View */}
          <div className="hidden md:block bg-card border border-border rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-border bg-secondary/30 text-[11px] uppercase tracking-wider text-muted-foreground">
                    <th className="py-3 px-4 font-semibold">Company</th>
                    <th className="py-3 px-4 font-semibold">HR / Recipient</th>
                    <th className="py-3 px-4 font-semibold">Date Sent</th>
                    <th className="py-3 px-4 font-semibold">Resume Version</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 px-4 font-semibold">Follow-up Date</th>
                    <th className="py-3 px-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60 text-sm">
                  {filteredEnquiries.map((enquiry) => {
                    const overdue = isOverdueFollowUp(enquiry);
                    const isConverted =
                      Boolean(enquiry.convertedJobId) || enquiry.status === 'CONVERTED_TO_APPLICATION';

                    return (
                      <tr
                        key={enquiry.id}
                        className={cn(
                          'hover:bg-secondary/20 transition-colors',
                          overdue && 'bg-rose-500/[0.04]'
                        )}
                      >
                        <td className="py-3 px-4 align-top">
                          <div className="flex flex-col gap-0.5">
                            <button
                              type="button"
                              onClick={() => setDetailEnquiry(enquiry)}
                              className="font-semibold text-foreground hover:text-primary text-left transition-colors"
                            >
                              {enquiry.companyName}
                            </button>
                            {enquiry.companyWebsite && (
                              <a
                                href={enquiry.companyWebsite}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[11px] text-muted-foreground hover:text-primary inline-flex items-center gap-1 w-fit"
                              >
                                <Globe className="w-3 h-3" />
                                <span className="truncate max-w-[180px]">{enquiry.companyWebsite.replace(/^https?:\/\//, '')}</span>
                              </a>
                            )}
                          </div>
                        </td>

                        <td className="py-3 px-4 align-top">
                          <a
                            href={`mailto:${enquiry.hrEmail}`}
                            className="text-xs text-foreground hover:text-primary hover:underline break-all"
                          >
                            {enquiry.hrEmail}
                          </a>
                        </td>

                        <td className="py-3 px-4 align-top text-xs text-muted-foreground whitespace-nowrap">
                          {formatDisplayDate(enquiry.dateSent)}
                        </td>

                        <td className="py-3 px-4 align-top">
                          <div className="flex flex-col gap-1">
                            <span className="text-xs text-foreground">
                              {enquiry.resumeAttached ? (enquiry.resumeVersion || 'Attached') : 'No resume'}
                            </span>
                            <Badge
                              variant="outline"
                              className={cn(
                                'w-fit text-[10px] px-1.5 py-0',
                                enquiry.resumeAttached
                                  ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                                  : 'bg-secondary text-muted-foreground border-border'
                              )}
                            >
                              {enquiry.resumeAttached ? 'Resume: Yes' : 'Resume: No'}
                            </Badge>
                          </div>
                        </td>

                        <td className="py-3 px-4 align-top">
                          <Badge
                            variant="outline"
                            className={cn('text-[11px] font-medium whitespace-nowrap', STATUS_BADGE_STYLES[enquiry.status])}
                          >
                            {EMAIL_ENQUIRY_STATUS_LABELS[enquiry.status]}
                          </Badge>
                        </td>

                        <td className="py-3 px-4 align-top whitespace-nowrap">
                          {enquiry.followUpDate ? (
                            <div className="flex flex-col gap-1">
                              <span className={cn('text-xs', overdue ? 'text-rose-400 font-semibold' : 'text-muted-foreground')}>
                                {formatDisplayDate(enquiry.followUpDate)}
                              </span>
                              {overdue && (
                                <Badge variant="outline" className="w-fit text-[10px] px-1.5 py-0 bg-rose-500/15 text-rose-400 border-rose-500/30">
                                  <AlertCircle className="w-2.5 h-2.5 mr-1" />
                                  Overdue
                                </Badge>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </td>

                        <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1">
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => setDetailEnquiry(enquiry)}
                              title="View details & notes"
                              className="h-8 px-2"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </Button>
                            {isConverted && enquiry.convertedJobId ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => navigate(`/jobs?highlightJobId=${enquiry.convertedJobId}`)}
                                className="h-8 px-2.5 text-xs text-violet-400 border-violet-500/30 hover:bg-violet-500/10"
                                title="View linked Job Application"
                              >
                                <Briefcase className="w-3.5 h-3.5 mr-1" />
                                View App
                              </Button>
                            ) : (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={isConverted}
                                onClick={() => handleStartConversion(enquiry)}
                                className="h-8 px-2.5 text-xs text-primary border-primary/30 hover:bg-primary/10"
                                title="Convert to Job Application"
                              >
                                <ArrowRightLeft className="w-3.5 h-3.5 mr-1" />
                                Convert
                              </Button>
                            )}
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => openEditModal(enquiry)}
                              title="Edit enquiry"
                              className="h-8 px-2"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => handleDeleteEnquiry(enquiry)}
                              title="Delete enquiry"
                              className="h-8 px-2 text-muted-foreground hover:text-destructive"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile / PWA Hairline List View */}
          <div className="md:hidden os-surface rounded-2xl overflow-hidden os-hairline-list">
            {filteredEnquiries.map((enquiry) => {
              const overdue = isOverdueFollowUp(enquiry);
              const isConverted =
                Boolean(enquiry.convertedJobId) || enquiry.status === 'CONVERTED_TO_APPLICATION';

              return (
                <div
                  key={enquiry.id}
                  className={cn(
                    'p-3.5 space-y-2.5',
                    overdue && 'bg-rose-500/[0.04]'
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => setDetailEnquiry(enquiry)}
                        className="text-sm font-semibold text-[#F3F1EC] text-left truncate block"
                      >
                        {enquiry.companyName}
                      </button>
                      <a
                        href={`mailto:${enquiry.hrEmail}`}
                        className="text-xs text-[#8C8A84] hover:text-[#E4A84B] break-all block mt-0.5"
                      >
                        {enquiry.hrEmail}
                      </a>
                    </div>
                    <Badge
                      variant="outline"
                      className={cn('text-[10px] shrink-0', STATUS_BADGE_STYLES[enquiry.status])}
                    >
                      {EMAIL_ENQUIRY_STATUS_LABELS[enquiry.status]}
                    </Badge>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#9B9993]">
                    <span>Sent {formatDisplayDate(enquiry.dateSent)}</span>
                    <span>· Resume: {enquiry.resumeAttached ? (enquiry.resumeVersion || 'Yes') : 'No'}</span>
                    {enquiry.followUpDate && (
                      <span className={cn('inline-flex items-center gap-1', overdue ? 'text-rose-400 font-semibold' : 'text-[#9B9993]')}>
                        <Calendar className="w-3 h-3" />
                        {overdue ? 'Overdue: ' : 'Follow-up: '}
                        {formatDisplayDate(enquiry.followUpDate)}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    <button
                      type="button"
                      onClick={() => setDetailEnquiry(enquiry)}
                      className="min-h-[34px] px-3 rounded-full bg-white/[0.05] border border-white/[0.08] text-[11px] text-[#C7C4BC] inline-flex items-center gap-1"
                    >
                      <Eye className="w-3 h-3" /> Notes
                    </button>

                    {isConverted && enquiry.convertedJobId ? (
                      <button
                        type="button"
                        onClick={() => navigate(`/jobs?highlightJobId=${enquiry.convertedJobId}`)}
                        className="min-h-[34px] px-3 rounded-full bg-violet-500/12 border border-violet-400/30 text-[11px] font-medium text-violet-300 inline-flex items-center gap-1"
                      >
                        <Briefcase className="w-3 h-3" /> View App
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isConverted}
                        onClick={() => handleStartConversion(enquiry)}
                        className="min-h-[34px] px-3 rounded-full bg-[#E4A84B]/14 border border-[#E4A84B]/30 text-[11px] font-semibold text-[#E4A84B] inline-flex items-center gap-1"
                      >
                        <ArrowRightLeft className="w-3 h-3" /> Convert
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => openEditModal(enquiry)}
                      className="min-h-[34px] px-2.5 rounded-full text-[11px] text-[#C7C4BC] ml-auto"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteEnquiry(enquiry)}
                      className="min-h-[34px] px-2 rounded-full text-[11px] text-rose-400"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Add / Edit Enquiry Modal (Strictly 9 fields) */}
      <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
        <DialogContent className="max-w-lg max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingEnquiry ? `Edit Enquiry — ${editingEnquiry.companyName}` : 'Log Email Enquiry'}</DialogTitle>
            <DialogDescription className="sr-only">
              Create or edit an email enquiry record with company, recipient, resume, status, follow-up date, and notes.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveEnquiry} className="space-y-4 pt-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-muted-foreground">
                  Company Name <span className="text-red-500 font-bold ml-0.5">*</span>
                </label>
                <Input
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="e.g. Stripe"
                  required
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-muted-foreground">Company Website</label>
                <Input
                  value={companyWebsite}
                  onChange={(e) => setCompanyWebsite(e.target.value)}
                  placeholder="https://stripe.com"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-muted-foreground">
                  HR / Recipient Email <span className="text-red-500 font-bold ml-0.5">*</span>
                </label>
                <Input
                  type="email"
                  value={hrEmail}
                  onChange={(e) => setHrEmail(e.target.value)}
                  placeholder="hr@company.com"
                  required
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-muted-foreground">Date Sent</label>
                <Input
                  type="date"
                  value={dateSent}
                  onChange={(e) => setDateSent(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-muted-foreground">Resume Attached</label>
                <select
                  value={resumeAttached ? 'yes' : 'no'}
                  onChange={(e) => setResumeAttached(e.target.value === 'yes')}
                  className="w-full h-10 px-3 bg-secondary border border-border rounded-md text-sm text-foreground focus:outline-none"
                >
                  <option value="no">No</option>
                  <option value="yes">Yes</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-muted-foreground">Resume Version Used</label>
                <Input
                  value={resumeVersion}
                  onChange={(e) => setResumeVersion(e.target.value)}
                  placeholder="e.g. Backend_SDE_v3"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-muted-foreground">Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as EmailEnquiryStatus)}
                  disabled={Boolean(editingEnquiry?.convertedJobId)}
                  className="w-full h-10 px-3 bg-secondary border border-border rounded-md text-sm text-foreground focus:outline-none disabled:opacity-60"
                >
                  {EMAIL_ENQUIRY_STATUSES.map((st) => (
                    <option key={st} value={st}>{EMAIL_ENQUIRY_STATUS_LABELS[st]}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-muted-foreground">Follow-up Date</label>
                <Input
                  type="date"
                  value={followUpDate}
                  onChange={(e) => setFollowUpDate(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground">Notes / Response Details</label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={4}
                placeholder="Email pitch summary, HR reply, referral context, or next steps..."
                className="w-full p-3 bg-secondary border border-border rounded-md text-sm text-foreground focus:outline-none"
              />
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="ghost" onClick={() => setIsFormOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={saving} className="bg-primary text-primary-foreground">
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />}
                {editingEnquiry ? 'Save Changes' : 'Save Enquiry'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Detail View Modal */}
      <Dialog open={!!activeDetailEnquiry} onOpenChange={(open) => !open && closeDetailModal()}>
        <DialogContent className="max-w-xl max-h-[90dvh] overflow-y-auto">
          {activeDetailEnquiry && (() => {
            const overdue = isOverdueFollowUp(activeDetailEnquiry);
            const isConverted =
              Boolean(activeDetailEnquiry.convertedJobId) || activeDetailEnquiry.status === 'CONVERTED_TO_APPLICATION';

            return (
              <>
                <DialogHeader>
                  <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
                    <DialogTitle className="text-lg">{activeDetailEnquiry.companyName}</DialogTitle>
                    <Badge
                      variant="outline"
                      className={cn('text-xs', STATUS_BADGE_STYLES[activeDetailEnquiry.status])}
                    >
                      {EMAIL_ENQUIRY_STATUS_LABELS[activeDetailEnquiry.status]}
                    </Badge>
                  </div>
                  <DialogDescription className="sr-only">
                    Full details and response notes for this email enquiry.
                  </DialogDescription>
                </DialogHeader>

                <div className="space-y-4 pt-2 text-sm">
                  {overdue && (
                    <div className="flex items-center gap-2 p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
                      <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                      <span>
                        Follow-up overdue (scheduled for {formatDisplayDate(activeDetailEnquiry.followUpDate)}).
                      </span>
                    </div>
                  )}

                  {isConverted && activeDetailEnquiry.convertedJob && (
                    <div className="flex items-center justify-between gap-3 p-3 rounded-lg bg-violet-500/10 border border-violet-500/30">
                      <div className="flex items-center gap-2 min-w-0">
                        <CheckCircle2 className="w-4 h-4 text-violet-400 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-foreground truncate">
                            Converted to: {activeDetailEnquiry.convertedJob.role}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {activeDetailEnquiry.convertedJob.company} · Status: {activeDetailEnquiry.convertedJob.status}
                          </p>
                        </div>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          const jobId = activeDetailEnquiry.convertedJob!.id;
                          closeDetailModal();
                          navigate(`/jobs?highlightJobId=${jobId}`);
                        }}
                        className="text-xs border-violet-500/30 text-violet-300 shrink-0"
                      >
                        Open Application
                      </Button>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-secondary/25 border border-border rounded-lg p-3.5 text-xs">
                    <div>
                      <span className="text-muted-foreground block">Company Website</span>
                      {activeDetailEnquiry.companyWebsite ? (
                        <a
                          href={activeDetailEnquiry.companyWebsite}
                          target="_blank"
                          rel="noreferrer"
                          className="text-primary hover:underline inline-flex items-center gap-1 mt-0.5 break-all"
                        >
                          {activeDetailEnquiry.companyWebsite}
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                      ) : (
                        <span className="text-foreground mt-0.5 block">—</span>
                      )}
                    </div>

                    <div>
                      <span className="text-muted-foreground block">HR / Recipient Email</span>
                      <a href={`mailto:${activeDetailEnquiry.hrEmail}`} className="text-foreground hover:text-primary hover:underline mt-0.5 block break-all">
                        {activeDetailEnquiry.hrEmail}
                      </a>
                    </div>

                    <div>
                      <span className="text-muted-foreground block">Date Sent</span>
                      <span className="text-foreground font-medium mt-0.5 block">{formatDisplayDate(activeDetailEnquiry.dateSent)}</span>
                    </div>

                    <div>
                      <span className="text-muted-foreground block">Follow-up Date</span>
                      <span className={cn('font-medium mt-0.5 block', overdue ? 'text-rose-400' : 'text-foreground')}>
                        {formatDisplayDate(activeDetailEnquiry.followUpDate)}
                      </span>
                    </div>

                    <div>
                      <span className="text-muted-foreground block">Resume Attached</span>
                      <span className="text-foreground font-medium mt-0.5 block">
                        {activeDetailEnquiry.resumeAttached ? 'Yes' : 'No'}
                      </span>
                    </div>

                    <div>
                      <span className="text-muted-foreground block">Resume Version Used</span>
                      <span className="text-foreground font-medium mt-0.5 flex items-center gap-1">
                        {activeDetailEnquiry.resumeVersion ? (
                          <>
                            <FileText className="w-3.5 h-3.5 text-primary shrink-0" />
                            <span>{activeDetailEnquiry.resumeVersion}</span>
                          </>
                        ) : (
                          '—'
                        )}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
                      Notes / Response Details
                    </span>
                    <div className="bg-secondary/30 border border-border rounded-lg p-3.5 text-xs text-foreground whitespace-pre-wrap min-h-[90px] leading-relaxed">
                      {activeDetailEnquiry.notes || 'No notes or response details recorded.'}
                    </div>
                  </div>
                </div>

                <DialogFooter className="pt-3 flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      const target = activeDetailEnquiry;
                      closeDetailModal();
                      openEditModal(target);
                    }}
                  >
                    <Edit2 className="w-3.5 h-3.5 mr-1.5" /> Edit
                  </Button>
                  {!isConverted && (
                    <Button
                      type="button"
                      onClick={() => handleStartConversion(activeDetailEnquiry)}
                      className="bg-primary text-primary-foreground"
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5 mr-1.5" /> Convert to Job Application
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => handleDeleteEnquiry(activeDetailEnquiry)}
                    className="text-destructive border-destructive/30 hover:bg-destructive/10"
                  >
                    <Trash2 className="w-3.5 h-3.5 mr-1.5" /> Delete
                  </Button>
                </DialogFooter>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>

      {/* Convert to Job Application Flow (reuses existing Job Application form) */}
      <JobFormDialog
        open={!!convertingEnquiry}
        onOpenChange={(open) => !open && setConvertingEnquiry(null)}
        editingJob={null}
        initialValues={convertInitialValues}
        titleOverride={
          convertingEnquiry
            ? `Convert Enquiry to Job Application — ${convertingEnquiry.companyName}`
            : undefined
        }
        descriptionOverride="Enter the specific job position and application details to create a linked Job Application."
        submitLabelOverride="Create Job Application"
        contacts={contacts}
        resumes={resumes}
        onSubmitPayload={handleConvertSubmit}
      />
    </div>
  );
}
