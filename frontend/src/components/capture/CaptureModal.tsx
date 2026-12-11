import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera, RefreshCw, Upload, X, RotateCw, Check, Loader2,
  AlertTriangle, ShieldAlert, FileText, Sparkles, ArrowLeft, Crop
} from 'lucide-react';
import { api } from '../../lib/api';
import { usePwaStore } from '../../stores/pwaStore';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { toast } from 'sonner';
import { cn } from '../../lib/utils';

type CaptureCategory = 'AUTO' | 'JOB' | 'DSA' | 'NOTE' | 'TASK' | 'DOCUMENT';
type TargetCategory = 'JOB' | 'DSA' | 'NOTE' | 'TASK' | 'DOCUMENT';
type DocumentType = 'RESUME' | 'CERTIFICATE' | 'REFERENCE' | 'STUDY_MATERIAL' | 'GENERAL';
type CameraState = 'idle' | 'starting' | 'active' | 'denied' | 'unavailable' | 'preview';

interface ExtractedDataPayload {
  job?: {
    company?: string | null;
    role?: string | null;
    location?: string | null;
    workMode?: string | null;
    salary?: string | null;
    applicationUrl?: string | null;
    skills?: string[];
    description?: string | null;
  };
  dsa?: {
    problemTitle?: string | null;
    platform?: 'LEETCODE' | 'GFG' | 'CODEFORCES' | 'CODECHEF' | 'HACKERRANK' | null;
    difficulty?: 'EASY' | 'MEDIUM' | 'HARD' | null;
    topic?: string | null;
    sourceUrl?: string | null;
    problemStatement?: string | null;
    notes?: string | null;
  };
  note?: {
    title?: string | null;
    content?: string;
    category?: string | null;
    tags?: string[];
  };
  task?: {
    title?: string | null;
    description?: string | null;
    dueDate?: string | null;
    priority?: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  };
  document?: {
    title?: string | null;
    classification?: DocumentType;
    summary?: string | null;
  };
}

function getApiErrorMessage(err: unknown, fallback: string): string {
  const maybeErr = err as { response?: { data?: { message?: string } }; message?: string };
  return maybeErr?.response?.data?.message || maybeErr?.message || fallback;
}

interface CaptureRecord {
  id: string;
  category: CaptureCategory;
  detectedCategory: TargetCategory | null;
  documentType: DocumentType | null;
  status: 'PROCESSING' | 'DRAFT' | 'SAVED' | 'FAILED';
  title: string | null;
  rawSummary: string | null;
  errorMessage: string | null;
  extractedData: ExtractedDataPayload | null;
  targetModule: string | null;
  targetRecordId: string | null;
}

const DSA_TOPICS = [
  'ARRAYS', 'STRINGS', 'HASHING', 'LINKED_LIST', 'STACK', 'QUEUE',
  'TREE', 'BST', 'HEAP', 'GRAPH', 'DP', 'GREEDY', 'BACKTRACKING',
  'TRIE', 'SEGMENT_TREE', 'BINARY_SEARCH', 'SLIDING_WINDOW', 'TWO_POINTERS',
] as const;

