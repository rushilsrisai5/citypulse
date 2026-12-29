import {
  AlertCircle,
  Bot,
  CheckCircle2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DemoDataBanner } from '../components/dashboard/DemoDataBanner';
import { DataStateNotice } from '../components/ui/DataStateNotice';
import {
  PanelCard,
  SeverityBadge,
  SourceBadge,
} from '../components/ui/PanelCard';
import { DEMO_SNAPSHOT_TIMESTAMP } from '../data/vijayawadaData';
import {
  buildDepartmentPerformanceSummaryDeterministic,
  buildOfficerComplaintSummaryDeterministic,
} from '../features/ai/cityAiEngine';
import {
  getAiProviderStatus,
  runDepartmentPerformanceSummary,
  runOfficerComplaintSummary,
} from '../features/ai/cityAiService';
import type {
  AiInferenceResult,
  DepartmentPerformanceAiResult,
  OfficerComplaintSummaryResult,
  PreferredAiProvider,
} from '../features/ai/types';
import { useAuth } from '../features/authentication/useAuth';
import { COMPLAINT_STATUS_META } from '../features/complaints/types';
import { useLiveComplaints } from '../features/complaints/useLiveComplaints';
import {
  listActiveDepartments,
  type ActiveDepartmentSummary,
} from '../features/dispatches/dispatchService';
import { DISPATCH_PRIORITY_META } from '../features/dispatches/types';
import { useLiveDispatches } from '../features/dispatches/useLiveDispatches';

const SIMULATED_FORECAST_SERIES = [
  { horizon: 'Now', baselineCongestion: 46, projectedCongestion: 46, aqiProjection: 84 },
  { horizon: '+1h', baselineCongestion: 49, projectedCongestion: 54, aqiProjection: 87 },
  { horizon: '+2h', baselineCongestion: 53, projectedCongestion: 62, aqiProjection: 91 },
  { horizon: '+4h', baselineCongestion: 61, projectedCongestion: 74, aqiProjection: 98 },
  { horizon: '+6h', baselineCongestion: 58, projectedCongestion: 69, aqiProjection: 94 },
];

