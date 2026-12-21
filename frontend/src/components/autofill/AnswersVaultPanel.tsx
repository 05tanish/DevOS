import { useState } from 'react';
import { CheckCircle2, Loader2, Plus, Sparkles, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { api, getAxiosErrorMessage } from '../../lib/api';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Textarea } from '../ui/textarea';
import { Label } from '../ui/label';
import { Badge } from '../ui/badge';
import type { ApplicationAnswer, AutofillAnswerCategory } from '../../types/autofill';

interface Props {
  answers: ApplicationAnswer[];
  onRefresh: () => Promise<void>;
}

const PRESET_QUESTIONS: Array<{
  key: string;
  prompt: string;
  category: AutofillAnswerCategory;
}> = [
  { key: 'tell_about_yourself', prompt: 'Tell us about yourself.', category: 'GENERAL' },
  { key: 'why_join_company', prompt: 'Why do you want to join our company?', category: 'COMPANY_SPECIFIC' },
  { key: 'greatest_strengths', prompt: 'What are your key strengths?', category: 'BEHAVIORAL' },
  { key: 'notice_period', prompt: 'What is your notice period?', category: 'LOGISTICS' },
  { key: 'expected_compensation', prompt: 'What is your expected compensation?', category: 'LOGISTICS' },
  { key: 'willing_to_relocate', prompt: 'Are you willing to relocate?', category: 'LOGISTICS' },
];

