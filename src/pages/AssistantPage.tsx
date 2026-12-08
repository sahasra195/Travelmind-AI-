import React, { useEffect, useRef, useState } from 'react';
import { Bot, Loader2, Lock, Send, SlidersHorizontal, Trash2, User } from 'lucide-react';
import { apiDelete, apiGet, apiPost } from '../services/api.ts';
import type { AppPage, ChatMessage, Trip } from '../types/travel.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { usePreferences } from '../context/PreferencesContext.tsx';
import {
  EXPLANATION_STYLES,
  PREFERRED_LANGUAGES,
  type ExplanationStyle,
  type PreferredLanguage,
} from '../shared/preferences.ts';

interface AssistantPageProps {
  onNavigate: (page: AppPage) => void;
  onRequireAuth?: () => void;
}

const STARTER_PROMPTS = [
  'Suggest a realistic 5-day budget breakdown for Lisbon in spring.',
  'How should I prepare for high altitude in Cusco & Sacred Valley?',
  'Recommend walkable neighborhoods and local food markets in Kyoto.',
  'How can I adjust a 4-day itinerary for a rainy afternoon?',
];

export const AssistantPage: React.FC<AssistantPageProps> = ({ onNavigate, onRequireAuth }) => {
  const { user, loading: authLoading } = useAuth();
  const { preferences } = usePreferences();

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [selectedTripId, setSelectedTripId] = useState<string>('');
  const [languageOverride, setLanguageOverride] = useState<PreferredLanguage | ''>('');
  const [styleOverride, setStyleOverride] = useState<ExplanationStyle | ''>('');

  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setLoading(false);
      return;
    }

    Promise.all([
      apiGet<{ messages: ChatMessage[] }>('/api/assistant/history?sessionId=default', true),
      apiGet<{ trips: Trip[] }>('/api/trips', true),
    ])
      .then(([histRes, tripsRes]) => {
        setMessages(histRes.messages);
        setTrips(tripsRes.trips);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Unable to load assistant.');
      })
      .finally(() => setLoading(false));
  }, [user, authLoading]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const activeTrip = selectedTripId
    ? trips.find((t) => String(t.id) === selectedTripId) || null
    : null;

  const effectiveLanguage =
    languageOverride ||
    (activeTrip?.language as PreferredLanguage | undefined) ||
    preferences.language;
  const effectiveStyle =
    styleOverride ||
    (activeTrip?.explanationStyle as ExplanationStyle | undefined) ||
    preferences.explanationStyle;
  const effectiveCurrency = activeTrip?.currency || preferences.preferredCurrency;
  const effectiveFood = activeTrip?.foodPref || preferences.foodPreference;
  const effectivePace = activeTrip?.travelPace || preferences.travelPace;

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || sending) return;

    setSending(true);
    setError(null);
    setInput('');

    const optimisticUserMsg: ChatMessage = {
      id: Date.now(),
      sessionId: 'default',
      role: 'user',
      content: trimmed,
      tripContextId: selectedTripId ? Number(selectedTripId) : null,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUserMsg]);

    try {
      const res = await apiPost<{ userMessage: ChatMessage; assistantMessage: ChatMessage }>(
        '/api/assistant/chat',
        {
          message: trimmed,
          sessionId: 'default',
          tripContextId: selectedTripId ? Number(selectedTripId) : null,
          ...(languageOverride ? { languageOverride } : {}),
          ...(styleOverride ? { explanationStyleOverride: styleOverride } : {}),
        }
      );

      setMessages((prev) => [
        ...prev.filter((m) => m.id !== optimisticUserMsg.id),
        res.userMessage,
        res.assistantMessage,
      ]);
    } catch (err: unknown) {
      setMessages((prev) => prev.filter((m) => m.id !== optimisticUserMsg.id));
      setInput((curr) => curr || trimmed);
      setError(err instanceof Error ? err.message : 'Assistant request failed.');
    } finally {
      setSending(false);
    }
  };

  const handleClear = async () => {
    try {
      await apiDelete('/api/assistant/history?sessionId=default');
      setMessages([]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to clear conversation.');
    }
  };

  if (!authLoading && !user) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-20 text-center space-y-5">
        <div className="h-12 w-12 rounded-2xl bg-[#E0F2FE] text-[#2563EB] flex items-center justify-center mx-auto">
          <Lock className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="font-display text-2xl font-bold text-[#0F172A]">
          Sign In to Chat with TravelMind AI Assistant
        </h1>
        <p className="text-sm text-slate-600">
          Ask questions about destinations, budgets, transit, packing, and your saved trips with
          persistent conversation history.
        </p>
        <button
          type="button"
          onClick={() => (onRequireAuth ? onRequireAuth() : onNavigate('auth'))}
          className="px-6 py-3 rounded-xl bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#1D4ED8]"
        >
          Sign In / Create Account
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-sm font-semibold text-[#2563EB]">Gemini Conversational Advisor</p>
          <h1 className="font-display text-3xl font-bold text-[#0F172A]">AI Travel Assistant</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={languageOverride || effectiveLanguage}
            onChange={(e) => setLanguageOverride(e.target.value as PreferredLanguage)}
            aria-label="Assistant reply language"
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-[#0F172A]"
          >
            {PREFERRED_LANGUAGES.map((l) => (
              <option key={l} value={l}>
                Lang: {l}
              </option>
            ))}
          </select>

          <select
            value={styleOverride || effectiveStyle}
            onChange={(e) => setStyleOverride(e.target.value as ExplanationStyle)}
            aria-label="Assistant explanation style"
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-[#0F172A]"
          >
            {EXPLANATION_STYLES.map((s) => (
              <option key={s} value={s}>
                Style: {s}
              </option>
            ))}
          </select>

          {trips.length > 0 && (
            <select
              value={selectedTripId}
              onChange={(e) => setSelectedTripId(e.target.value)}
              aria-label="Attach saved trip context"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-[#0F172A]"
            >
              <option value="">General Travel Advice</option>
              {trips.map((t) => (
                <option key={t.id} value={String(t.id)}>
                  Context: {t.destinationName} ({t.departureDate})
                </option>
              ))}
            </select>
          )}
          {messages.length > 0 && (
            <button
              type="button"
              onClick={handleClear}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:text-rose-600 hover:bg-rose-50"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Clear Chat</span>
            </button>
          )}
        </div>
      </div>

      {/* Active Preference Alignment Bar */}
      <div className="rounded-2xl bg-[#F0F9FF] border border-[#BAE6FD] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#0369A1]">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <SlidersHorizontal className="h-3.5 w-3.5 text-[#2563EB]" aria-hidden="true" />
          <span className="font-semibold text-[#0F172A]">Active Context:</span>
          <span>{effectiveLanguage}</span>
          <span>·</span>
          <span>{effectiveStyle} style</span>
          <span>·</span>
          <span>{effectiveCurrency}</span>
          <span>·</span>
          <span>{effectiveFood}</span>
          <span>·</span>
          <span>{effectivePace} pace</span>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('profile')}
          className="font-semibold text-[#2563EB] hover:underline"
        >
          Edit Profile Defaults
        </button>
      </div>

      {/* Chat Container */}
      <div className="sky-card rounded-3xl border border-[#E0F2FE] flex flex-col h-[560px] overflow-hidden">
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {loading ? (
            <div className="space-y-4 animate-pulse">
              <div className="h-14 w-2/3 bg-[#F0F9FF] rounded-2xl" />
              <div className="h-16 w-1/2 bg-slate-100 rounded-2xl ml-auto" />
            </div>
          ) : messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center space-y-5 px-4">
              <div className="h-12 w-12 rounded-2xl bg-[#E0F2FE] text-[#2563EB] flex items-center justify-center">
                <Bot className="h-6 w-6" aria-hidden="true" />
              </div>
              <div className="space-y-1.5 max-w-md">
                <h2 className="font-display text-lg font-bold text-[#0F172A]">
                  Ask Anything About Your Journey
                </h2>
                <p className="text-sm text-slate-600">
                  Replies adapt automatically to your {effectiveLanguage} ({effectiveStyle})
                  communication preference, {effectiveCurrency} currency estimates, and dietary/pace
                  needs.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full max-w-2xl">
                {STARTER_PROMPTS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => sendMessage(p)}
                    className="text-left rounded-xl border border-[#E0F2FE] bg-[#F8FAFC] hover:bg-[#F0F9FF] px-4 py-3 text-xs font-medium text-[#0F172A] transition-colors"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex items-start gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  {!isUser && (
                    <span className="h-8 w-8 rounded-xl bg-[#E0F2FE] text-[#2563EB] flex items-center justify-center shrink-0">
                      <Bot className="h-4 w-4" aria-hidden="true" />
                    </span>
                  )}
                  <div
                    className={`max-w-[80%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                      isUser
                        ? 'bg-[#2563EB] text-white'
                        : 'bg-[#F8FAFC] border border-[#E0F2FE] text-[#0F172A]'
                    }`}
                  >
                    {msg.content}
                  </div>
                  {isUser && (
                    <span className="h-8 w-8 rounded-xl bg-[#0F172A] text-white flex items-center justify-center shrink-0">
                      <User className="h-4 w-4" aria-hidden="true" />
                    </span>
                  )}
                </div>
              );
            })
          )}

          {sending && (
            <div className="flex items-center gap-3 text-xs text-slate-500">
              <span className="h-8 w-8 rounded-xl bg-[#E0F2FE] text-[#2563EB] flex items-center justify-center">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              </span>
              <span>TravelMind AI is thinking ({effectiveLanguage})...</span>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {error && (
          <div className="mx-6 mb-2 rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(input);
          }}
          className="border-t border-[#E0F2FE] p-4 bg-white flex items-center gap-3"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about destinations, budgets, transit, packing, or itinerary tweaks..."
            aria-label="Message TravelMind AI Assistant"
            className="flex-1 rounded-xl border border-slate-200 px-4 py-2.5 text-sm text-[#0F172A] focus:outline-none focus:border-[#38BDF8] focus:ring-2 focus:ring-[#E0F2FE]"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#1D4ED8] disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            <span>Send</span>
          </button>
        </form>
      </div>
    </div>
  );
};
