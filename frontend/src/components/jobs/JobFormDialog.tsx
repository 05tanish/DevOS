import React, { useState } from 'react';
import {
  Download, Eye, FileText, Loader2, RefreshCw, Trash2, Upload
} from 'lucide-react';
import type { Job, JobStatus } from '../../types';
import { JOB_STATUSES } from '../../lib/constants';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle
} from '../ui/dialog';
import { toast } from 'sonner';

export interface JobFormResumeItem {
  id: string;
  name: string;
  isDefault: boolean;
}

export interface JobFormContactItem {
  id: string;
  name: string;
  company?: string;
  role?: string;
}

export interface JobFormSubmitPayload {
  company: string;
  role: string;
  track: 'STANDARD' | 'CAMPUS';
  placementRounds?: string[];
  eligibilityCriteria?: string;
  contactPerson?: string;
  contactEmail?: string;
  contactPhone?: string;
  interviewDate?: string;
  offerDate?: string;
  jobUrl?: string;
  status: JobStatus;
  appliedDate: string;
  location?: string;
  salary?: string;
  notes?: string;
  contactId?: string;
  resumeId: string | null;
}

interface JobFormInitialValues {
  company?: string;
  role?: string;
  track?: 'STANDARD' | 'CAMPUS';
  placementRounds?: string[];
  eligibilityCriteria?: string;
  contactPerson?: string;
  contactEmail?: string;
  contactPhone?: string;
  interviewDate?: string;
  offerDate?: string;
  jobUrl?: string;
  status?: JobStatus;
  appliedDate?: string;
  location?: string;
  salary?: string;
  notes?: string;
  contactId?: string;
  resumeId?: string;
}

interface JobFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingJob: Job | null;
  initialValues?: JobFormInitialValues | null;
  titleOverride?: string;
  descriptionOverride?: string;
  submitLabelOverride?: string;
  contacts: JobFormContactItem[];
  resumes: JobFormResumeItem[];
  onSubmitPayload: (payload: JobFormSubmitPayload) => Promise<void>;
  uploadingJobResumeId?: string | null;
  onPreviewPdf?: (url: string, title: string) => void;
  onDownloadResume?: (job: Job) => void;
  onReplaceResume?: (jobId: string) => void;
  onDeleteResume?: (jobId: string) => void;
}