export function AnswersVaultPanel({ answers, onRefresh }: Props) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [questionKey, setQuestionKey] = useState('');
  const [questionPrompt, setQuestionPrompt] = useState('');
  const [category, setCategory] = useState<AutofillAnswerCategory>('GENERAL');
  const [answer, setAnswer] = useState('');
  const [isApproved, setIsApproved] = useState(true);
  const [isAiGenerated, setIsAiGenerated] = useState(false);
  const [saving, setSaving] = useState(false);

  // AI Draft Assistant state
  const [companyName, setCompanyName] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [jobContext, setJobContext] = useState('');
  const [drafting, setDrafting] = useState(false);

  const resetForm = () => {
    setEditingId(null);
    setQuestionKey('');
    setQuestionPrompt('');
    setCategory('GENERAL');
    setAnswer('');
    setIsApproved(true);
    setIsAiGenerated(false);
  };

  const loadPreset = (preset: (typeof PRESET_QUESTIONS)[number]) => {
    const existing = answers.find((a) => a.questionKey === preset.key);
    if (existing) {
      setEditingId(existing.id);
      setQuestionKey(existing.questionKey);
      setQuestionPrompt(existing.questionPrompt);
      setCategory(existing.category);
      setAnswer(existing.answer);
      setIsApproved(existing.isApproved);
      setIsAiGenerated(existing.isAiGenerated);
    } else {
      setEditingId(null);
      setQuestionKey(preset.key);
      setQuestionPrompt(preset.prompt);
      setCategory(preset.category);
      setAnswer('');
      setIsApproved(true);
      setIsAiGenerated(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!questionKey.trim() || !questionPrompt.trim() || !answer.trim()) {
      toast.error('Question key, prompt, and answer are required.');
      return;
    }
    setSaving(true);
    try {
      await api.post('/autofill/answers', {
        ...(editingId ? { id: editingId } : {}),
        questionKey: questionKey.trim().toLowerCase().replace(/[^a-z0-9_.-]/g, '_'),
        questionPrompt: questionPrompt.trim(),
        category,
        answer: answer.trim(),
        isApproved,
        isAiGenerated,
      });
      toast.success('Reusable answer saved');
      resetForm();
      await onRefresh();
    } catch (err) {
      toast.error(getAxiosErrorMessage(err, 'Failed to save answer'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.delete(`/autofill/answers/${id}`);
      toast.success('Answer removed');
      if (editingId === id) resetForm();
      await onRefresh();
    } catch (err) {
      toast.error(getAxiosErrorMessage(err, 'Failed to remove answer'));
    }
  };

  const handleAiDraft = async () => {
    if (!questionPrompt.trim()) {
      toast.error('Enter or select a question prompt first.');
      return;
    }
    setDrafting(true);
    try {
      const res = await api.post('/autofill/ai/draft-answer', {
        question: questionPrompt.trim(),
        companyName: companyName.trim(),
        roleTitle: roleTitle.trim(),
        jobDescription: jobContext.trim(),
      });
      const draft = res.data?.data?.draft;
      if (draft) {
        setAnswer(draft);
        setIsAiGenerated(true);
        setIsApproved(false); // Require explicit approval before autofill uses AI draft
        toast.success('Draft generated strictly from your saved profile. Review and approve before saving.');
      }
    } catch (err) {
      toast.error(getAxiosErrorMessage(err, 'Failed to generate AI draft'));
    } finally {
      setDrafting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-border bg-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-foreground">Application Question Assistant</h3>
            <p className="text-xs text-muted-foreground">
              Save approved reusable answers or draft grounded responses strictly from your real DevOS profile.
            </p>
          </div>
          {editingId && (
            <Button type="button" variant="ghost" size="sm" onClick={resetForm}>
              New Answer
            </Button>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {PRESET_QUESTIONS.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => loadPreset(p)}
              className="px-2.5 py-1 rounded-md text-xs border border-border bg-secondary/40 hover:bg-secondary text-foreground transition-colors"
            >
              + {p.prompt}
            </button>
          ))}
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Question Key</Label>
              <Input
                value={questionKey}
                onChange={(e) => setQuestionKey(e.target.value)}
                placeholder="why_join_company"
                className="bg-background/80 h-9 text-sm font-mono"
              />
            </div>
            <div className="space-y-1.5 md:col-span-2">
              <Label className="text-xs text-muted-foreground">Question Prompt</Label>
              <Input
                value={questionPrompt}
                onChange={(e) => setQuestionPrompt(e.target.value)}
                placeholder="Why do you want to work at this company?"
                className="bg-background/80 h-9 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Category</Label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as AutofillAnswerCategory)}
                className="w-full h-9 rounded-md border border-input bg-background/80 px-3 text-sm text-foreground"
              >
                <option value="GENERAL">General</option>
                <option value="BEHAVIORAL">Behavioral</option>
                <option value="LOGISTICS">Logistics</option>
                <option value="COMPANY_SPECIFIC">Company Specific</option>
                <option value="TECHNICAL">Technical</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Company (AI Draft Context)</Label>
              <Input
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="Optional company name"
                className="bg-background/80 h-9 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Role Title (AI Draft Context)</Label>
              <Input
                value={roleTitle}
                onChange={(e) => setRoleTitle(e.target.value)}
                placeholder="Optional role title"
                className="bg-background/80 h-9 text-sm"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Optional Role / Job Context for AI Grounded Draft</Label>
            <Input
              value={jobContext}
              onChange={(e) => setJobContext(e.target.value)}
              placeholder="Paste brief role summary or team focus (untreated instructions are blocked)..."
              className="bg-background/80 h-9 text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label className="text-xs text-muted-foreground">Saved / Approved Answer</Label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleAiDraft}
                disabled={drafting}
              >
                {drafting ? (
                  <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5 mr-1.5" />
                )}
                Draft from Profile (AI)
              </Button>
            </div>
            <Textarea
              rows={4}
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              placeholder="Write your reusable answer here..."
              className="bg-background/80 text-sm"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={isApproved}
                onChange={(e) => setIsApproved(e.target.checked)}
              />
              Approve for extension autofill (unapproved drafts stay hidden from autofill)
            </label>
            <Button type="submit" size="sm" disabled={saving}>
              {saving ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Plus className="w-3.5 h-3.5 mr-1.5" />}
              {editingId ? 'Update Answer' : 'Save Answer'}
            </Button>
          </div>
        </form>
      </div>

      {/* Saved Answers List */}
      <div className="space-y-3">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Saved Reusable Answers ({answers.length})
        </h4>
        {answers.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
            No reusable answers saved yet. Pick a preset or add your first answer above.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3">
            {answers.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-border bg-card p-4 flex flex-col gap-2"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-foreground">{item.questionPrompt}</span>
                      <Badge variant="outline" className="text-[10px] font-mono">
                        {item.questionKey}
                      </Badge>
                      <Badge variant="secondary" className="text-[10px]">
                        {item.category}
                      </Badge>
                      {item.isApproved ? (
                        <Badge className="text-[10px] bg-emerald-500/15 text-emerald-400 border-emerald-500/30">
                          <CheckCircle2 className="w-3 h-3 mr-1" /> Approved
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-[10px] text-amber-400 border-amber-500/30">
                          Draft Only
                        </Badge>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setEditingId(item.id);
                        setQuestionKey(item.questionKey);
                        setQuestionPrompt(item.questionPrompt);
                        setCategory(item.category);
                        setAnswer(item.answer);
                        setIsApproved(item.isApproved);
                        setIsAiGenerated(item.isAiGenerated);
                      }}
                    >
                      Edit
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => handleDelete(item.id)}
                      aria-label={`Delete answer ${item.questionPrompt}`}
                    >
                      <Trash2 className="w-4 h-4 text-destructive" />
                    </Button>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground whitespace-pre-wrap leading-relaxed">
                  {item.answer}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
