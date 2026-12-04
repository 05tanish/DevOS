import { useState } from 'react';
import { Flame, Plus, Sparkles, Trash2, Edit2, Loader2, Utensils } from 'lucide-react';
import type { FoodEntry, MealType, HealthProfile } from '../../types/life';
import { api } from '../../lib/api';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Badge } from '../ui/badge';
import { toast } from 'sonner';

const MEAL_TYPES: { value: MealType; label: string }[] = [
  { value: 'BREAKFAST', label: 'Breakfast' },
  { value: 'LUNCH', label: 'Lunch' },
  { value: 'DINNER', label: 'Dinner' },
  { value: 'SNACK', label: 'Snack' },
  { value: 'CUSTOM', label: 'Custom' },
];

interface Props {
  dateStr: string;
  profile: HealthProfile;
  entries: FoodEntry[];
  aiAvailable: boolean;
  onLogFood: (payload: Record<string, unknown>) => Promise<void>;
  onUpdateFood: (id: string, payload: Record<string, unknown>) => Promise<void>;
  onDeleteFood: (id: string) => Promise<void>;
  onGoToSettings: () => void;
}

export function LifeNutritionTab({
  dateStr,
  profile,
  entries,
  aiAvailable,
  onLogFood,
  onUpdateFood,
  onDeleteFood,
  onGoToSettings,
}: Props) {
  const [mealFilter, setMealFilter] = useState<'ALL' | MealType>('ALL');
  const [mealType, setMealType] = useState<MealType>('LUNCH');
  const [name, setName] = useState('');
  const [portionLabel, setPortionLabel] = useState('1 serving');
  const [calories, setCalories] = useState('');
  const [proteinG, setProteinG] = useState('');
  const [carbsG, setCarbsG] = useState('');
  const [fatG, setFatG] = useState('');
  const [fiberG, setFiberG] = useState('');
  const [notes, setNotes] = useState('');
  const [isEstimate, setIsEstimate] = useState(true);
  const [source, setSource] = useState<'MANUAL' | 'ESTIMATED' | 'AI_ESTIMATED'>('MANUAL');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [aiQuery, setAiQuery] = useState('');
  const [estimating, setEstimating] = useState(false);
  const [aiNote, setAiNote] = useState<string | null>(null);

  const totalCalories = Math.round(entries.reduce((s, e) => s + e.calories, 0));
  const filteredEntries = mealFilter === 'ALL' ? entries : entries.filter((e) => e.mealType === mealFilter);

  const resetForm = () => {
    setName('');
    setPortionLabel('1 serving');
    setCalories('');
    setProteinG('');
    setCarbsG('');
    setFatG('');
    setFiberG('');
    setNotes('');
    setIsEstimate(true);
    setSource('MANUAL');
    setEditingId(null);
    setAiNote(null);
  };

  const handleAiEstimate = async () => {
    if (!aiQuery.trim()) return;
    setEstimating(true);
    setAiNote(null);
    try {
      const res = await api.post('/life/nutrition/estimate', { query: aiQuery.trim() });
      const d = res.data?.data;
      if (d) {
        setName(d.name || aiQuery.trim());
        setPortionLabel(d.portionLabel || '1 serving (est.)');
        setCalories(String(d.calories ?? 0));
        setProteinG(String(d.proteinG ?? 0));
        setCarbsG(String(d.carbsG ?? 0));
        setFatG(String(d.fatG ?? 0));
        setFiberG(String(d.fiberG ?? 0));
        setIsEstimate(true);
        setSource('AI_ESTIMATED');
        setAiNote(d.confidenceNote || 'AI approximation — review & adjust before saving.');
      }
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(msg || 'Unable to estimate nutrition');
    } finally {
      setEstimating(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !calories) return;
    setSaving(true);
    try {
      const payload = {
        entryDate: dateStr,
        mealType,
        name: name.trim(),
        portionLabel: portionLabel.trim() || null,
        calories: Number(calories) || 0,
        proteinG: Number(proteinG) || 0,
        carbsG: Number(carbsG) || 0,
        fatG: Number(fatG) || 0,
        fiberG: Number(fiberG) || 0,
        notes: notes.trim() || null,
        isEstimate,
        source,
      };
      if (editingId) {
        await onUpdateFood(editingId, payload);
      } else {
        await onLogFood(payload);
      }
      resetForm();
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (entry: FoodEntry) => {
    setEditingId(entry.id);
    setMealType(entry.mealType);
    setName(entry.name);
    setPortionLabel(entry.portionLabel || '');
    setCalories(String(entry.calories));
    setProteinG(String(entry.proteinG));
    setCarbsG(String(entry.carbsG));
    setFatG(String(entry.fatG));
    setFiberG(String(entry.fiberG));
    setNotes(entry.notes || '');
    setIsEstimate(entry.isEstimate);
    setSource(entry.source === 'AI_ESTIMATED' ? 'AI_ESTIMATED' : 'MANUAL');
  };

  return (
    <div className="space-y-4">
      {/* Daily Calorie Progress */}
      <div className="rounded-2xl p-4 mobile-frosted-card space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Flame className="w-4 h-4 text-amber-400" />
            <span className="text-sm font-semibold text-[#F5F3EE]">
              {totalCalories} / {profile.calorieGoal} kcal
            </span>
          </div>
          <span className="text-xs text-stone-400">
            {Math.max(profile.calorieGoal - totalCalories, 0)} kcal left
          </span>
        </div>
        <div className="h-2 bg-white/[0.08] rounded-full overflow-hidden">
          <div
            className="h-full bg-amber-400 rounded-full transition-all"
            style={{ width: `${Math.min(Math.round((totalCalories / Math.max(profile.calorieGoal, 1)) * 100), 100)}%` }}
          />
        </div>
      </div>

      {/* Optional Opt-In AI Food Estimator */}
      <div className="rounded-2xl p-4 mobile-frosted-card space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-300" />
            <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-300">
              AI Nutrition Helper (Estimated)
            </h3>
          </div>
          {!profile.aiFoodEstimationConsent && (
            <button
              type="button"
              onClick={onGoToSettings}
              className="text-[11px] font-medium text-amber-400 hover:underline"
            >
              Enable Consent
            </button>
          )}
        </div>

        {profile.aiFoodEstimationConsent && aiAvailable ? (
          <div className="flex gap-2">
            <Input
              value={aiQuery}
              onChange={(e) => setAiQuery(e.target.value)}
              placeholder="e.g. 2 boiled eggs and 2 whole wheat rotis"
              className="text-sm bg-white/[0.04] border-white/[0.1]"
            />
            <Button type="button" size="sm" onClick={handleAiEstimate} disabled={estimating || !aiQuery.trim()}>
              {estimating ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Estimate'}
            </Button>
          </div>
        ) : (
          <p className="text-xs text-stone-400">
            {!profile.aiFoodEstimationConsent
              ? 'Opt-in AI food estimation is disabled for privacy. Enable it in Goals & Privacy to auto-fill rough nutrition estimates, or enter values manually below.'
              : 'AI estimator requires GEMINI_API_KEY on the server. Enter nutrition manually below.'}
          </p>
        )}
        {aiNote && (
          <p className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-400/25 rounded-lg px-2.5 py-1.5">
            {aiNote}
          </p>
        )}
      </div>

      {/* Manual Meal Form */}
      <form onSubmit={handleSubmit} className="rounded-2xl p-4 mobile-frosted-card space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#F5F3EE]">
            {editingId ? 'Edit Meal Entry' : 'Log Meal or Food'}
          </h3>
          {editingId && (
            <button type="button" onClick={resetForm} className="text-xs text-stone-400 hover:text-white">
              Cancel edit
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {MEAL_TYPES.map((m) => (
            <button
              key={m.value}
              type="button"
              onClick={() => setMealType(m.value)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                mealType === m.value
                  ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                  : 'bg-white/[0.04] border-white/[0.08] text-stone-400'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <Input
            placeholder="Food / Meal name *"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            className="bg-white/[0.04] border-white/[0.1]"
          />
          <Input
            placeholder="Portion size (e.g. 1 bowl, 200g)"
            value={portionLabel}
            onChange={(e) => setPortionLabel(e.target.value)}
            className="bg-white/[0.04] border-white/[0.1]"
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          <Input
            type="number"
            min="0"
            step="1"
            placeholder="Calories *"
            value={calories}
            onChange={(e) => setCalories(e.target.value)}
            required
            className="bg-white/[0.04] border-white/[0.1]"
          />
          <Input
            type="number"
            min="0"
            step="0.5"
            placeholder="Protein (g)"
            value={proteinG}
            onChange={(e) => setProteinG(e.target.value)}
            className="bg-white/[0.04] border-white/[0.1]"
          />
          <Input
            type="number"
            min="0"
            step="0.5"
            placeholder="Carbs (g)"
            value={carbsG}
            onChange={(e) => setCarbsG(e.target.value)}
            className="bg-white/[0.04] border-white/[0.1]"
          />
          <Input
            type="number"
            min="0"
            step="0.5"
            placeholder="Fat (g)"
            value={fatG}
            onChange={(e) => setFatG(e.target.value)}
            className="bg-white/[0.04] border-white/[0.1]"
          />
          <Input
            type="number"
            min="0"
            step="0.5"
            placeholder="Fiber (g)"
            value={fiberG}
            onChange={(e) => setFiberG(e.target.value)}
            className="bg-white/[0.04] border-white/[0.1] col-span-2 sm:col-span-1"
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <label className="inline-flex items-center gap-2 text-xs text-stone-400 cursor-pointer">
            <input
              type="checkbox"
              checked={isEstimate}
              onChange={(e) => setIsEstimate(e.target.checked)}
              className="rounded border-white/20"
            />
            Mark calories as estimate
          </label>
          <Button type="submit" disabled={saving} className="bg-amber-500 text-black hover:bg-amber-400 font-semibold">
            {saving ? <Loader2 className="w-4 h-4 animate-spin mr-1.5" /> : <Plus className="w-4 h-4 mr-1.5" />}
            {editingId ? 'Save Meal' : 'Confirm & Log'}
          </Button>
        </div>
      </form>

      {/* Meal Filter Pills + Log List */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          <button
            type="button"
            onClick={() => setMealFilter('ALL')}
            className={`px-3 py-1 rounded-full text-xs shrink-0 border ${
              mealFilter === 'ALL'
                ? 'bg-white/[0.12] border-white/25 text-white'
                : 'bg-white/[0.03] border-white/[0.07] text-stone-400'
            }`}
          >
            All ({entries.length})
          </button>
          {MEAL_TYPES.map((m) => (
            <button
              key={m.value}
              type="button"
              onClick={() => setMealFilter(m.value)}
              className={`px-3 py-1 rounded-full text-xs shrink-0 border ${
                mealFilter === m.value
                  ? 'bg-white/[0.12] border-white/25 text-white'
                  : 'bg-white/[0.03] border-white/[0.07] text-stone-400'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {filteredEntries.length === 0 ? (
          <div className="rounded-2xl p-8 mobile-frosted-card text-center space-y-2">
            <Utensils className="w-7 h-7 text-stone-500 mx-auto" />
            <p className="text-xs text-stone-400">No meals logged for this filter today.</p>
          </div>
        ) : (
          filteredEntries.map((entry) => (
            <div
              key={entry.id}
              className="rounded-2xl p-3.5 mobile-frosted-card flex items-start justify-between gap-3"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="text-sm font-semibold text-[#F5F3EE]">{entry.name}</p>
                  <Badge variant="outline" className="text-[9px] px-1.5 py-0 border-white/15 text-stone-300">
                    {entry.mealType}
                  </Badge>
                  {entry.isEstimate && (
                    <Badge variant="outline" className="text-[9px] px-1.5 py-0 border-amber-400/30 text-amber-300">
                      Est.
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-stone-400">
                  {Math.round(entry.calories)} kcal · P {entry.proteinG}g · C {entry.carbsG}g · F {entry.fatG}g
                  {entry.portionLabel ? ` · ${entry.portionLabel}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => startEdit(entry)}
                  className="p-2 rounded-lg text-stone-400 hover:text-white hover:bg-white/[0.06]"
                  title="Edit"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteFood(entry.id)}
                  className="p-2 rounded-lg text-stone-400 hover:text-rose-400 hover:bg-rose-500/10"
                  title="Delete"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
