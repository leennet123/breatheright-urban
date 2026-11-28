import { KeyRound, Send, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import {
  askAssistant,
  getRuntimeMode,
  getSessionGeminiKey,
  setSessionGeminiKey,
} from '../api.ts';
import type {
  AirQualityReport,
  AssistantResponse,
  SensitivityProfile,
} from '../shared/airTypes.ts';

interface AssistantPanelProps {
  report: AirQualityReport;
  profile: SensitivityProfile;
}

interface AssistantTurn {
  id: string;
  question: string;
  location: string;
  profile: SensitivityProfile;
  response: AssistantResponse;
}

const STARTER_PROMPTS = [
  'Is 6:30 PM safe for a 40-minute jog?',
  'When should I open windows for fresh air?',
  'Do I need a mask for my evening commute?',
  'When is the peak pollution hour today?',
];

export function AssistantPanel({ report, profile }: AssistantPanelProps) {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<AssistantTurn[]>([]);
  const [showKeyConfig, setShowKeyConfig] = useState(false);
  const [geminiKeyInput, setGeminiKeyInput] = useState(() => getSessionGeminiKey());
  const [hasSessionKey, setHasSessionKey] = useState(() => Boolean(getSessionGeminiKey()));

  // Reset conversation turns when location changes so old city metrics aren't confused with new city
  useEffect(() => {
    setHistory([]);
    setError(null);
  }, [report.location_name]);

  async function submitQuestion(rawQuestion: string) {
    const trimmed = rawQuestion.trim();
    if (trimmed.length < 3) return;

    setLoading(true);
    setError(null);
    try {
      const result = await askAssistant({
        latitude: report.latitude,
        longitude: report.longitude,
        location_name: report.location_name,
        profile,
        question: trimmed,
        report,
      });
      setHistory((prev) => [
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          question: trimmed,
          location: report.location_name,
          profile,
          response: result,
        },
        ...prev.slice(0, 4),
      ]);
      setQuestion('');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not reach the air assistant right now. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  }

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    void submitQuestion(question);
  }

  function handleSaveKey(e: FormEvent) {
    e.preventDefault();
    setSessionGeminiKey(geminiKeyInput);
    setHasSessionKey(Boolean(geminiKeyInput.trim()));
    setShowKeyConfig(false);
  }

  const isStaticMode = getRuntimeMode() === 'static';

  return (
    <section
      id="assistant"
      className="bg-white border border-slate-200 rounded-xl p-6"
      aria-labelledby="assistant-heading"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
        <div>
          <h2 id="assistant-heading" className="text-lg font-semibold text-slate-900">
            Ask the Air Assistant
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Answers are grounded strictly in {report.location_name}&apos;s live readings and 24-hour forecast.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span className="text-xs text-slate-500 font-mono">
            Active profile: {profile.replace(/_/g, ' ')}
          </span>
          {isStaticMode && (
            <button
              type="button"
              onClick={() => setShowKeyConfig((v) => !v)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{hasSessionKey ? 'Gemini Key Active' : 'Add Gemini Key'}</span>
            </button>
          )}
          {history.length > 0 && (
            <button
              type="button"
              onClick={() => setHistory([])}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Clear</span>
            </button>
          )}
        </div>
      </div>

      {showKeyConfig && (
        <form
          onSubmit={handleSaveKey}
          className="mb-4 p-4 rounded-lg border border-slate-200 bg-slate-50 space-y-2.5"
        >
          <div className="text-xs text-slate-700">
            <strong className="font-semibold text-slate-900">Optional Browser Gemini Key:</strong>{' '}
            This static deployment runs the deterministic rule engine by default. You can optionally
            supply a Gemini API key (stored only in this tab&apos;s{' '}
            <code className="font-mono">sessionStorage</code>) for live LLM responses.
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="password"
              value={geminiKeyInput}
              onChange={(e) => setGeminiKeyInput(e.target.value)}
              placeholder="Paste Gemini API key (leave empty to clear)"
              className="flex-1 min-w-0 px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
            />
            <button
              type="submit"
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer"
            >
              Save for Tab
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap gap-2 mb-4" aria-label="Suggested questions">
        {STARTER_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            disabled={loading}
            onClick={() => {
              setQuestion(prompt);
              void submitQuestion(prompt);
            }}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            {prompt}
          </button>
        ))}
      </div>

      <form onSubmit={handleFormSubmit} className="flex flex-col sm:flex-row gap-3">
        <label htmlFor="assistant-question" className="sr-only">
          Ask a question about local air quality
        </label>
        <input
          id="assistant-question"
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="e.g., Is 6:30 PM safe for a 40-minute jog if I have mild asthma?"
          maxLength={500}
          className="flex-1 min-w-0 px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
        />
        <button
          type="submit"
          disabled={loading || question.trim().length < 3}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Send className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{loading ? 'Analyzing...' : 'Ask Assistant'}</span>
        </button>
      </form>

      <div aria-live="polite" className="mt-5 space-y-5">
        {error && (
          <p className="text-sm font-medium text-red-700 pt-3 border-t border-slate-200">
            {error}
          </p>
        )}

        {history.map((turn) => (
          <article key={turn.id} className="pt-5 border-t border-slate-200 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-900">
                Q: {turn.question}
              </p>
              <span className="text-[11px] font-mono text-slate-500">
                {turn.location} · {turn.profile.replace(/_/g, ' ')}
              </span>
            </div>

            {turn.response.notice && (
              <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
                {turn.response.notice}
              </p>
            )}

            <p className="text-[15px] leading-relaxed text-slate-800 max-w-4xl">
              {turn.response.answer}
            </p>

            <div>
              <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
                Practical Actions
              </h3>
              <ul className="space-y-1.5 text-sm text-slate-700 list-disc pl-5">
                {turn.response.recommended_actions.map((action) => (
                  <li key={action}>{action}</li>
                ))}
              </ul>
            </div>

            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <div className="font-mono tabular-nums">
                <span className="font-semibold text-slate-700">Cited metrics: </span>
                {turn.response.cited_metrics.join(' · ')}
              </div>
              <span>{turn.response.mode}</span>
            </div>

            <p className="text-xs text-slate-500">{turn.response.disclaimer}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
