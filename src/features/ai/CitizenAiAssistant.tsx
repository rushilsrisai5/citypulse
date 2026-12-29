import { AlertCircle, Bot, CheckCircle2, Send, Sparkles } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { SourceBadge } from '../../components/ui/PanelCard';
import { useAuth } from '../authentication/useAuth';
import type { CitizenComplaint, ComplaintCategory } from '../complaints/types';
import { runCitizenAssistant } from './cityAiService';
import type { AiInferenceResult, CitizenAssistantResponse } from './types';

interface CitizenAiAssistantProps {
  draftTitle?: string;
  draftDescription?: string;
  draftLocation?: string;
  declaredCategory?: ComplaintCategory;
  onApplySuggestedCategory?: (category: ComplaintCategory) => void;
  ownSelectedComplaint?: Pick<
    CitizenComplaint,
    'complaintId' | 'title' | 'category' | 'status' | 'location'
  > | null;
}

const CITIZEN_QUICK_PROMPTS = [
  'What category fits my issue?',
  'How does complaint status tracking work?',
  'What details help officers resolve complaints faster?',
] as const;

export function CitizenAiAssistant({
  draftTitle = '',
  draftDescription = '',
  draftLocation = '',
  declaredCategory,
  onApplySuggestedCategory,
  ownSelectedComplaint = null,
}: CitizenAiAssistantProps) {
  const { user, role, accountStatus } = useAuth();
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [responseState, setResponseState] = useState<{
    complaintId: string | null;
    result: AiInferenceResult<CitizenAssistantResponse>;
  } | null>(null);

  const selectedComplaintId = ownSelectedComplaint?.complaintId ?? null;
  const response =
    responseState && responseState.complaintId === selectedComplaintId
      ? responseState.result
      : null;

  const askAssistant = async (promptText: string) => {
    setError(null);
    setLoading(true);
    try {
      const result = await runCitizenAssistant(
        {
          uid: user?.uid ?? null,
          role,
          accountStatus,
        },
        {
          question: promptText,
          draftTitle,
          draftDescription,
          draftLocation,
          declaredCategory,
          ownSelectedComplaint,
        },
        {
          getIdToken: user ? () => user.getIdToken() : undefined,
        },
      );

      if (!result.ok) {
        setError(result.error);
        setResponseState(null);
        return;
      }
      setResponseState({ complaintId: selectedComplaintId, result });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to reach Citizen AI Assistant right now.',
      );
      setResponseState(null);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const promptText =
      question.trim() ||
      (ownSelectedComplaint
        ? `Explain status for my complaint ${ownSelectedComplaint.complaintId}`
        : 'Analyze my complaint draft');
    void askAssistant(promptText);
  };

  return (
    <section
      aria-label="Citizen AI Assistant"
      className="rounded-xl border border-slate-200 bg-white shadow-xs"
    >
      <div className="border-b border-slate-100 px-5 py-4">
        <div className="flex flex-wrap items-center gap-2">
          <Bot className="h-4 w-4 text-violet-600" aria-hidden="true" />
          <h2 className="text-base font-semibold text-slate-900">
            Citizen AI Assistant
          </h2>
          <SourceBadge label="AI ADVISORY" />
          <SourceBadge
            label={
              response?.provenance.mode === 'external_ai'
                ? 'EXTERNAL API'
                : 'AI FALLBACK'
            }
          />
        </div>
        <p className="mt-1 text-xs text-slate-500">
          Complaint categorization help, submission tips, and CityPulse tracking
          guidance. Advisory only — never modifies Firestore records.
        </p>
      </div>

      <div className="space-y-3.5 p-5 text-xs">
        <div className="flex flex-wrap gap-1.5">
          {ownSelectedComplaint ? (
            <>
              <button
                type="button"
                disabled={loading}
                onClick={() => {
                  const statusPrompt =
                    'Explain the status and resolution of this complaint.';
                  setQuestion(statusPrompt);
                  void askAssistant(statusPrompt);
                }}
                className="rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-1.5 text-[11px] font-semibold text-violet-800 hover:bg-violet-100 disabled:opacity-60"
              >
                Explain selected complaint status
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => {
                  const workflowPrompt = 'How does complaint status tracking work?';
                  setQuestion(workflowPrompt);
                  void askAssistant(workflowPrompt);
                }}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:border-violet-200 hover:bg-violet-50 hover:text-violet-800 disabled:opacity-60"
              >
                How does complaint status tracking work?
              </button>
            </>
          ) : (
            CITIZEN_QUICK_PROMPTS.map((preset) => (
              <button
                key={preset}
                type="button"
                disabled={loading}
                onClick={() => {
                  setQuestion(preset);
                  void askAssistant(preset);
                }}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:border-violet-200 hover:bg-violet-50 hover:text-violet-800 disabled:opacity-60"
              >
                {preset}
              </button>
            ))
          )}
        </div>

        <form onSubmit={handleSubmit} className="flex gap-2">
          <label htmlFor="citizen-ai-prompt" className="sr-only">
            Ask Citizen AI Assistant
          </label>
          <input
            id="citizen-ai-prompt"
            type="text"
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            placeholder={
              ownSelectedComplaint
                ? 'Ask about this complaint status or CityPulse...'
                : 'Describe your issue or ask how CityPulse works...'
            }
            disabled={loading}
            className="min-h-10 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-violet-600 focus:outline-2 focus:outline-offset-0 focus:outline-violet-600"
          />
          <button
            type="submit"
            disabled={loading}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-2 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-60"
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            {loading ? 'Analyzing...' : 'Ask'}
          </button>
        </form>

        {error ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-rose-800"
          >
            <AlertCircle
              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600"
              aria-hidden="true"
            />
            <span>{error}</span>
          </div>
        ) : null}

        {response ? (
          <div className="space-y-3 rounded-lg border border-violet-200 bg-violet-50/50 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
              <span className="inline-flex items-center gap-1 font-semibold text-violet-900">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                {response.provenance.providerLabel}
              </span>
              <span>{response.provenance.generatedAtIst}</span>
            </div>

            <p className="leading-relaxed text-slate-800">
              {response.data.answer}
            </p>

            {response.data.intent === 'categorization' &&
            response.data.recommendedCategory ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-violet-200 bg-white px-3 py-2">
                <div>
                  <span className="text-[11px] text-slate-500">
                    Suggested Category:{' '}
                  </span>
                  <span className="font-semibold text-slate-900">
                    {response.data.recommendedCategory}
                  </span>
                  {response.data.recommendedIssueType ? (
                    <span className="text-slate-600">
                      {' '}
                      · {response.data.recommendedIssueType}
                    </span>
                  ) : null}
                  {response.data.recommendedDepartment ||
                  response.data.recommendationConfidence ? (
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {response.data.recommendedDepartment
                        ? `Dept: ${response.data.recommendedDepartment}`
                        : ''}
                      {response.data.recommendedDepartment &&
                      response.data.recommendationConfidence
                        ? ' · '
                        : ''}
                      {response.data.recommendationConfidence
                        ? `${response.data.recommendationConfidence} confidence`
                        : ''}
                    </p>
                  ) : null}
                </div>

                {onApplySuggestedCategory &&
                response.data.recommendedCategory !== declaredCategory ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (response.data.recommendedCategory) {
                        onApplySuggestedCategory(response.data.recommendedCategory);
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-violet-300 bg-violet-50 px-2.5 py-1 text-[11px] font-semibold text-violet-800 hover:bg-violet-100"
                  >
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    Apply {response.data.recommendedCategory}
                  </button>
                ) : null}
              </div>
            ) : null}

            {response.data.intent === 'submission_guidance' &&
            response.data.checklist.length > 0 ? (
              <ul className="list-disc space-y-1 pl-4 text-[11px] text-slate-600">
                {response.data.checklist.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            ) : null}

            <p className="text-[11px] text-slate-500">
              {response.provenance.fallbackReason ?? response.data.scopeNotice}
            </p>
          </div>
        ) : null}
      </div>
    </section>
  );
}
