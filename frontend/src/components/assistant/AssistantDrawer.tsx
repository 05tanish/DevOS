import { useEffect, useRef, useState } from 'react';
import {
  Sparkles, Send, X, Loader2, Check, Ban, Trash2,
  MessageSquarePlus, Volume2, VolumeX, ShieldAlert
} from 'lucide-react';
import { api } from '../../lib/api';
import { usePwaStore } from '../../stores/pwaStore';
import { Button } from '../ui/button';
import { VoiceInputButton } from './VoiceInputButton';
import { cn } from '../../lib/utils';
import { toast } from 'sonner';

interface AssistantMsg {
  id: string;
  role: 'USER' | 'ASSISTANT' | 'TOOL';
  inputMode?: 'TEXT' | 'VOICE';
  content: string;
  createdAt: string;
}

interface AssistantActionItem {
  id: string;
  toolName: string;
  riskLevel: 'READ' | 'WRITE_LOW' | 'WRITE_HIGH';
  status: 'PENDING_CONFIRMATION' | 'EXECUTING' | 'CONFIRMED' | 'EXECUTED' | 'REJECTED' | 'FAILED';
  summary: string;
  errorMessage?: string | null;
}

interface ConversationSummary {
  id: string;
  title: string;
  updatedAt: string;
}

const SUGGESTIONS = [
  'Show my DSA revisions due today.',
  'How many job applications are still in the applied stage?',
  'Summarize my productivity this week.',
  'Kal mujhe company ko follow-up karna hai.',
];