function JobFormBody({
  editingJob,
  initialValues,
  submitLabelOverride,
  contacts,
  resumes,
  onSubmitPayload,
  onCancel,
  uploadingJobResumeId,
  onPreviewPdf,
  onDownloadResume,
  onReplaceResume,
  onDeleteResume,
}: Omit<JobFormDialogProps, 'open' | 'onOpenChange' | 'titleOverride' | 'descriptionOverride'> & {
  onCancel: () => void;
}) {
  const defaultResume = resumes.find((r) => r.isDefault);
  const [company, setCompany] = useState(editingJob ? editingJob.company : (initialValues?.company || ''));
  const [role, setRole] = useState(editingJob ? editingJob.role : (initialValues?.role || ''));
  const [track, setTrack] = useState<'STANDARD' | 'CAMPUS'>(editingJob?.track || initialValues?.track || 'STANDARD');
  const [placementRounds, setPlacementRounds] = useState((editingJob?.placementRounds || initialValues?.placementRounds || []).join(', '));
  const [eligibilityCriteria, setEligibilityCriteria] = useState(editingJob?.eligibilityCriteria || initialValues?.eligibilityCriteria || '');
  const [contactPerson, setContactPerson] = useState(editingJob?.contactPerson || initialValues?.contactPerson || '');
  const [contactEmail, setContactEmail] = useState(editingJob?.contactEmail || initialValues?.contactEmail || '');
  const [contactPhone, setContactPhone] = useState(editingJob?.contactPhone || initialValues?.contactPhone || '');
  const [interviewDate, setInterviewDate] = useState(editingJob?.interviewDate ? new Date(editingJob.interviewDate).toISOString().slice(0, 10) : (initialValues?.interviewDate || ''));
  const [offerDate, setOfferDate] = useState(editingJob?.offerDate ? new Date(editingJob.offerDate).toISOString().slice(0, 10) : (initialValues?.offerDate || ''));
  const [jobUrl, setJobUrl] = useState(editingJob ? (editingJob.jobUrl || '') : (initialValues?.jobUrl || ''));
  const [status, setStatus] = useState<JobStatus>(editingJob ? editingJob.status : (initialValues?.status || 'APPLIED'));
  const [appliedDate, setAppliedDate] = useState(
    editingJob
      ? new Date(editingJob.appliedDate).toISOString().split('T')[0]
      : (initialValues?.appliedDate || new Date().toISOString().split('T')[0])
  );
  const [location, setLocation] = useState(editingJob ? (editingJob.location || '') : (initialValues?.location || ''));
  const [salary, setSalary] = useState(editingJob ? (editingJob.salary || '') : (initialValues?.salary || ''));
  const [notes, setNotes] = useState(editingJob ? (editingJob.notes || '') : (initialValues?.notes || ''));
  const [contactId, setContactId] = useState(editingJob ? (editingJob.contactId || '') : (initialValues?.contactId || ''));
  const [resumeId, setResumeId] = useState(
    editingJob
      ? (editingJob.resumeId || '')
      : (initialValues?.resumeId ?? (defaultResume ? defaultResume.id : ''))
  );
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!company.trim()) return toast.error('Company name is required');
    if (!role.trim()) return toast.error('Role name is required');

    setSubmitting(true);
    try {
      await onSubmitPayload({
        company: company.trim(),
        role: role.trim(),
        track,
        placementRounds: track === 'CAMPUS' ? placementRounds.split(',').map((round) => round.trim()).filter(Boolean) : undefined,
        eligibilityCriteria: track === 'CAMPUS' ? eligibilityCriteria.trim() || undefined : undefined,
        contactPerson: track === 'CAMPUS' ? contactPerson.trim() || undefined : undefined,
        contactEmail: track === 'CAMPUS' ? contactEmail.trim() || undefined : undefined,
        contactPhone: track === 'CAMPUS' ? contactPhone.trim() || undefined : undefined,
        interviewDate: track === 'CAMPUS' && interviewDate ? new Date(interviewDate).toISOString() : undefined,
        offerDate: track === 'CAMPUS' && offerDate ? new Date(offerDate).toISOString() : undefined,
        jobUrl: jobUrl.trim() || undefined,
        status,
        appliedDate: new Date(appliedDate).toISOString(),
        location: location.trim() || undefined,
        salary: salary.trim() || undefined,
        notes: notes.trim() || undefined,
        contactId: contactId || undefined,
        resumeId: resumeId || null,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 pt-2">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1">
          <label className="text-xs font-medium text-muted-foreground">
            Company Name <span className="text-red-500 font-bold ml-0.5">*</span>
          </label>
          <Input value={company} onChange={(e) => setCompany(e.target.value)} placeholder="e.g. Google" required />
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium text-muted-foreground">
            Role / Position <span className="text-red-500 font-bold ml-0.5">*</span>
          </label>
          <Input value={role} onChange={(e) => setRole(e.target.value)} placeholder="e.g. Backend Engineer" required />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1">
          <label className="text-xs font-medium text-muted-foreground">Status</label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as JobStatus)}
            className="w-full h-10 px-3 bg-secondary border border-border rounded-md text-sm text-foreground focus:outline-none"
          >
            {JOB_STATUSES.map((st) => (
              <option key={st} value={st}>{st.replace('_', ' ')}</option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium text-muted-foreground">Application Track</label>
          <select value={track} onChange={(event) => setTrack(event.target.value as 'STANDARD' | 'CAMPUS')} className="w-full h-10 px-3 bg-secondary border border-border rounded-md text-sm text-foreground focus:outline-none">
            <option value="STANDARD">Standard application</option>
            <option value="CAMPUS">College placement</option>
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium text-muted-foreground">Applied Date</label>
          <Input type="date" value={appliedDate} onChange={(e) => setAppliedDate(e.target.value)} />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1">
          <label className="text-xs font-medium text-muted-foreground">Location (Optional)</label>
          <Input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. Mountain View, CA" />
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium text-muted-foreground">Salary / Package (Optional)</label>
          <Input value={salary} onChange={(e) => setSalary(e.target.value)} placeholder="e.g. $140,000 / year" />
        </div>
      </div>

      <div className="space-y-1">
        <label className="text-xs font-medium text-muted-foreground">Link Contact (Optional)</label>
        <select
          value={contactId}
          onChange={(e) => setContactId(e.target.value)}
          className="w-full h-10 px-3 bg-secondary border border-border rounded-md text-sm text-foreground focus:outline-none"
        >
          <option value="">No contact linked</option>
          {contacts.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} {c.company ? `(${c.company})` : ''} {c.role ? `- ${c.role}` : ''}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-1">
        <label className="text-xs font-medium text-muted-foreground">Application URL (Optional)</label>
        <Input type="url" value={jobUrl} onChange={(e) => setJobUrl(e.target.value)} placeholder="https://careers.google.com/..." />
      </div>

      {track === 'CAMPUS' && (
        <div className="rounded-lg border border-border p-3 space-y-3">
          <p className="text-xs font-semibold text-foreground">Campus placement details</p>
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">Rounds (comma separated)</label>
            <Input value={placementRounds} onChange={(event) => setPlacementRounds(event.target.value)} placeholder="Aptitude, Technical, HR" />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">Eligibility criteria</label>
            <textarea value={eligibilityCriteria} onChange={(event) => setEligibilityCriteria(event.target.value)} rows={2} className="w-full p-3 bg-secondary border border-border rounded-md text-sm text-foreground focus:outline-none" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1"><label className="text-xs font-medium text-muted-foreground">Placement contact</label><Input value={contactPerson} onChange={(event) => setContactPerson(event.target.value)} /></div>
            <div className="space-y-1"><label className="text-xs font-medium text-muted-foreground">Contact email</label><Input type="email" value={contactEmail} onChange={(event) => setContactEmail(event.target.value)} /></div>
            <div className="space-y-1"><label className="text-xs font-medium text-muted-foreground">Contact phone</label><Input type="tel" value={contactPhone} onChange={(event) => setContactPhone(event.target.value)} /></div>
            <div className="space-y-1"><label className="text-xs font-medium text-muted-foreground">Interview date</label><Input type="date" value={interviewDate} onChange={(event) => setInterviewDate(event.target.value)} /></div>
            <div className="space-y-1"><label className="text-xs font-medium text-muted-foreground">Offer date</label><Input type="date" value={offerDate} onChange={(event) => setOfferDate(event.target.value)} /></div>
          </div>
        </div>
      )}

      <div className="space-y-1">
        <label className="text-xs font-medium text-muted-foreground">Notes / Status Logs</label>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="e.g. Applied via referral, completed recruiter screen..."
          rows={3}
          className="w-full p-3 bg-secondary border border-border rounded-md text-sm text-foreground focus:outline-none"
        />
      </div>

      <div className="space-y-1">
        <label className="text-xs font-medium text-muted-foreground">Select from General Resume Vault (Optional)</label>
        <select
          value={resumeId}
          onChange={(e) => setResumeId(e.target.value)}
          className="w-full h-10 px-3 bg-secondary border border-border rounded-md text-sm text-foreground focus:outline-none"
        >
          <option value="">No general resume selected</option>
          {resumes.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name} {r.isDefault ? '(Default)' : ''}
            </option>
          ))}
        </select>
      </div>

      {editingJob && (
        <div className="space-y-2 border-t border-border/50 pt-3">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-primary" />
              <span>Job Resume Attachment</span>
            </label>
            <span className="text-[10px] text-muted-foreground">PDF only, max 5MB</span>
          </div>

          {editingJob.resumePath ? (
            <div className="bg-secondary/40 border border-primary/30 rounded-lg p-3 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-lg">📄</span>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-foreground truncate">{editingJob.resumeFileName || 'resume.pdf'}</p>
                    <p className="text-[10px] text-muted-foreground">
                      {editingJob.resumeSize ? (editingJob.resumeSize / 1024 / 1024).toFixed(2) + ' MB · ' : ''}
                      {editingJob.resumeUploadedAt ? 'Uploaded ' + new Date(editingJob.resumeUploadedAt).toLocaleDateString() : ''}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                {onPreviewPdf && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onPreviewPdf(editingJob.resumePath || '', `${editingJob.company} Resume`)}
                    className="flex-1 text-xs h-8 border-primary/30 hover:bg-primary/10 text-primary"
                  >
                    <Eye className="w-3.5 h-3.5 mr-1" /> Preview
                  </Button>
                )}
                {onDownloadResume && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onDownloadResume(editingJob)}
                    className="flex-1 text-xs h-8"
                  >
                    <Download className="w-3.5 h-3.5 mr-1" /> Download
                  </Button>
                )}
                {onReplaceResume && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onReplaceResume(editingJob.id)}
                    className="flex-1 text-xs h-8 text-amber-400 border-amber-400/30 hover:bg-amber-400/10"
                  >
                    <RefreshCw className="w-3.5 h-3.5 mr-1" /> Replace
                  </Button>
                )}
                {onDeleteResume && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onDeleteResume(editingJob.id)}
                    className="text-xs h-8 text-destructive border-destructive/30 hover:bg-destructive/10"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                )}
              </div>
            </div>
          ) : (
            onReplaceResume && (
              <div className="border border-dashed border-border rounded-lg p-4 text-center space-y-2">
                <p className="text-xs text-muted-foreground">No specific resume attached to this job application yet.</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onReplaceResume(editingJob.id)}
                  disabled={uploadingJobResumeId === editingJob.id}
                  className="text-xs border-primary/30 text-primary hover:bg-primary/10"
                >
                  {uploadingJobResumeId === editingJob.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" />
                  ) : (
                    <Upload className="w-3.5 h-3.5 mr-1" />
                  )}
                  Upload PDF Resume
                </Button>
              </div>
            )
          )}
        </div>
      )}

      <DialogFooter className="pt-2">
        <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button type="submit" disabled={submitting} className="bg-primary text-primary-foreground">
          {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />}
          {submitLabelOverride || (editingJob ? 'Save Changes' : 'Log Application')}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function JobFormDialog({
  open,
  onOpenChange,
  editingJob,
  initialValues,
  titleOverride,
  descriptionOverride,
  submitLabelOverride,
  contacts,
  resumes,
  onSubmitPayload,
  uploadingJobResumeId,
  onPreviewPdf,
  onDownloadResume,
  onReplaceResume,
  onDeleteResume,
}: JobFormDialogProps) {
  const formKey = `${open ? 'open' : 'closed'}-${editingJob?.id || 'new'}-${initialValues?.company || ''}-${initialValues?.status || ''}`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {titleOverride || (editingJob ? `Edit Application — ${editingJob.company}` : 'Log Job Application')}
          </DialogTitle>
          <DialogDescription className="sr-only">
            {descriptionOverride || 'Enter or edit job application details, status, and resume link.'}
          </DialogDescription>
        </DialogHeader>
        {open && (
          <JobFormBody
            key={formKey}
            editingJob={editingJob}
            initialValues={initialValues}
            submitLabelOverride={submitLabelOverride}
            contacts={contacts}
            resumes={resumes}
            onSubmitPayload={onSubmitPayload}
            onCancel={() => onOpenChange(false)}
            uploadingJobResumeId={uploadingJobResumeId}
            onPreviewPdf={onPreviewPdf}
            onDownloadResume={onDownloadResume}
            onReplaceResume={onReplaceResume}
            onDeleteResume={onDeleteResume}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
