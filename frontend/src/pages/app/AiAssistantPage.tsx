import React, { useEffect, useState } from 'react';
import { Bot, Send, Shield, Sparkles, Trash2 } from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { LoadingSpinner } from '../../components/StateBlocks';

interface ChatMessage {
  id: string;
  role: 'USER' | 'ASSISTANT';
  message: string;
  dataPeriod?: string | null;
  providerUsed?: string | null;
  isFallback?: boolean;
  createdAt?: string;
}

const SUGGESTED_QUESTIONS = [
  'What are my total expenses this month?',
  'Which expense category is highest?',
  'Show my unpaid invoices.',
  'Which invoices are overdue?',
  'What compliance tasks are due soon?',
  'Summarize my monthly financial activity.',
];

export function AiAssistantPage() {
  const { capabilities } = useAuth();
  const { showToast } = useToast();

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    api
      .get<ChatMessage[]>('/ai/history')
      .then((history) => setMessages(history))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const sendQuestion = async (question: string) => {
    const trimmed = question.trim();
    if (!trimmed || sending) return;

    setSending(true);
    setInput('');
    const optimisticUser: ChatMessage = {
      id: `tmp-u-${Date.now()}`,
      role: 'USER',
      message: trimmed,
    };
    setMessages((prev) => [...prev, optimisticUser]);

    try {
      const res = await api.post<{
        reply: string;
        messageId: string;
        dataPeriod: string;
        providerUsed: string;
        isFallback: boolean;
      }>('/ai/assistant', { message: trimmed });

      setMessages((prev) => [
        ...prev,
        {
          id: res.messageId,
          role: 'ASSISTANT',
          message: res.reply,
          dataPeriod: res.dataPeriod,
          providerUsed: res.providerUsed,
          isFallback: res.isFallback,
        },
      ]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Assistant query failed.', 'error');
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendQuestion(input);
  };

  const handleClear = async () => {
    try {
      await api.del('/ai/history');
      setMessages([]);
      showToast('Conversation history cleared.', 'info');
    } catch {
      showToast('Failed to clear history.', 'error');
    }
  };

  if (loading) return <LoadingSpinner label="Loading AI Financial Assistant..." />;

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy-900 text-teal-400">
            <Bot className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-navy-900">AI Financial Assistant</h2>
            <p className="text-xs text-slate-500">
              Read-only queries over your authorized business records • Mode:{' '}
              {capabilities?.aiConfigured
                ? capabilities.aiProvider.toUpperCase()
                : 'Rule-Based Query Engine Fallback'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleClear}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
        >
          <Trash2 className="h-3.5 w-3.5" /> Clear History
        </button>
      </div>

      <div className="flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs text-navy-900">
        <Shield className="h-4 w-4 shrink-0 text-blue-600" />
        <span>
          Strict read-only access: The assistant inspects only your logged-in business data and
          cannot modify or delete any financial records.
        </span>
      </div>

      {/* Quick Prompts */}
      <div className="flex flex-wrap gap-2">
        {SUGGESTED_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={sending}
            onClick={() => sendQuestion(q)}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-navy-900 transition hover:border-teal-400 hover:bg-teal-50/50"
          >
            <Sparkles className="h-3 w-3 text-teal-600" />
            {q}
          </button>
        ))}
      </div>

      {/* Chat Messages */}
      <div className="flex min-h-[380px] flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5">
        {messages.length === 0 ? (
          <div className="my-auto py-12 text-center text-sm text-slate-500">
            Ask a question below or pick a quick prompt above to analyze your live invoices,
            expenses, and compliance tasks.
          </div>
        ) : (
          messages.map((m) => (
            <div
              key={m.id}
              className={`flex ${m.role === 'USER' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-2xl rounded-2xl px-4 py-3 text-sm ${
                  m.role === 'USER'
                    ? 'bg-navy-900 text-white'
                    : 'border border-slate-200 bg-slate-50 text-slate-800'
                }`}
              >
                <div className="whitespace-pre-wrap leading-relaxed">{m.message}</div>
                {m.role === 'ASSISTANT' && (
                  <div className="mt-2 flex flex-wrap gap-3 border-t border-slate-200 pt-1.5 text-[11px] text-slate-500">
                    {m.dataPeriod && <span>Data Period: {m.dataPeriod}</span>}
                    {m.providerUsed && (
                      <span>
                        Source: {m.isFallback ? 'Deterministic Fallback' : m.providerUsed}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Chat Input */}
      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={sending}
          placeholder="Ask about expenses, overdue invoices, cash flow, or compliance tasks..."
          className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-3 text-sm font-bold text-white hover:bg-teal-700 disabled:opacity-50"
        >
          <Send className="h-4 w-4" />
          {sending ? 'Analyzing...' : 'Ask'}
        </button>
      </form>
    </div>
  );
}