export function AiIntelligencePage() {
  const { user, role, departmentId, accountStatus } = useAuth();
  const {
    complaints,
    loading: complaintsLoading,
    error: complaintsError,
  } = useLiveComplaints();
  const {
    dispatches,
    loading: dispatchesLoading,
    error: dispatchesError,
    scope: dispatchScope,
  } = useLiveDispatches();

  const [departments, setDepartments] = useState<ActiveDepartmentSummary[]>([]);
  const [preferredProvider, setPreferredProvider] =
    useState<PreferredAiProvider>('auto');
  const [selectedComplaintId, setSelectedComplaintId] = useState<string>('');

  const [perfRefreshBusy, setPerfRefreshBusy] = useState(false);
  const [perfError, setPerfError] = useState<string | null>(null);
  const [perfInference, setPerfInference] =
    useState<AiInferenceResult<DepartmentPerformanceAiResult> | null>(null);

  const [complaintAiBusy, setComplaintAiBusy] = useState(false);
  const [complaintAiError, setComplaintAiError] = useState<string | null>(null);
  const [complaintAiInference, setComplaintAiInference] =
    useState<AiInferenceResult<OfficerComplaintSummaryResult> | null>(null);

  useEffect(() => {
    let active = true;
    listActiveDepartments()
      .then((list) => {
        if (active) setDepartments(list);
      })
      .catch(() => {
        // Optional enrichment only; deterministic fallback uses departmentId when unreadable.
      });
    return () => {
      active = false;
    };
  }, []);

  const providerStatus = useMemo(
    () => getAiProviderStatus({ preferredProvider }),
    [preferredProvider],
  );

  const baselinePerformance = useMemo(
    () =>
      buildDepartmentPerformanceSummaryDeterministic({
        role,
        departmentId,
        complaints,
        dispatches,
        departments,
        dispatchScope,
      }),
    [role, departmentId, complaints, dispatches, departments, dispatchScope],
  );

  const displayedPerformance = perfInference?.data ?? baselinePerformance;
  const activePerfMode = perfInference?.provenance.mode ?? providerStatus.mode;

  const selectedComplaint = useMemo(() => {
    if (complaints.length === 0) return null;
    return (
      complaints.find((c) => c.complaintId === selectedComplaintId) ?? complaints[0]
    );
  }, [complaints, selectedComplaintId]);

  const linkedDispatchForSelected = useMemo(() => {
    if (!selectedComplaint) return null;
    return (
      dispatches.find(
        (d) =>
          d.incidentId === selectedComplaint.complaintId &&
          d.status !== 'cancelled',
      ) ?? null
    );
  }, [dispatches, selectedComplaint]);

  const baselineComplaintSummary = useMemo(() => {
    if (!selectedComplaint) return null;
    return buildOfficerComplaintSummaryDeterministic({
      complaint: selectedComplaint,
      linkedDispatch: linkedDispatchForSelected,
    });
  }, [selectedComplaint, linkedDispatchForSelected]);

  const activeComplaintInference =
    complaintAiInference &&
    selectedComplaint &&
    complaintAiInference.data.complaintId === selectedComplaint.complaintId
      ? complaintAiInference
      : null;

  const displayedComplaintSummary =
    activeComplaintInference?.data ?? baselineComplaintSummary;

  const handleRefreshPerformanceAi = async () => {
    setPerfRefreshBusy(true);
    setPerfError(null);
    try {
      const result = await runDepartmentPerformanceSummary(
        {
          uid: user?.uid ?? null,
          role,
          accountStatus,
          departmentId,
        },
        {
          role,
          departmentId,
          complaints,
          dispatches,
          departments,
          dispatchScope,
        },
        {
          preferredProvider,
          getIdToken: user ? () => user.getIdToken() : undefined,
        },
      );

      if (!result.ok) {
        setPerfError(result.error);
        return;
      }
      setPerfInference(result);
    } catch (err) {
      setPerfError(
        err instanceof Error
          ? err.message
          : 'Unable to run department performance AI summary.',
      );
    } finally {
      setPerfRefreshBusy(false);
    }
  };

  const handleAnalyzeSelectedComplaint = async () => {
    if (!selectedComplaint) return;
    setComplaintAiBusy(true);
    setComplaintAiError(null);
    try {
      const result = await runOfficerComplaintSummary(
        {
          uid: user?.uid ?? null,
          role,
          accountStatus,
          departmentId,
        },
        {
          complaint: selectedComplaint,
          linkedDispatch: linkedDispatchForSelected,
        },
        {
          preferredProvider,
          getIdToken: user ? () => user.getIdToken() : undefined,
        },
      );
      if (!result.ok) {
        setComplaintAiError(result.error);
        return;
      }
      setComplaintAiInference(result);
    } catch (err) {
      setComplaintAiError(
        err instanceof Error
          ? err.message
          : 'Unable to analyze selected complaint.',
      );
    } finally {
      setComplaintAiBusy(false);
    }
  };

  const liveDataLoading = complaintsLoading || dispatchesLoading;
  const liveDataError = complaintsError || dispatchesError;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              AI Intelligence
            </h1>
            <SourceBadge label="LIVE DATABASE" />
            <SourceBadge label="AI ADVISORY" />
            <SourceBadge
              label={
                activePerfMode === 'external_ai' ? 'EXTERNAL API' : 'AI FALLBACK'
              }
            />
            <SourceBadge label="SIMULATED" />
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Authorized complaint triage, priority scoring, department performance
            summaries, and clearly separated simulated planning forecasts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label
            htmlFor="ai-provider-select"
            className="text-xs font-medium text-slate-600"
          >
            LLM Preference:
          </label>
          <select
            id="ai-provider-select"
            value={preferredProvider}
            onChange={(event) =>
              setPreferredProvider(event.target.value as PreferredAiProvider)
            }
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-violet-600 focus:outline-none"
          >
            <option value="auto">Auto (Claude / Gemini)</option>
            <option value="claude">Claude Gateway</option>
            <option value="gemini">Gemini Gateway</option>
          </select>
        </div>
      </div>

      <div
        role="status"
        className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-violet-200 bg-violet-50/70 px-4 py-3 text-xs text-slate-800"
      >
        <div className="flex items-start gap-2.5">
          <ShieldCheck
            className="mt-0.5 h-4 w-4 shrink-0 text-violet-700"
            aria-hidden="true"
          />
          <div className="space-y-0.5">
            <p className="font-semibold text-violet-950">
              AI Governance &amp; Provider Posture
            </p>
            <p className="text-slate-700">{providerStatus.statusMessage}</p>
            <p className="text-[11px] text-slate-600">
              Human-in-the-loop enforced: AI never automatically resolves complaints,
              assigns field workers, or alters official dispatch priorities.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <SourceBadge label="AI ADVISORY" />
          <SourceBadge
            label={
              providerStatus.proxyConfigured ? 'EXTERNAL API' : 'AI FALLBACK'
            }
          />
        </div>
      </div>

      <PanelCard
        title="AI Department Performance Summary"
        subtitle={displayedPerformance.scopeLabel}
        sourceLabels={[
          'LIVE DATABASE',
          'AI ADVISORY',
          activePerfMode === 'external_ai' ? 'EXTERNAL API' : 'AI FALLBACK',
        ]}
        action={
          <button
            type="button"
            disabled={perfRefreshBusy || liveDataLoading}
            onClick={() => void handleRefreshPerformanceAi()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-violet-200 bg-violet-50 px-3 py-1.5 text-xs font-semibold text-violet-800 hover:bg-violet-100 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${perfRefreshBusy ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            {perfRefreshBusy ? 'Summarizing...' : 'Refresh AI Summary'}
          </button>
        }
      >
        {liveDataError ? (
          <DataStateNotice
            variant="error"
            title="Live Firestore data unavailable"
            message={liveDataError}
            sourceLabel="UNAVAILABLE"
          />
        ) : liveDataLoading && displayedPerformance.emptyDataset ? (
          <DataStateNotice
            variant="loading"
            title="Loading authorized Firestore metrics"
            message="Retrieving live complaints and department-scoped dispatches before generating AI commentary..."
            sourceLabel="LIVE DATABASE"
          />
        ) : (
          <div className="space-y-4 text-xs">
            {perfError ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-rose-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{perfError}</span>
              </div>
            ) : null}

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="text-[11px] text-slate-500">Citywide Complaints</p>
                <p className="mt-1 text-lg font-bold text-slate-900">
                  {displayedPerformance.complaintTotals.total}
                </p>
                <p className="text-[11px] text-slate-600">
                  {displayedPerformance.complaintTotals.active} active
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="text-[11px] text-slate-500">Resolution Rate</p>
                <p className="mt-1 text-lg font-bold text-slate-900">
                  {displayedPerformance.complaintTotals.resolutionRatePct !== null
                    ? `${displayedPerformance.complaintTotals.resolutionRatePct}%`
                    : '—'}
                </p>
                <p className="text-[11px] text-slate-600">
                  {displayedPerformance.complaintTotals.resolved} resolved
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="text-[11px] text-slate-500">Scoped Dispatches</p>
                <p className="mt-1 text-lg font-bold text-slate-900">
                  {displayedPerformance.dispatchTotals.total}
                </p>
                <p className="text-[11px] text-slate-600">
                  {displayedPerformance.dispatchTotals.activeField} in field
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="text-[11px] text-slate-500">Awaiting Verify</p>
                <p className="mt-1 text-lg font-bold text-slate-900">
                  {displayedPerformance.dispatchTotals.awaitingVerification}
                </p>
                <p className="text-[11px] text-slate-600">
                  {displayedPerformance.dispatchTotals.verifiedResolved} verified
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-violet-200 bg-violet-50/40 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold text-violet-950">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  {perfInference?.provenance.providerLabel ??
                    'Deterministic Grounded Summary (Local Fallback)'}
                </span>
                {perfInference ? (
                  <span className="text-[11px] text-slate-500">
                    Generated {perfInference.provenance.generatedAtIst}
                  </span>
                ) : null}
              </div>

              <p className="mt-2 leading-relaxed text-slate-800">
                {displayedPerformance.executiveSummary}
              </p>

              <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <h3 className="font-semibold text-slate-900">Key Findings</h3>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 text-slate-700">
                    {displayedPerformance.keyFindings.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3 className="font-semibold text-slate-900">
                    Recommended Officer Actions (Human Approval Required)
                  </h3>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 text-slate-700">
                    {displayedPerformance.recommendedOfficerActions.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {displayedPerformance.backlogPrioritySignals.length > 0 ? (
                <div className="mt-4 border-t border-violet-200/70 pt-3">
                  <h3 className="font-semibold text-slate-900">
                    Active Backlog Urgency Signals (Advisory)
                  </h3>
                  <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {displayedPerformance.backlogPrioritySignals.map((sig) => (
                      <div
                        key={sig.complaintId}
                        className="rounded-lg border border-slate-200 bg-white p-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${DISPATCH_PRIORITY_META[sig.recommendedPriority].badgeClass}`}
                          >
                            {DISPATCH_PRIORITY_META[sig.recommendedPriority].label}
                          </span>
                          <span className="font-mono text-[10px] text-slate-500">
                            {sig.status}
                          </span>
                        </div>
                        <p className="mt-1 font-medium text-slate-900">
                          {sig.title}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              <p className="mt-3 text-[11px] text-slate-500">
                {perfInference?.provenance.fallbackReason ??
                  displayedPerformance.dataLimitations.join(' ')}
              </p>
            </div>
          </div>
        )}
      </PanelCard>

      <PanelCard
        title="Officer Complaint Classification, Summary & Priority Workbench"
        subtitle="Inspect live Firestore grievances with AI routing hints before taking manual action on Incidents & Complaints"
        sourceLabels={[
          'LIVE DATABASE',
          'AI ADVISORY',
          activeComplaintInference?.provenance.mode === 'external_ai'
            ? 'EXTERNAL API'
            : 'AI FALLBACK',
        ]}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!selectedComplaint || complaintAiBusy}
              onClick={() => void handleAnalyzeSelectedComplaint()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-60"
            >
              <Bot className="h-3.5 w-3.5" aria-hidden="true" />
              {complaintAiBusy ? 'Analyzing...' : 'Run AI Complaint Triage'}
            </button>
            <Link
              to="/incidents"
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
            >
              Open Triage Queue
            </Link>
          </div>
        }
      >
        {complaintsLoading ? (
          <DataStateNotice
            variant="loading"
            title="Loading live citizen complaints"
            message="Fetching verified grievance records from Firestore..."
            sourceLabel="LIVE DATABASE"
          />
        ) : complaintsError ? (
          <DataStateNotice
            variant="error"
            title="Unable to load live complaints"
            message={complaintsError}
            sourceLabel="UNAVAILABLE"
          />
        ) : complaints.length === 0 || !selectedComplaint || !displayedComplaintSummary ? (
          <DataStateNotice
            variant="empty"
            title="No complaints available for triage analysis"
            message="Submitted citizen grievances will appear here for AI classification, summarization, and priority scoring."
            sourceLabel="LIVE DATABASE"
          />
        ) : (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <label
                htmlFor="ai-complaint-selector"
                className="font-semibold text-slate-800"
              >
                Inspect Complaint:
              </label>
              <select
                id="ai-complaint-selector"
                value={selectedComplaint.complaintId}
                onChange={(event) => setSelectedComplaintId(event.target.value)}
                className="min-w-[260px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-violet-600 focus:outline-none"
              >
                {complaints.map((item) => (
                  <option key={item.complaintId} value={item.complaintId}>
                    {item.title} — [{item.category}] (
                    {COMPLAINT_STATUS_META[item.status].label})
                  </option>
                ))}
              </select>
            </div>

            {complaintAiError ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-rose-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{complaintAiError}</span>
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 lg:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900">
                    {displayedComplaintSummary.headline}
                  </h3>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${COMPLAINT_STATUS_META[selectedComplaint.status].badgeClass}`}
                  >
                    {COMPLAINT_STATUS_META[selectedComplaint.status].label}
                  </span>
                </div>
                <p className="leading-relaxed text-slate-700">
                  {displayedComplaintSummary.factualSummary}
                </p>
                <p className="text-[11px] text-slate-500">
                  {displayedComplaintSummary.locationCoverage}
                </p>
                <p className="flex items-start gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50/70 p-2.5 text-[11px] text-emerald-900">
                  <CheckCircle2
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700"
                    aria-hidden="true"
                  />
                  <span>{displayedComplaintSummary.advisoryNote}</span>
                </p>
              </div>

              <div className="space-y-3 rounded-xl border border-violet-200 bg-violet-50/40 p-4">
                <div>
                  <p className="text-[11px] font-semibold text-slate-500 uppercase">
                    Classification
                  </p>
                  <p className="mt-1 font-semibold text-slate-900">
                    {displayedComplaintSummary.classification.suggestedCategory} ·{' '}
                    {displayedComplaintSummary.classification.issueType}
                  </p>
                  <p className="text-[11px] text-slate-600">
                    Department:{' '}
                    {displayedComplaintSummary.classification.departmentName} (
                    {displayedComplaintSummary.classification.confidence} confidence)
                  </p>
                </div>

                <div className="border-t border-violet-200/70 pt-2.5">
                  <p className="text-[11px] font-semibold text-slate-500 uppercase">
                    Priority Recommendation
                  </p>
                  <p className="mt-1 font-semibold text-slate-900 uppercase">
                    {
                      displayedComplaintSummary.priorityRecommendation
                        .recommendedPriority
                    }{' '}
                    <span className="font-normal text-slate-600 lowercase">
                      (
                      {
                        displayedComplaintSummary.priorityRecommendation
                          .urgencyScore
                      }
                      /100)
                    </span>
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-600">
                    {displayedComplaintSummary.priorityRecommendation.rationale}
                  </p>
                </div>

                <div className="border-t border-violet-200/70 pt-2.5">
                  <p className="text-[11px] font-semibold text-slate-500 uppercase">
                    Permitted Next Transitions
                  </p>
                  <p className="mt-1 text-[11px] text-slate-700">
                    {displayedComplaintSummary.suggestedNextActions.length > 0
                      ? displayedComplaintSummary.suggestedNextActions
                          .map((s) => COMPLAINT_STATUS_META[s].label)
                          .join(', ')
                      : 'Terminal state — no automated or manual transitions available.'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      </PanelCard>

      <DemoDataBanner
        timestamp={DEMO_SNAPSHOT_TIMESTAMP}
        contextLabel="Simulated planning curves and advisory watchlist below remain synthetic demonstration fixtures, strictly separated from LIVE DATABASE AI summaries above."
      />

      <PanelCard
        title="6-Hour Simulated Corridor & AQI Projection"
        subtitle="Static demonstration curves comparing baseline vs. peak evening trajectory"
        sourceLabels={['SIMULATED']}
      >
        <div className="h-64 w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={SIMULATED_FORECAST_SERIES}
              margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="horizon" tick={{ fontSize: 11, fill: '#475569' }} />
              <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
              <Tooltip
                contentStyle={{
                  borderRadius: '8px',
                  borderColor: '#e2e8f0',
                  fontSize: '12px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Line
                type="monotone"
                dataKey="baselineCongestion"
                name="Baseline Congestion (%)"
                stroke="#64748b"
                strokeWidth={2}
                strokeDasharray="4 4"
              />
              <Line
                type="monotone"
                dataKey="projectedCongestion"
                name="Simulated Peak (%)"
                stroke="#4f46e5"
                strokeWidth={2}
              />
              <Line
                type="monotone"
                dataKey="aqiProjection"
                name="Simulated AQI"
                stroke="#0284c7"
                strokeWidth={2}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </PanelCard>

      <PanelCard
        title="Simulated Advisory Watchlist"
        subtitle="Rule-based demonstration advisories derived from Vijayawada demo datasets"
        sourceLabels={['SIMULATED']}
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                Benz Circle Evening Signal Offset
              </h3>
              <SeverityBadge level="high" />
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Simulated trend projects Benz Circle congestion approaching 74%+
              by 18:30 IST. Recommended demo study: +12s green extension on
              NH-16 north-south phase.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                Autonagar Particulate Dispersion Watch
              </h3>
              <SeverityBadge level="moderate" />
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Simulated PM10 reaches 82 µg/m³ during freight loading windows.
              Sprinkler misting schedule simulation flagged for East Estate
              corridor.
            </p>
          </div>
        </div>
      </PanelCard>
    </div>
  );
}
