import { useRef, useState } from 'react';
import { Download, FileText, Loader2, Star, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { api, getAxiosErrorMessage } from '../../lib/api';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Badge } from '../ui/badge';
import type { AutofillDocument, AutofillDocumentType } from '../../types/autofill';

interface Props {
  documents: AutofillDocument[];
  onRefresh: () => Promise<void>;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function DocumentsVaultPanel({ documents, onRefresh }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [docType, setDocType] = useState<AutofillDocumentType>('RESUME');
  const [label, setLabel] = useState('');
  const [versionLabel, setVersionLabel] = useState('v1');
  const [notes, setNotes] = useState('');
  const [isDefault, setIsDefault] = useState(true);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      toast.error('Choose a PDF, DOCX, or TXT file first.');
      return;
    }
    if (selectedFile.size > 8 * 1024 * 1024) {
      toast.error('Maximum file size is 8MB.');
      return;
    }

    const formData = new FormData();
    formData.append('file', selectedFile);
    formData.append('docType', docType);
    formData.append('label', label.trim() || selectedFile.name);
    formData.append('versionLabel', versionLabel.trim() || 'v1');
    formData.append('notes', notes.trim());
    formData.append('isDefault', String(isDefault));

    setUploading(true);
    try {
      await api.post('/autofill/documents', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success('Document encrypted and added to Autofill Vault');
      setSelectedFile(null);
      setLabel('');
      setNotes('');
      if (fileRef.current) fileRef.current.value = '';
      await onRefresh();
    } catch (err) {
      toast.error(getAxiosErrorMessage(err, 'Failed to upload document'));
    } finally {
      setUploading(false);
    }
  };

  const handleSetDefault = async (id: string) => {
    try {
      await api.patch(`/autofill/documents/${id}/default`);
      toast.success('Default document updated');
      await onRefresh();
    } catch (err) {
      toast.error(getAxiosErrorMessage(err, 'Failed to update default document'));
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.delete(`/autofill/documents/${id}`);
      toast.success('Document deleted from vault');
      await onRefresh();
    } catch (err) {
      toast.error(getAxiosErrorMessage(err, 'Failed to delete document'));
    }
  };

  const handleDownload = async (doc: AutofillDocument) => {
    try {
      const res = await api.get(`/autofill/documents/${doc.id}/file`, {
        responseType: 'blob',
      });
      const blobUrl = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = doc.fileName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
    } catch (err) {
      toast.error(getAxiosErrorMessage(err, 'Failed to download document'));
    }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleUpload} className="rounded-xl border border-border bg-card p-5 space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-foreground">Resume & Supporting Document Vault</h3>
          <p className="text-xs text-muted-foreground">
            Files are magic-byte verified, AES-256-GCM encrypted at rest, and only attached on portals when you explicitly select Upload in the extension.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Document Type</Label>
            <select
              value={docType}
              onChange={(e) => setDocType(e.target.value as AutofillDocumentType)}
              className="w-full h-9 rounded-md border border-input bg-background/80 px-3 text-sm text-foreground"
            >
              <option value="RESUME">Resume / CV</option>
              <option value="COVER_LETTER">Cover Letter</option>
              <option value="TRANSCRIPT">Transcript</option>
              <option value="PORTFOLIO">Portfolio PDF</option>
              <option value="CERTIFICATE">Certificate</option>
              <option value="OTHER">Other</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Display Label</Label>
            <Input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Backend SWE Resume"
              className="bg-background/80 h-9 text-sm"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Version Tag</Label>
            <Input
              value={versionLabel}
              onChange={(e) => setVersionLabel(e.target.value)}
              placeholder="v2.1"
              className="bg-background/80 h-9 text-sm font-mono"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">File (PDF, DOCX, TXT ≤ 8MB)</Label>
            <input
              ref={fileRef}
              type="file"
              accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
              onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
              className="block w-full text-xs text-muted-foreground file:mr-2 file:py-1.5 file:px-3 file:rounded-md file:border file:border-border file:text-xs file:bg-secondary file:text-foreground"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-xs text-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={isDefault}
              onChange={(e) => setIsDefault(e.target.checked)}
            />
            Set as default {docType.toLowerCase().replace('_', ' ')} for autofill
          </label>
          <Button type="submit" size="sm" disabled={uploading}>
            {uploading ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Upload className="w-3.5 h-3.5 mr-1.5" />}
            Upload Encrypted Document
          </Button>
        </div>
      </form>

      <div className="space-y-3">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Stored Versions ({documents.length})
        </h4>
        {documents.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
            No documents uploaded yet. Upload your resumes or cover letters above.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {documents.map((doc) => (
              <div
                key={doc.id}
                className="rounded-xl border border-border bg-card p-4 flex items-start justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <FileText className="w-4 h-4 text-primary shrink-0" />
                    <span className="text-sm font-medium text-foreground truncate">{doc.label}</span>
                    <Badge variant="outline" className="text-[10px] font-mono">
                      {doc.versionLabel}
                    </Badge>
                    <Badge variant="secondary" className="text-[10px]">
                      {doc.docType}
                    </Badge>
                    {doc.isDefault && (
                      <Badge className="text-[10px] bg-amber-500/15 text-amber-400 border-amber-500/30">
                        Default
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground truncate">
                    {doc.fileName} • {formatBytes(doc.fileSize)} • SHA-256 {doc.sha256.slice(0, 10)}…
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {!doc.isDefault && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => handleSetDefault(doc.id)}
                      title="Set as default"
                      aria-label={`Set ${doc.label} as default`}
                    >
                      <Star className="w-4 h-4 text-muted-foreground" />
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => handleDownload(doc)}
                    title="Download decrypted file"
                    aria-label={`Download ${doc.label}`}
                  >
                    <Download className="w-4 h-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => handleDelete(doc.id)}
                    title="Delete document"
                    aria-label={`Delete ${doc.label}`}
                  >
                    <Trash2 className="w-4 h-4 text-destructive" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