export function CaptureModal() {
  const { captureModalOpen, closeCaptureModal } = usePwaStore();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [cameraState, setCameraState] = useState<CameraState>('idle');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState<string>('');

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [rotation, setRotation] = useState<number>(0);
  const [cropSquare, setCropSquare] = useState<boolean>(false);

  const [category, setCategory] = useState<CaptureCategory>('AUTO');
  const [documentType, setDocumentType] = useState<DocumentType>('GENERAL');
  const [aiConsentGranted, setAiConsentGranted] = useState<boolean>(false);

  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [captureResult, setCaptureResult] = useState<CaptureRecord | null>(null);

  // Editable review form fields
  const [targetType, setTargetType] = useState<TargetCategory>('NOTE');
  const [saving, setSaving] = useState(false);

  // Job fields
  const [jobCompany, setJobCompany] = useState('');
  const [jobRole, setJobRole] = useState('');
  const [jobLocation, setJobLocation] = useState('');
  const [jobWorkMode, setJobWorkMode] = useState('');
  const [jobSalary, setJobSalary] = useState('');
  const [jobUrl, setJobUrl] = useState('');
  const [jobSkills, setJobSkills] = useState('');
  const [jobDesc, setJobDesc] = useState('');

  // DSA fields
  const [dsaTitle, setDsaTitle] = useState('');
  const [dsaPlatform, setDsaPlatform] = useState<'LEETCODE' | 'GFG' | 'CODEFORCES' | 'CODECHEF' | 'HACKERRANK'>('LEETCODE');
  const [dsaDifficulty, setDsaDifficulty] = useState<'EASY' | 'MEDIUM' | 'HARD'>('MEDIUM');
  const [dsaTopic, setDsaTopic] = useState<string>('ARRAYS');
  const [dsaUrl, setDsaUrl] = useState('');
  const [dsaStatement, setDsaStatement] = useState('');

  // Note fields
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [noteCategory, setNoteCategory] = useState('Captured');
  const [noteTags, setNoteTags] = useState('');

  // Task fields
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskDueDate, setTaskDueDate] = useState('');
  const [taskPriority, setTaskPriority] = useState<'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT'>('MEDIUM');

  // Document fields
  const [docTitle, setDocTitle] = useState('');
  const [docClass, setDocClass] = useState<DocumentType>('GENERAL');
  const [docSummary, setDocSummary] = useState('');

  const stopCameraTracks = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const resetAll = useCallback(() => {
    stopCameraTracks();
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setCameraState('idle');
    setCameraError('');
    setSelectedFile(null);
    setPreviewUrl('');
    setRotation(0);
    setCropSquare(false);
    setUploading(false);
    setUploadProgress(0);
    setCaptureResult(null);
    setAiConsentGranted(false);
  }, [previewUrl, stopCameraTracks]);

  const handleClose = useCallback(() => {
    resetAll();
    closeCaptureModal();
  }, [resetAll, closeCaptureModal]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (captureModalOpen && !dialog.open) {
      dialog.showModal();
    } else if (!captureModalOpen && dialog.open) {
      dialog.close();
      resetAll();
    }
  }, [captureModalOpen, resetAll]);

  useEffect(() => {
    return () => {
      stopCameraTracks();
    };
  }, [stopCameraTracks]);

  const startCamera = async (mode: 'environment' | 'user' = facingMode) => {
    if (!window.isSecureContext && window.location.hostname !== 'localhost') {
      setCameraState('unavailable');
      setCameraError('Camera access requires HTTPS. Please upload an image from your gallery instead.');
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraState('unavailable');
      setCameraError('Camera API is unavailable on this browser/device. Use file upload below.');
      return;
    }

    stopCameraTracks();
    setCameraState('starting');
    setCameraError('');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: mode } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }
      setCameraState('active');
    } catch (err: unknown) {
      stopCameraTracks();
      const errInfo = err as { name?: string; message?: string };
      if (errInfo?.name === 'NotAllowedError' || errInfo?.name === 'PermissionDeniedError') {
        setCameraState('denied');
        setCameraError('Camera permission was denied. Allow camera access in browser settings or upload an image.');
      } else {
        setCameraState('unavailable');
        setCameraError(errInfo?.message || 'No camera available. You can still upload from your gallery.');
      }
    }
  };

  const toggleFacingMode = () => {
    const nextMode = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(nextMode);
    if (cameraState === 'active') {
      startCamera(nextMode);
    }
  };

  const captureFrameFromVideo = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `capture-${Date.now()}.jpg`, { type: 'image/jpeg' });
        stopCameraTracks();
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        setSelectedFile(file);
        setPreviewUrl(URL.createObjectURL(file));
        setRotation(0);
        setCropSquare(false);
        setCameraState('preview');
      },
      'image/jpeg',
      0.92
    );
  };

  const handleFileChosen = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    stopCameraTracks();
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(file.type.startsWith('image/') ? URL.createObjectURL(file) : '');
    setRotation(0);
    setCropSquare(false);
    setCameraState('preview');
  };

  const buildProcessedFile = async (sourceFile: File): Promise<File> => {
    if (!sourceFile.type.startsWith('image/') || (rotation === 0 && !cropSquare)) {
      return sourceFile;
    }

    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = URL.createObjectURL(sourceFile);
    });

    try {
      const srcSize = cropSquare ? Math.min(img.width, img.height) : img.width;
      const sx = cropSquare ? (img.width - srcSize) / 2 : 0;
      const sy = cropSquare ? (img.height - srcSize) / 2 : 0;
      const sw = cropSquare ? srcSize : img.width;
      const sh = cropSquare ? srcSize : img.height;

      const swapDims = rotation % 180 !== 0;
      const canvas = document.createElement('canvas');
      canvas.width = swapDims ? sh : sw;
      canvas.height = swapDims ? sw : sh;

      const ctx = canvas.getContext('2d');
      if (!ctx) return sourceFile;

      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((rotation * Math.PI) / 180);
      ctx.drawImage(img, sx, sy, sw, sh, -sw / 2, -sh / 2, sw, sh);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', 0.92)
      );
      if (!blob) return sourceFile;

      return new File([blob], sourceFile.name.replace(/\.[^.]+$/, '') + '.jpg', {
        type: 'image/jpeg',
      });
    } finally {
      URL.revokeObjectURL(img.src);
    }
  };

  const populateReviewForm = (record: CaptureRecord) => {
    const env = record.extractedData || {};
    const resolvedTarget: TargetCategory =
      record.detectedCategory && ['JOB', 'DSA', 'NOTE', 'TASK', 'DOCUMENT'].includes(record.detectedCategory)
        ? record.detectedCategory
        : category === 'AUTO'
        ? 'NOTE'
        : (category as TargetCategory);

    setTargetType(resolvedTarget);

    // Job
    setJobCompany(env.job?.company || '');
    setJobRole(env.job?.role || '');
    setJobLocation(env.job?.location || '');
    setJobWorkMode(env.job?.workMode || '');
    setJobSalary(env.job?.salary || '');
    setJobUrl(env.job?.applicationUrl || '');
    setJobSkills(Array.isArray(env.job?.skills) ? env.job.skills.join(', ') : '');
    setJobDesc(env.job?.description || '');

    // DSA
    setDsaTitle(env.dsa?.problemTitle || record.title || '');
    setDsaPlatform(env.dsa?.platform || 'LEETCODE');
    setDsaDifficulty(env.dsa?.difficulty || 'MEDIUM');
    const upperTopic = String(env.dsa?.topic || '').toUpperCase().replace(/\s+/g, '_');
    setDsaTopic((DSA_TOPICS as readonly string[]).includes(upperTopic) ? upperTopic : 'ARRAYS');
    setDsaUrl(env.dsa?.sourceUrl || '');
    setDsaStatement([env.dsa?.problemStatement, env.dsa?.notes].filter(Boolean).join('\n\n'));

    // Note
    setNoteTitle(env.note?.title || record.title || '');
    setNoteContent(env.note?.content || '');
    setNoteCategory(env.note?.category || 'Captured');
    setNoteTags(Array.isArray(env.note?.tags) ? env.note.tags.join(', ') : '');

    // Task
    setTaskTitle(env.task?.title || record.title || '');
    setTaskDesc(env.task?.description || '');
    setTaskDueDate(env.task?.dueDate || '');
    setTaskPriority(env.task?.priority || 'MEDIUM');

    // Document
    setDocTitle(env.document?.title || record.title || '');
    setDocClass(env.document?.classification || record.documentType || documentType);
    setDocSummary(env.document?.summary || '');
  };

  const handleUploadAndExtract = async () => {
    if (!selectedFile) return;

    setUploading(true);
    setUploadProgress(0);
    try {
      const processed = await buildProcessedFile(selectedFile);
      const formData = new FormData();
      formData.append('file', processed);
      formData.append('category', category);
      if (category === 'DOCUMENT') {
        formData.append('documentType', documentType);
        formData.append('aiConsentGranted', String(aiConsentGranted));
      } else {
        formData.append('aiConsentGranted', 'true');
      }

      const res = await api.post('/capture', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (evt) => {
          if (evt.total) {
            setUploadProgress(Math.round((evt.loaded / evt.total) * 100));
          }
        },
      });

      const record = res.data.data as CaptureRecord;
      setCaptureResult(record);
      populateReviewForm(record);
      if (record.status === 'FAILED') {
        toast.warning(record.errorMessage || 'Extraction failed — edit fields manually below.');
      } else {
        toast.success('Capture analyzed! Review and confirm to save.');
      }
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Capture upload failed'));
    } finally {
      setUploading(false);
    }
  };

  const handleConfirmSave = async () => {
    if (!captureResult) return;

    let payload: Record<string, unknown>;
    if (targetType === 'JOB') {
      payload = {
        targetType: 'JOB',
        company: jobCompany.trim(),
        role: jobRole.trim(),
        location: jobLocation || null,
        workMode: jobWorkMode || null,
        salary: jobSalary || null,
        applicationUrl: jobUrl || null,
        skills: jobSkills.split(',').map((s) => s.trim()).filter(Boolean),
        description: jobDesc || null,
      };
    } else if (targetType === 'DSA') {
      payload = {
        targetType: 'DSA',
        problemTitle: dsaTitle.trim(),
        platform: dsaPlatform,
        difficulty: dsaDifficulty,
        topic: dsaTopic,
        sourceUrl: dsaUrl || null,
        problemStatement: dsaStatement || null,
      };
    } else if (targetType === 'NOTE') {
      payload = {
        targetType: 'NOTE',
        title: noteTitle.trim(),
        content: noteContent,
        category: noteCategory || 'Captured',
        tags: noteTags.split(',').map((t) => t.trim()).filter(Boolean),
      };
    } else if (targetType === 'TASK') {
      payload = {
        targetType: 'TASK',
        title: taskTitle.trim(),
        description: taskDesc || null,
        dueDate: taskDueDate || null,
        priority: taskPriority,
      };
    } else {
      payload = {
        targetType: 'DOCUMENT',
        title: docTitle.trim(),
        classification: docClass,
        summary: docSummary || null,
      };
    }

    setSaving(true);
    try {
      await api.post(`/capture/${captureResult.id}/confirm`, payload);
      toast.success(`Saved to ${targetType.toLowerCase()}!`);
      handleClose();
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Failed to save capture'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="smart-capture-title"
      onClose={handleClose}
      className="m-auto w-[calc(100%-1.5rem)] max-w-2xl max-h-[92dvh] rounded-2xl md:rounded-xl border border-white/[0.1] md:border-border bg-[#141518] md:bg-card p-0 text-[#F5F2EB] md:text-foreground shadow-2xl backdrop:bg-black/75 overflow-hidden"
    >
      <div className="flex flex-col max-h-[92dvh]">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.08] md:border-border shrink-0">
          <div className="flex items-center gap-2">
            <Camera className="w-4 h-4 text-[#E4A84B] md:text-primary" />
            <h1 id="smart-capture-title" className="text-sm font-semibold text-[#F5F2EB] md:text-foreground">
              Smart Capture
            </h1>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close capture modal"
            className="min-h-[40px] min-w-[40px] md:min-h-0 md:min-w-0 p-1.5 rounded-xl md:rounded-md flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-secondary"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {!captureResult ? (
            <>
              {/* Category Picker */}
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Capture Category</label>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                  {(['AUTO', 'JOB', 'DSA', 'NOTE', 'TASK', 'DOCUMENT'] as CaptureCategory[]).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className={cn(
                        'px-2 py-1.5 rounded-md text-xs font-medium border transition-colors',
                        category === cat
                          ? 'bg-primary text-primary-foreground border-primary'
                          : 'bg-secondary/50 text-muted-foreground border-border hover:text-foreground'
                      )}
                    >
                      {cat === 'AUTO' ? 'Auto Detect' : cat}
                    </button>
                  ))}
                </div>
              </div>

              {/* Document Privacy Consent */}
              {category === 'DOCUMENT' && (
                <div className="rounded-lg bg-secondary/40 border border-border p-3 space-y-2.5 text-xs">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2 justify-between">
                    <span className="font-medium text-foreground">Document Type</span>
                    <select
                      value={documentType}
                      onChange={(e) => setDocumentType(e.target.value as DocumentType)}
                      className="px-2.5 py-1.5 rounded-md text-xs"
                    >
                      <option value="GENERAL">General Document</option>
                      <option value="RESUME">Resume</option>
                      <option value="CERTIFICATE">Certificate</option>
                      <option value="REFERENCE">Reference</option>
                      <option value="STUDY_MATERIAL">Study Material</option>
                    </select>
                  </div>
                  <label className="flex items-start gap-2 cursor-pointer text-muted-foreground">
                    <input
                      type="checkbox"
                      checked={aiConsentGranted}
                      onChange={(e) => setAiConsentGranted(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span>
                      Send this document to the configured AI provider for summary extraction. Leave unchecked to store privately without external AI processing.
                    </span>
                  </label>
                </div>
              )}

              {/* Camera / Upload Area */}
              {cameraState === 'idle' && (
                <div className="rounded-xl border border-dashed border-border bg-secondary/20 p-6 text-center space-y-4">
                  <div className="w-12 h-12 rounded-full bg-primary/15 border border-primary/25 flex items-center justify-center mx-auto">
                    <Camera className="w-6 h-6 text-primary" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-medium text-foreground">Capture with Camera or Upload</p>
                    <p className="text-xs text-muted-foreground">
                      Camera activates only when you click Start Camera. Supports images & PDFs up to 10MB.
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2 justify-center">
                    <Button type="button" onClick={() => startCamera()} className="gap-2">
                      <Camera className="w-4 h-4" />
                      Start Camera
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => fileInputRef.current?.click()}
                      className="gap-2"
                    >
                      <Upload className="w-4 h-4" />
                      Upload from Gallery / File
                    </Button>
                  </div>
                </div>
              )}

              {(cameraState === 'starting' || cameraState === 'active') && (
                <div className="space-y-3">
                  <div className="relative rounded-xl overflow-hidden bg-black aspect-[4/3] border border-border">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      autoPlay
                      className="w-full h-full object-cover"
                    />
                    {cameraState === 'starting' && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/70 text-xs text-muted-foreground gap-2">
                        <Loader2 className="w-4 h-4 animate-spin text-primary" />
                        Starting camera...
                      </div>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <Button type="button" variant="outline" size="sm" onClick={toggleFacingMode} className="gap-1.5">
                      <RefreshCw className="w-3.5 h-3.5" />
                      Switch ({facingMode === 'environment' ? 'Rear' : 'Front'})
                    </Button>
                    <Button
                      type="button"
                      onClick={captureFrameFromVideo}
                      disabled={cameraState !== 'active'}
                      className="gap-2 px-6"
                    >
                      <Camera className="w-4 h-4" />
                      Capture Photo
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        stopCameraTracks();
                        setCameraState('idle');
                      }}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              )}

              {(cameraState === 'denied' || cameraState === 'unavailable') && (
                <div className="rounded-xl border border-amber-700/50 bg-amber-950/30 p-4 space-y-3 text-xs">
                  <div className="flex items-start gap-2.5">
                    <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="font-semibold text-amber-200">
                        {cameraState === 'denied' ? 'Camera Permission Denied' : 'Camera Unavailable'}
                      </p>
                      <p className="text-amber-300/80">{cameraError}</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" size="sm" variant="outline" onClick={() => startCamera()}>
                      Retry Camera
                    </Button>
                    <Button type="button" size="sm" onClick={() => fileInputRef.current?.click()} className="gap-1.5">
                      <Upload className="w-3.5 h-3.5" />
                      Choose Image / PDF
                    </Button>
                  </div>
                </div>
              )}

              {cameraState === 'preview' && selectedFile && (
                <div className="space-y-3">
                  {previewUrl ? (
                    <div className="rounded-xl border border-border bg-black/60 p-3 flex items-center justify-center overflow-hidden max-h-[300px]">
                      <img
                        src={previewUrl}
                        alt="Capture preview"
                        style={{ transform: `rotate(${rotation}deg)` }}
                        className={cn(
                          'max-h-[260px] object-contain transition-transform',
                          cropSquare && 'aspect-square object-cover rounded-lg'
                        )}
                      />
                    </div>
                  ) : (
                    <div className="rounded-xl border border-border bg-secondary/40 p-4 flex items-center gap-3 text-xs">
                      <FileText className="w-5 h-5 text-primary shrink-0" />
                      <div>
                        <p className="font-medium text-foreground">{selectedFile.name}</p>
                        <p className="text-muted-foreground">{(selectedFile.size / 1024).toFixed(1)} KB</p>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {previewUrl && (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => setRotation((r) => (r + 90) % 360)}
                            className="gap-1.5"
                          >
                            <RotateCw className="w-3.5 h-3.5" />
                            Rotate
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant={cropSquare ? 'default' : 'outline'}
                            onClick={() => setCropSquare((c) => !c)}
                            className="gap-1.5"
                          >
                            <Crop className="w-3.5 h-3.5" />
                            1:1 Crop
                          </Button>
                        </>
                      )}
                      <Button type="button" size="sm" variant="ghost" onClick={resetAll}>
                        Retake
                      </Button>
                    </div>

                    <Button
                      type="button"
                      onClick={handleUploadAndExtract}
                      disabled={uploading}
                      className="gap-2"
                    >
                      {uploading ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Processing ({uploadProgress}%)
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-4 h-4" />
                          Extract & Review
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif,application/pdf"
                capture="environment"
                onChange={handleFileChosen}
                className="hidden"
              />
            </>
          ) : (
            /* Review & Confirm Extracted Fields */
            <div className="space-y-4">
              {captureResult.status === 'FAILED' && (
                <div className="rounded-lg bg-amber-950/40 border border-amber-700/50 p-3 flex items-start gap-2 text-xs text-amber-200">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">AI extraction unavailable or failed</p>
                    <p className="text-amber-300/80">{captureResult.errorMessage}</p>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                <button
                  type="button"
                  onClick={() => setCaptureResult(null)}
                  className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  New Capture
                </button>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground">Save as:</span>
                  <select
                    value={targetType}
                    onChange={(e) => setTargetType(e.target.value as TargetCategory)}
                    className="px-2.5 py-1 text-xs rounded-md"
                  >
                    <option value="JOB">Job Draft</option>
                    <option value="DSA">DSA Problem</option>
                    <option value="NOTE">Note</option>
                    <option value="TASK">Task</option>
                    <option value="DOCUMENT">Private Document</option>
                  </select>
                </div>
              </div>

              {targetType === 'JOB' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="space-y-1">
                    <label className="text-muted-foreground">Company *</label>
                    <Input value={jobCompany} onChange={(e) => setJobCompany(e.target.value)} required />
                  </div>
                  <div className="space-y-1">
                    <label className="text-muted-foreground">Role *</label>
                    <Input value={jobRole} onChange={(e) => setJobRole(e.target.value)} required />
                  </div>
                  <div className="space-y-1">
                    <label className="text-muted-foreground">Location</label>
                    <Input value={jobLocation} onChange={(e) => setJobLocation(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <label className="text-muted-foreground">Work Mode / Salary</label>
                    <Input
                      value={jobSalary || jobWorkMode}
                      onChange={(e) => setJobSalary(e.target.value)}
                      placeholder="e.g. Remote / 18 LPA"
                    />
                  </div>
                  <div className="sm:col-span-2 space-y-1">
                    <label className="text-muted-foreground">Application URL</label>
                    <Input value={jobUrl} onChange={(e) => setJobUrl(e.target.value)} />
                  </div>
                  <div className="sm:col-span-2 space-y-1">
                    <label className="text-muted-foreground">Skills (comma-separated)</label>
                    <Input value={jobSkills} onChange={(e) => setJobSkills(e.target.value)} />
                  </div>
                  <div className="sm:col-span-2 space-y-1">
                    <label className="text-muted-foreground">Description</label>
                    <textarea
                      rows={3}
                      value={jobDesc}
                      onChange={(e) => setJobDesc(e.target.value)}
                      className="w-full p-2 text-xs rounded-md"
                    />
                  </div>
                </div>
              )}

              {targetType === 'DSA' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="sm:col-span-2 space-y-1">
                    <label className="text-muted-foreground">Problem Title *</label>
                    <Input value={dsaTitle} onChange={(e) => setDsaTitle(e.target.value)} required />
                  </div>
                  <div className="space-y-1">
                    <label className="text-muted-foreground">Platform</label>
                    <select
                      value={dsaPlatform}
                      onChange={(e) => setDsaPlatform(e.target.value as 'LEETCODE' | 'GFG' | 'CODEFORCES' | 'CODECHEF' | 'HACKERRANK')}
                      className="w-full p-2 rounded-md"
                    >
                      <option value="LEETCODE">LeetCode</option>
                      <option value="GFG">GeeksforGeeks</option>
                      <option value="CODEFORCES">Codeforces</option>
                      <option value="CODECHEF">CodeChef</option>
                      <option value="HACKERRANK">HackerRank</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-muted-foreground">Difficulty</label>
                    <select
                      value={dsaDifficulty}
                      onChange={(e) => setDsaDifficulty(e.target.value as 'EASY' | 'MEDIUM' | 'HARD')}
                      className="w-full p-2 rounded-md"
                    >
                      <option value="EASY">Easy</option>
                      <option value="MEDIUM">Medium</option>
                      <option value="HARD">Hard</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-muted-foreground">Topic</label>
                    <select
                      value={dsaTopic}
                      onChange={(e) => setDsaTopic(e.target.value)}
                      className="w-full p-2 rounded-md"
                    >
                      {DSA_TOPICS.map((t) => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-muted-foreground">Source URL (if visible)</label>
                    <Input value={dsaUrl} onChange={(e) => setDsaUrl(e.target.value)} />
                  </div>
                  <div className="sm:col-span-2 space-y-1">
                    <label className="text-muted-foreground">Problem Statement / Notes</label>
                    <textarea
                      rows={4}
                      value={dsaStatement}
                      onChange={(e) => setDsaStatement(e.target.value)}
                      className="w-full p-2 text-xs rounded-md"
                    />
                  </div>
                </div>
              )}

              {targetType === 'NOTE' && (
                <div className="space-y-3 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-muted-foreground">Note Title *</label>
                      <Input value={noteTitle} onChange={(e) => setNoteTitle(e.target.value)} required />
                    </div>
                    <div className="space-y-1">
                      <label className="text-muted-foreground">Category</label>
                      <Input value={noteCategory} onChange={(e) => setNoteCategory(e.target.value)} />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-muted-foreground">Tags (comma-separated)</label>
                    <Input value={noteTags} onChange={(e) => setNoteTags(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <label className="text-muted-foreground">Markdown Content</label>
                    <textarea
                      rows={6}
                      value={noteContent}
                      onChange={(e) => setNoteContent(e.target.value)}
                      className="w-full p-2 text-xs rounded-md font-mono"
                    />
                  </div>
                </div>
              )}

              {targetType === 'TASK' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="sm:col-span-2 space-y-1">
                    <label className="text-muted-foreground">Task Title *</label>
                    <Input value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} required />
                  </div>
                  <div className="space-y-1">
                    <label className="text-muted-foreground">Priority</label>
                    <select
                      value={taskPriority}
                      onChange={(e) => setTaskPriority(e.target.value as 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT')}
                      className="w-full p-2 rounded-md"
                    >
                      <option value="LOW">Low</option>
                      <option value="MEDIUM">Medium</option>
                      <option value="HIGH">High</option>
                      <option value="URGENT">Urgent</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-muted-foreground">Due Date (optional)</label>
                    <Input
                      type="date"
                      value={taskDueDate}
                      onChange={(e) => setTaskDueDate(e.target.value)}
                    />
                  </div>
                  <div className="sm:col-span-2 space-y-1">
                    <label className="text-muted-foreground">Description</label>
                    <textarea
                      rows={3}
                      value={taskDesc}
                      onChange={(e) => setTaskDesc(e.target.value)}
                      className="w-full p-2 text-xs rounded-md"
                    />
                  </div>
                </div>
              )}

              {targetType === 'DOCUMENT' && (
                <div className="space-y-3 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-muted-foreground">Document Title *</label>
                      <Input value={docTitle} onChange={(e) => setDocTitle(e.target.value)} required />
                    </div>
                    <div className="space-y-1">
                      <label className="text-muted-foreground">Classification</label>
                      <select
                        value={docClass}
                        onChange={(e) => setDocClass(e.target.value as DocumentType)}
                        className="w-full p-2 rounded-md"
                      >
                        <option value="GENERAL">General</option>
                        <option value="RESUME">Resume</option>
                        <option value="CERTIFICATE">Certificate</option>
                        <option value="REFERENCE">Reference</option>
                        <option value="STUDY_MATERIAL">Study Material</option>
                      </select>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-muted-foreground">Summary / Notes</label>
                    <textarea
                      rows={4}
                      value={docSummary}
                      onChange={(e) => setDocSummary(e.target.value)}
                      className="w-full p-2 text-xs rounded-md"
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        {captureResult && (
          <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-border shrink-0">
            <Button type="button" variant="outline" onClick={handleClose}>
              Keep as Draft
            </Button>
            <Button type="button" onClick={handleConfirmSave} disabled={saving} className="gap-2">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              Confirm & Save
            </Button>
          </div>
        )}
      </div>
    </dialog>
  );
}
