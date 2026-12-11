import { useEffect, useMemo, useState } from 'react';
import { Camera, Trash2, RefreshCw, Loader2, Eye, CheckCircle2, AlertCircle, Clock } from 'lucide-react';
import { api } from '../lib/api';
import { usePwaStore } from '../stores/pwaStore';
import { Button } from '../components/ui/button';
import { toast } from 'sonner';
import {
  MobileEmptyState,
  MobileMetricStrip,
  MobileSegmentedRail,
} from '../components/mobile/LivingPrimitives';

interface CaptureItem {
  id: string;
  category: string;
  detectedCategory: string | null;
  status: 'PROCESSING' | 'DRAFT' | 'SAVED' | 'FAILED';
  title: string | null;
  rawSummary: string | null;
  errorMessage: string | null;
  targetModule: string | null;
  createdAt: string;
  attachments: { id: string; originalName: string; mimeType: string; size: number }[];
}

export default function CaptureHistoryPage() {
  const { openCaptureModal } = usePwaStore();
  const [captures, setCaptures] = useState<CaptureItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [previewSrc, setPreviewSrc] = useState<{ title: string; url: string; mimeType: string } | null>(null);
  const [mobileFilter, setMobileFilter] = useState<'ALL' | 'SAVED' | 'QUEUE' | 'FAILED'>('ALL');

  const mobileFiltered = useMemo(() => {
    if (mobileFilter === 'ALL') return captures;
    if (mobileFilter === 'SAVED') return captures.filter((c) => c.status === 'SAVED');
    if (mobileFilter === 'FAILED') return captures.filter((c) => c.status === 'FAILED');
    return captures.filter((c) => c.status === 'DRAFT' || c.status === 'PROCESSING');
  }, [captures, mobileFilter]);

  const loadCaptures = async () => {
    setLoading(true);
    try {
      const res = await api.get('/capture');
      setCaptures(res.data?.data?.captures || []);
    } catch {
      toast.error('Failed to load capture history');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    api.get('/capture')
      .then((res) => {
        if (active) setCaptures(res.data?.data?.captures || []);
      })
      .catch(() => {
        if (active) toast.error('Failed to load capture history');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this capture and its private media?')) return;
    try {
      await api.delete(`/capture/${id}`);
      setCaptures((prev) => prev.filter((c) => c.id !== id));
      toast.success('Capture deleted');
    } catch {
      toast.error('Failed to delete capture');
    }
  };

  const handleRetry = async (id: string) => {
    try {
      await api.post(`/capture/${id}/retry`, {});
      toast.success('Re-processed capture');
      loadCaptures();
    } catch (err: unknown) {
      const maybeErr = err as { response?: { data?: { message?: string } } };
      toast.error(maybeErr?.response?.data?.message || 'Retry failed');
    }
  };

  const handlePreview = async (item: CaptureItem) => {
    try {
      const res = await api.get(`/capture/${item.id}/media`, { responseType: 'blob' });
      const mimeType = item.attachments[0]?.mimeType || 'image/jpeg';
      const url = URL.createObjectURL(res.data);
      setPreviewSrc({ title: item.title || 'Capture Preview', url, mimeType });
    } catch {
      toast.error('Unable to load private media');
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Mobile Chronological Memory (< md) */}
      <div className="md:hidden space-y-4 pb-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-semibold tracking-tight text-[#F5F2EB]">Capture Memory</h2>
            <p className="text-xs text-[#8E929B]">Encrypted camera scans & AI drafts</p>
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={loadCaptures}
              className="min-h-[44px] w-11 p-0 rounded-xl bg-[#151619] border-white/[0.1]"
              aria-label="Refresh captures"
            >
              <RefreshCw className="w-4 h-4" />
            </Button>
            <Button type="button" size="sm" onClick={openCaptureModal} className="min-h-[44px] rounded-xl px-3.5 gap-1.5">
              <Camera className="w-4 h-4" />
              Scan
            </Button>
          </div>
        </div>

        <MobileMetricStrip
          items={[
            { label: 'Total', value: captures.length, tone: 'default' },
            { label: 'Saved', value: captures.filter((c) => c.status === 'SAVED').length, tone: 'emerald' },
            { label: 'Failed', value: captures.filter((c) => c.status === 'FAILED').length, tone: 'amber' },
          ]}
        />

        <MobileSegmentedRail
          value={mobileFilter}
          onChange={(v) => setMobileFilter(v as typeof mobileFilter)}
          options={[
            { value: 'ALL', label: 'All', count: captures.length },
            { value: 'SAVED', label: 'Saved' },
            { value: 'QUEUE', label: 'Queue / Draft' },
            { value: 'FAILED', label: 'Failed' },
          ]}
        />

        {loading ? (
          <div className="flex items-center justify-center py-14">
            <Loader2 className="w-6 h-6 animate-spin text-[#E4A84B]" />
          </div>
        ) : mobileFiltered.length === 0 ? (
          <MobileEmptyState
            icon={Camera}
            title="No captures in this view"
            description="Snap job posts, DSA boards, handwritten notes, or documents with Smart Capture."
            actionLabel="Start Capture"
            onAction={openCaptureModal}
          />
        ) : (
          <div className="os-surface rounded-2xl overflow-hidden os-hairline-list">
            {mobileFiltered.map((item) => (
              <div key={item.id} className="px-4 py-3.5 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[15px] font-medium text-[#F5F2EB] truncate">
                      {item.title || item.attachments[0]?.originalName || 'Untitled Capture'}
                    </p>
                    <p className="text-[11px] text-[#8E929B] mt-0.5">
                      {new Date(item.createdAt).toLocaleString()} · {item.detectedCategory || item.category}
                    </p>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-white/[0.04] border border-white/[0.08] text-[#C9CCD3]">
                    {item.status === 'SAVED' && <CheckCircle2 className="w-3 h-3 text-emerald-400" />}
                    {item.status === 'FAILED' && <AlertCircle className="w-3 h-3 text-amber-400" />}
                    {(item.status === 'DRAFT' || item.status === 'PROCESSING') && <Clock className="w-3 h-3 text-[#E4A84B]" />}
                    {item.status}
                  </span>
                </div>

                {item.rawSummary && (
                  <p className="text-xs text-[#8E929B] line-clamp-2 leading-relaxed">{item.rawSummary}</p>
                )}
                {item.errorMessage && (
                  <p className="text-xs text-amber-400 line-clamp-2">{item.errorMessage}</p>
                )}

                <div className="flex items-center justify-between pt-1">
                  <span className="text-[11px] text-[#636770]">
                    {item.targetModule ? `Saved to ${item.targetModule}` : 'Private vault'}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handlePreview(item)}
                      className="h-9 px-2.5 rounded-lg text-xs text-[#F5F2EB] bg-white/[0.04] flex items-center gap-1"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      View
                    </button>
                    {item.status === 'FAILED' && (
                      <button
                        type="button"
                        onClick={() => handleRetry(item.id)}
                        className="h-9 px-2.5 rounded-lg text-xs text-[#E4A84B] bg-[#E4A84B]/10 flex items-center gap-1"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        Retry
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      className="h-9 w-9 rounded-lg text-red-400/80 hover:text-red-400 flex items-center justify-center"
                      aria-label="Delete capture"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Desktop View */}
      <div className="hidden md:block space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-foreground">Capture History</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Private smart camera scans and extracted workspace drafts
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <Button type="button" variant="outline" size="sm" onClick={loadCaptures} className="gap-1.5 flex-1 sm:flex-initial">
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </Button>
          <Button type="button" size="sm" onClick={openCaptureModal} className="gap-1.5 flex-1 sm:flex-initial">
            <Camera className="w-3.5 h-3.5" />
            New Capture
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="w-7 h-7 animate-spin text-primary" />
        </div>
      ) : captures.length === 0 ? (
        <div className="bg-card border border-border rounded-xl p-10 text-center space-y-3">
          <Camera className="w-8 h-8 text-primary mx-auto" />
          <p className="text-sm font-medium text-foreground">No captures yet</p>
          <p className="text-xs text-muted-foreground">
            Use Smart Capture to photograph job postings, DSA problems, handwritten notes, or documents.
          </p>
          <Button type="button" size="sm" onClick={openCaptureModal}>
            Start First Capture
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {captures.map((item) => (
            <div key={item.id} className="bg-card border border-border rounded-xl p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground truncate">
                    {item.title || item.attachments[0]?.originalName || 'Untitled Capture'}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {new Date(item.createdAt).toLocaleString()} · {item.detectedCategory || item.category}
                  </p>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-secondary border border-border">
                  {item.status === 'SAVED' && <CheckCircle2 className="w-3 h-3 text-emerald-400" />}
                  {item.status === 'FAILED' && <AlertCircle className="w-3 h-3 text-amber-400" />}
                  {(item.status === 'DRAFT' || item.status === 'PROCESSING') && <Clock className="w-3 h-3 text-primary" />}
                  {item.status}
                </span>
              </div>

              {item.rawSummary && (
                <p className="text-xs text-muted-foreground line-clamp-2">{item.rawSummary}</p>
              )}
              {item.errorMessage && (
                <p className="text-xs text-amber-400 line-clamp-2">{item.errorMessage}</p>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-border/50">
                <span className="text-[11px] text-muted-foreground">
                  {item.targetModule ? `Saved to ${item.targetModule}` : 'Private vault'}
                </span>
                <div className="flex items-center gap-1.5">
                  <Button type="button" size="sm" variant="ghost" onClick={() => handlePreview(item)} className="h-7 px-2 text-xs gap-1">
                    <Eye className="w-3.5 h-3.5" />
                    View
                  </Button>
                  {item.status === 'FAILED' && (
                    <Button type="button" size="sm" variant="ghost" onClick={() => handleRetry(item.id)} className="h-7 px-2 text-xs gap-1">
                      <RefreshCw className="w-3.5 h-3.5" />
                      Retry
                    </Button>
                  )}
                  <Button type="button" size="sm" variant="ghost" onClick={() => handleDelete(item.id)} className="h-7 px-2 text-xs text-destructive hover:text-destructive">
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      </div>

      {previewSrc && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => {
            URL.revokeObjectURL(previewSrc.url);
            setPreviewSrc(null);
          }}
        >
          <div
            className="bg-card border border-border rounded-xl max-w-2xl w-full max-h-[90dvh] overflow-y-auto p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold text-foreground truncate">{previewSrc.title}</p>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  URL.revokeObjectURL(previewSrc.url);
                  setPreviewSrc(null);
                }}
              >
                Close
              </Button>
            </div>
            {previewSrc.mimeType === 'application/pdf' ? (
              <iframe src={previewSrc.url} title={previewSrc.title} className="w-full h-[70dvh] rounded border border-border" />
            ) : (
              <img src={previewSrc.url} alt={previewSrc.title} className="max-h-[70dvh] mx-auto rounded object-contain" />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