export function AssistantDrawer() {
  const { assistantOpen, closeAssistant } = usePwaStore();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const pendingRequestRef = useRef<{ content: string; key: string } | null>(null);

  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AssistantMsg[]>([]);
  const [actions, setActions] = useState<AssistantActionItem[]>([]);

  const [input, setInput] = useState('');
  const [usedVoice, setUsedVoice] = useState(false);
  const [voiceLang, setVoiceLang] = useState('en-IN');
  const [ttsEnabled, setTtsEnabled] = useState(false);
  const [sending, setSending] = useState(false);
  const [resolvingId, setResolvingId] = useState<string | null>(null);

  const speakText = (text: string) => {
    if (!ttsEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text.slice(0, 500));
    utterance.lang = voiceLang;
    window.speechSynthesis.speak(utterance);
  };

  const stopSpeech = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  };

  const loadConversations = async () => {
    try {
      const res = await api.get('/assistant/conversations');
      setConversations(res.data?.data || []);
    } catch {
      // ignore
    }
  };

  const loadConversationDetail = async (id: string) => {
    try {
      const res = await api.get(`/assistant/conversations/${id}`);
      const conv = res.data?.data;
      setActiveConvId(id);
      setMessages(conv?.messages || []);
      setActions(conv?.actions || []);
    } catch {
      toast.error('Failed to load conversation');
    }
  };

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (assistantOpen && !dialog.open) {
      dialog.showModal();
      void api.get('/assistant/conversations')
        .then((res) => setConversations(res.data?.data || []))
        .catch(() => undefined);
    } else if (!assistantOpen && dialog.open) {
      stopSpeech();
      dialog.close();
    }
  }, [assistantOpen]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, actions]);

  const handleSend = async (overrideText?: string) => {
    const text = (overrideText ?? input).trim();
    if (!text || sending) return;
    if (pendingRequestRef.current?.content !== text) {
      pendingRequestRef.current = { content: text, key: crypto.randomUUID() };
    }

    setSending(true);
    try {
      const res = await api.post('/assistant/message', {
        idempotencyKey: pendingRequestRef.current.key,
        ...(activeConvId ? { conversationId: activeConvId } : {}),
        content: text,
        inputMode: usedVoice && !overrideText ? 'VOICE' : 'TEXT',
      });

      const data = res.data?.data;
      if (data?.conversationId) setActiveConvId(data.conversationId);
      setMessages((prev) => [
        ...prev,
        ...(data?.userMessage ? [data.userMessage] : []),
        ...(data?.assistantMessage ? [data.assistantMessage] : []),
      ]);
      if (data?.action) {
        setActions((prev) => [data.action, ...prev]);
        if (data.action.status === 'EXECUTING') {
          toast.info('This action has already started and was not run again.');
        }
      }
      if (!overrideText) {
        setInput('');
        setUsedVoice(false);
      }
      pendingRequestRef.current = null;
      if (data?.assistantMessage?.content) {
        speakText(data.assistantMessage.content);
      }
      loadConversations();
    } catch (err: unknown) {
      const maybeErr = err as { response?: { data?: { message?: string } } };
      toast.error(maybeErr?.response?.data?.message || 'Assistant request failed');
    } finally {
      setSending(false);
    }
  };

  const handleResolveAction = async (actionId: string, decision: 'CONFIRM' | 'REJECT') => {
    setResolvingId(actionId);
    try {
      const res = await api.post(`/assistant/actions/${actionId}/resolve`, { decision });
      const updatedAction = res.data?.data?.action as AssistantActionItem;
      setActions((prev) => prev.map((a) => (a.id === actionId ? updatedAction : a)));
      if (activeConvId) {
        await loadConversationDetail(activeConvId);
      }
      toast.success(decision === 'CONFIRM' ? 'Action executed' : 'Action cancelled');
    } catch (err: unknown) {
      const maybeErr = err as { response?: { data?: { message?: string } } };
      toast.error(maybeErr?.response?.data?.message || 'Failed to resolve action');
    } finally {
      setResolvingId(null);
    }
  };

  const handleDeleteConversation = async (id: string) => {
    try {
      await api.delete(`/assistant/conversations/${id}`);
      if (activeConvId === id) {
        setActiveConvId(null);
        setMessages([]);
        setActions([]);
      }
      loadConversations();
      toast.success('Conversation deleted');
    } catch {
      toast.error('Failed to delete conversation');
    }
  };

  const pendingActions = actions.filter((a) => a.status === 'PENDING_CONFIRMATION');
  const executingActions = actions.filter((a) => a.status === 'EXECUTING');

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="assistant-drawer-title"
      onClose={closeAssistant}
      onPointerUp={(e) => {
        const dialog = dialogRef.current;
        if (!dialog) return;
        const r = dialog.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) {
          closeAssistant();
        }
      }}
      className="m-0 ml-auto h-[100dvh] max-h-none w-[min(28rem,96dvw)] max-w-none border-l border-border bg-card p-0 text-foreground backdrop:bg-black/75"
    >
      <div className="flex flex-col h-full">
        {/* Header */}
        <div className="flex items-center justify-between px-4 h-14 border-b border-border shrink-0">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-primary" />
            <div>
              <h1 id="assistant-drawer-title" className="text-sm font-semibold text-foreground">
                DevOS Assistant
              </h1>
              <p className="text-[10px] text-muted-foreground">Context-aware tools · English & Hinglish</p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <Button
              type="button"
              size="icon"
              variant="ghost"
              onClick={() => {
                if (ttsEnabled) stopSpeech();
                setTtsEnabled((v) => !v);
              }}
              title={ttsEnabled ? 'Mute voice replies' : 'Enable voice replies'}
              aria-label="Toggle voice output"
              className="h-8 w-8"
            >
              {ttsEnabled ? <Volume2 className="w-4 h-4 text-primary" /> : <VolumeX className="w-4 h-4" />}
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              onClick={() => {
                setActiveConvId(null);
                setMessages([]);
                setActions([]);
              }}
              title="New conversation"
              aria-label="New conversation"
              className="h-8 w-8"
            >
              <MessageSquarePlus className="w-4 h-4" />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              onClick={closeAssistant}
              aria-label="Close assistant"
              className="h-8 w-8"
            >
              <X className="w-4 h-4" />
            </Button>
          </div>
        </div>

        {/* Recent Conversations Strip */}
        {conversations.length > 0 && (
          <div className="px-3 py-2 border-b border-border flex items-center gap-1.5 overflow-x-auto shrink-0">
            {conversations.slice(0, 8).map((c) => (
              <div
                key={c.id}
                className={cn(
                  'inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] border shrink-0',
                  activeConvId === c.id
                    ? 'bg-primary/15 border-primary/40 text-foreground'
                    : 'bg-secondary/40 border-border text-muted-foreground'
                )}
              >
                <button
                  type="button"
                  onClick={() => loadConversationDetail(c.id)}
                  className="max-w-[130px] truncate hover:text-foreground"
                >
                  {c.title}
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteConversation(c.id)}
                  aria-label={`Delete conversation ${c.title}`}
                  className="hover:text-destructive"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {messages.length === 0 ? (
            <div className="space-y-4 pt-4">
              <div className="rounded-xl bg-secondary/30 border border-border p-4 space-y-2 text-xs">
                <p className="font-semibold text-foreground">Try asking DevOS Assistant</p>
                <p className="text-muted-foreground">
                  Reads and executes approved workspace actions scoped strictly to your account. Destructive or major updates require confirmation.
                </p>
              </div>
              <div className="space-y-2">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => handleSend(s)}
                    className="w-full text-left px-3 py-2 rounded-lg border border-border bg-secondary/40 hover:bg-secondary text-xs text-foreground transition-colors"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className={cn(
                  'rounded-xl px-3.5 py-2.5 text-xs whitespace-pre-wrap max-w-[90%]',
                  m.role === 'USER'
                    ? 'ml-auto bg-primary text-primary-foreground'
                    : 'bg-secondary/60 border border-border text-foreground'
                )}
              >
                {m.inputMode === 'VOICE' && m.role === 'USER' && (
                  <span className="block text-[10px] opacity-75 mb-0.5">Voice transcript</span>
                )}
                {m.content}
              </div>
            ))
          )}

          {executingActions.map((act) => (
            <div key={act.id} className="rounded-xl border border-blue-600/40 bg-blue-950/20 p-3 text-xs">
              <p className="font-semibold text-blue-200">Action started</p>
              <p className="text-blue-100/80 mt-1">{act.summary}</p>
              <p className="text-[10px] text-blue-300/70 mt-1">DevOS will not run this action again automatically.</p>
            </div>
          ))}

          {/* Confirmation Cards */}
          {pendingActions.map((act) => (
            <div
              key={act.id}
              className="rounded-xl border border-amber-600/50 bg-amber-950/30 p-3.5 space-y-2.5 text-xs"
            >
              <div className="flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-amber-200">Action Confirmation Required</p>
                  <p className="text-amber-100/90 mt-0.5">{act.summary}</p>
                  <p className="text-[10px] text-amber-300/75 mt-1">
                    Tool: {act.toolName} · Risk: {act.riskLevel}
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={resolvingId === act.id}
                  onClick={() => handleResolveAction(act.id, 'REJECT')}
                  className="h-7 text-xs gap-1"
                >
                  <Ban className="w-3 h-3" />
                  Cancel
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={resolvingId === act.id}
                  onClick={() => handleResolveAction(act.id, 'CONFIRM')}
                  className="h-7 text-xs gap-1"
                >
                  {resolvingId === act.id ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Check className="w-3 h-3" />
                  )}
                  Confirm
                </Button>
              </div>
            </div>
          ))}
          <div ref={messagesEndRef} />
        </div>

        {/* Input + Voice Controls */}
        <div className="border-t border-border p-3 space-y-2 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shrink-0">
          <div className="flex items-center justify-between gap-2">
            <VoiceInputButton
              language={voiceLang}
              disabled={sending}
              onTranscript={(text) => {
                setInput(text);
                setUsedVoice(true);
              }}
            />
            <select
              aria-label="Voice recognition language"
              value={voiceLang}
              onChange={(e) => setVoiceLang(e.target.value)}
              className="px-2 py-1 text-[11px] rounded-md"
            >
              <option value="en-IN">English / Hinglish (en-IN)</option>
              <option value="hi-IN">Hindi (hi-IN)</option>
              <option value="en-US">English (en-US)</option>
            </select>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="flex items-end gap-2"
          >
            <textarea
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder="Ask DevOS or speak (e.g., Kal mujhe follow-up karna hai)..."
              className="flex-1 p-2.5 text-xs rounded-lg resize-none"
            />
            <Button
              type="submit"
              size="icon"
              disabled={sending || !input.trim()}
              aria-label="Send message"
              className="h-10 w-10 shrink-0"
            >
              {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            </Button>
          </form>
        </div>
      </div>
    </dialog>
  );
}
