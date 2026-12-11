import { useState } from 'react';
import { Send, RotateCcw } from 'lucide-react';
import { apiRequest } from '../api';
import type { AuthUser } from '../types';

interface AssistantViewProps {
  user: AuthUser;
}

interface ChatMessage {
  role: 'user' | 'model';
  text: string;
}

const ADMIN_PROMPTS = [
  'Review our current low-stock parts and suggest a priority supplier reorder checklist.',
  'Draft a clear customer update for a vehicle in Bay 1 needing front brake pads at 4.5mm.',
  'Diagnose intermittent turbo boost lag above 2,800 RPM on a 2022 Hyundai Creta SX Turbo.',
  'Recommend a 40,000 km periodic service checklist for a petrol sedan.',
];

const CLIENT_PROMPTS = [
  'What should I expect during a 15,000 km general periodic bike service?',
  'My front brakes squeal softly at low speed in wet weather — is it urgent?',
  'How often should synthetic 5W-30 engine oil be replaced for city driving?',
  'Explain what a Digital Vehicle Inspection checks before long highway trips.',
];

export function AssistantView({ user }: AssistantViewProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const quickPrompts = user.role === 'ADMIN' ? ADMIN_PROMPTS : CLIENT_PROMPTS;

  async function sendPrompt(text: string) {
    const clean = text.trim();
    if (!clean || loading) return;

    const nextHistory: ChatMessage[] = [...messages, { role: 'user', text: clean }];
    setMessages(nextHistory);
    setInput('');
    setError('');
    setLoading(true);

    try {
      const res = await apiRequest<{ reply: string }>('/api/ai/assistant', {
        method: 'POST',
        body: {
          prompt: clean,
          history: messages,
        },
      });
      setMessages([...nextHistory, { role: 'model', text: res.reply }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach the AI assistant.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#11161C] dark:text-[#F1F5F9]">HORNET95 Technical Assistant</h1>
          <p className="text-sm text-[#475467] dark:text-[#94A3B8] mt-0.5">
            Server-side diagnostic troubleshooting, service checklist planning, and customer update drafting.
          </p>
        </div>

        {messages.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setMessages([]);
              setError('');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#475467] dark:text-[#CBD5E1] bg-white dark:bg-[#141A22] border border-[#D0D5DD] dark:border-[#2E3A4A] hover:text-[#11161C] dark:hover:text-white rounded-md cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Thread
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {quickPrompts.map((prompt) => (
          <button
            key={prompt}
            type="button"
            disabled={loading}
            onClick={() => sendPrompt(prompt)}
            className="text-left p-4 bg-white dark:bg-[#141A22] border border-[#E2E6EA] dark:border-[#242E3B] hover:border-[#D9531E] dark:hover:border-[#D9531E] rounded-lg text-xs text-[#344054] dark:text-[#CBD5E1] leading-relaxed transition-colors cursor-pointer disabled:opacity-60"
          >
            {prompt}
          </button>
        ))}
      </div>

      {error && (
        <div className="bg-[#FEF2F2] dark:bg-[#2C1417] border border-[#FECACA] dark:border-[#7F1D1D] rounded-md px-4 py-3 text-sm text-[#B91C1C] dark:text-[#FCA5A5]">
          {error}
        </div>
      )}

      <div className="bg-white dark:bg-[#141A22] border border-[#E2E6EA] dark:border-[#242E3B] rounded-lg flex flex-col min-h-[380px]">
        <div className="flex-1 p-6 space-y-5 overflow-y-auto max-h-[520px]">
          {messages.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <p className="text-sm font-medium text-[#11161C] dark:text-white">Ready for automotive or workshop questions</p>
              <p className="text-xs text-[#667085] dark:text-[#94A3B8] max-w-md mx-auto">
                Ask about car or motorcycle diagnostics, maintenance intervals, reorder priorities, or customer update wording.
              </p>
            </div>
          ) : (
            messages.map((msg, idx) => (
              <div
                key={idx}
                className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div className="text-[11px] font-semibold text-[#667085] dark:text-[#94A3B8] mb-1">
                  {msg.role === 'user' ? user.name : 'HORNET95 Assistant'}
                </div>
                <div
                  className={`max-w-[85%] rounded-lg px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                    msg.role === 'user'
                      ? 'bg-[#11161C] dark:bg-[#D9531E] text-white'
                      : 'bg-[#F8F9FA] dark:bg-[#0F141B] border border-[#E2E6EA] dark:border-[#242E3B] text-[#11161C] dark:text-[#F1F5F9]'
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            ))
          )}

          {loading && (
            <div className="text-xs text-[#667085] dark:text-[#94A3B8] animate-pulse">Analyzing technical context...</div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendPrompt(input);
          }}
          className="p-4 border-t border-[#EEF1F4] dark:border-[#242E3B] flex items-center gap-3"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Describe a vehicle symptom or ask a workshop operations question..."
            className="flex-1 px-3.5 py-2.5 text-sm bg-[#F8F9FA] dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md focus:outline-none focus:border-[#D9531E]"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-white bg-[#D9531E] hover:bg-[#C04616] rounded-md cursor-pointer disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            Send
          </button>
        </form>
      </div>
    </div>
  );
}
