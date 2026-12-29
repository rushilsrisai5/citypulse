import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DataStateNotice, ProvenanceStrip } from '../components/ui/DataStateNotice';
import { PanelCard, SourceBadge } from '../components/ui/PanelCard';
import { useAuth } from '../features/authentication/useAuth';
import {
  ALL_COMPLAINT_STATUSES,
  COMPLAINT_CATEGORIES,
  COMPLAINT_STATUS_META,
  type ComplaintCategory,
  type ComplaintStatus,
} from '../features/complaints/types';
import { useLiveComplaints } from '../features/complaints/useLiveComplaints';
import {
  listActiveDepartments,
  type ActiveDepartmentSummary,
} from '../features/dispatches/dispatchService';
import {
  DISPATCH_PRIORITIES,
  DISPATCH_PRIORITY_META,
  type DispatchPriority,
} from '../features/dispatches/types';
import { useLiveDispatches } from '../features/dispatches/useLiveDispatches';
import {
  buildEscalationAcknowledgment,
  createDemoSlaPolicy,
  DEFAULT_SLA_FILTERS,
  evaluateAllComplaintsSla,
  filterEvaluatedSlaRecords,
  formatComplaintAge,
  isOfficerSlaAuthorized,
  summarizeSlaDashboard,
} from '../features/sla/slaEngine';
import type {
  EscalationAcknowledgment,
  EvaluatedComplaintSla,
  SlaClassification,
  SlaDateRange,
  SlaFilterState,
} from '../features/sla/types';
import { formatIstDateTime } from '../utils/formatters';

const SLA_BADGE_STYLES: Record<SlaClassification, string> = {
  'On Track': 'border-emerald-200 bg-emerald-50 text-emerald-700',
  'Due Soon': 'border-amber-200 bg-amber-50 text-amber-800',
  Overdue: 'border-rose-200 bg-rose-50 text-rose-700',
  Resolved: 'border-slate-200 bg-slate-100 text-slate-700',
  'Closed (Rejected)': 'border-slate-200 bg-slate-100 text-slate-600',
  'Timestamp Pending': 'border-slate-200 bg-slate-50 text-slate-500',
};

const SLA_FILTER_OPTIONS: readonly SlaClassification[] = [
  'Overdue',
  'Due Soon',
  'On Track',
  'Resolved',
  'Closed (Rejected)',
  'Timestamp Pending',
];

export function SlaEscalationPage() {
  const { user, role, accountStatus } = useAuth();
  const {
    complaints,
    loading: complaintsLoading,
    error: complaintsError,
    lastUpdatedAt: complaintsUpdatedAt,
  } = useLiveComplaints();
  const {
    dispatches,
    loading: dispatchesLoading,
    error: dispatchesError,
  } = useLiveDispatches();

  const [departments, setDepartments] = useState<ActiveDepartmentSummary[]>([]);
  const [referenceNowMs, setReferenceNowMs] = useState(() => Date.now());
  const [filters, setFilters] = useState<SlaFilterState>(DEFAULT_SLA_FILTERS);
  const [policyOverrides, setPolicyOverrides] = useState<
    Partial<Record<ComplaintCategory, { responseTargetHours?: number; resolutionTargetHours?: number }>>
  >({});
  const [showTargetEditor, setShowTargetEditor] = useState(false);

  const [acknowledgments, setAcknowledgments] = useState<
    Record<string, EscalationAcknowledgment>
  >({});
  const [ackNotes, setAckNotes] = useState<Record<string, string>>({});
  const [ackError, setAckError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    listActiveDepartments()
      .then((list) => {
        if (active) setDepartments(list);
      })
      .catch(() => {
        // Optional enrichment; fallback renders raw departmentId strings cleanly.
      });
    return () => {
      active = false;
    };
  }, []);

  const authorized = isOfficerSlaAuthorized({
    uid: user?.uid ?? null,
    role,
    accountStatus,
  });

  const slaPolicy = useMemo(
    () => createDemoSlaPolicy(policyOverrides),
    [policyOverrides],
  );

  const evaluatedAll = useMemo(
    () =>
      evaluateAllComplaintsSla(complaints, dispatches, slaPolicy, referenceNowMs),
    [complaints, dispatches, slaPolicy, referenceNowMs],
  );

  const departmentFilterOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of departments) {
      map.set(d.departmentId, d.name);
    }
    for (const item of evaluatedAll) {
      if (item.departmentId && !map.has(item.departmentId)) {
        map.set(item.departmentId, item.departmentId);
      }
    }
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [departments, evaluatedAll]);

  const filteredRecords = useMemo(
    () => filterEvaluatedSlaRecords(evaluatedAll, filters, referenceNowMs),
    [evaluatedAll, filters, referenceNowMs],
  );

  const summary = useMemo(
    () => summarizeSlaDashboard(filteredRecords, slaPolicy, departments),
    [filteredRecords, slaPolicy, departments],
  );

  const hasActiveFilters =
    filters.departmentId !== 'all' ||
    filters.category !== 'all' ||
    filters.priority !== 'all' ||
    filters.status !== 'all' ||
    filters.slaStatus !== 'all' ||
    filters.dateRange !== 'all';

  if (!authorized) {
    return (
      <DataStateNotice
        variant="restricted"
        title="SLA Monitoring Restricted to Department Officers and Super Admins"
        message="Citizens and Field Workers cannot access citywide complaint SLA records."
        sourceLabel="UNAVAILABLE"
      />
    );
  }

  const handleAcknowledge = (item: EvaluatedComplaintSla) => {
    setAckError(null);
    try {
      const ack = buildEscalationAcknowledgment(
        {
          uid: user?.uid ?? null,
          email: user?.email ?? null,
          role,
          accountStatus,
        },
        item,
        ackNotes[item.complaint.complaintId] ?? '',
      );
      setAcknowledgments((prev) => ({
        ...prev,
        [item.complaint.complaintId]: ack,
      }));
    } catch (err) {
      setAckError(
        err instanceof Error
          ? err.message
          : 'Unable to acknowledge escalation recommendation.',
      );
    }
  };

  const handleTargetChange = (
    category: ComplaintCategory,
    field: 'responseTargetHours' | 'resolutionTargetHours',
    rawValue: string,
  ) => {
    const parsed = Number(rawValue);
    if (!Number.isFinite(parsed) || parsed < 1) return;
    setPolicyOverrides((prev) => ({
      ...prev,
      [category]: {
        ...prev[category],
        [field]: Math.round(parsed),
      },
    }));
  };

  const isLoading = complaintsLoading || dispatchesLoading;
  const loadError = complaintsError || dispatchesError;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Complaint SLA &amp; Escalation Management
            </h1>
            <SourceBadge label="LIVE DATABASE" />
            <SourceBadge label="SIMULATED" />
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Live Firestore complaint aging calculated from real submission
            timestamps against configurable demo category SLA targets.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setReferenceNowMs(Date.now())}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Recalculate Ages
          </button>
          <button
            type="button"
            aria-expanded={showTargetEditor}
            onClick={() => setShowTargetEditor((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            {showTargetEditor ? 'Hide Demo Targets' : 'Configure Demo Targets'}
          </button>
        </div>
      </div>

      <ProvenanceStrip
        sourceLabel="SIMULATED"
        summary={slaPolicy.policyLabel}
        detail="Complaint timestamps, statuses, and linked dispatches come from LIVE DATABASE (Firestore). Default SLA response/resolution targets and Due Soon thresholds (75%) are configurable demo settings until officially approved. Officer escalation acknowledgments stay advisory in session state and never mutate Firestore complaints, priorities, or dispatches."
        timestampIso={complaintsUpdatedAt}
        timestampPrefix="Firestore synced"
      />

      {showTargetEditor ? (
        <PanelCard
          title="Configurable Demo SLA Targets by Category"
          subtitle="Adjust response (Submitted) and resolution targets locally for staging review — clearly demo settings, not official city policy"
          sourceLabels={['SIMULATED']}
          action={
            <button
              type="button"
              onClick={() => setPolicyOverrides({})}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Restore Defaults
            </button>
          }
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {COMPLAINT_CATEGORIES.map((cat) => {
              const target = slaPolicy.targetsByCategory[cat];
              return (
                <div
                  key={cat}
                  className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs"
                >
                  <p className="font-semibold text-slate-900">{cat}</p>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1 text-[11px] text-slate-600">
                      <span>Response (h)</span>
                      <input
                        type="number"
                        min={1}
                        max={720}
                        value={target.responseTargetHours}
                        onChange={(e) =>
                          handleTargetChange(
                            cat,
                            'responseTargetHours',
                            e.target.value,
                          )
                        }
                        className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900"
                      />
                    </label>
                    <label className="space-y-1 text-[11px] text-slate-600">
                      <span>Resolve (h)</span>
                      <input
                        type="number"
                        min={target.responseTargetHours}
                        max={2160}
                        value={target.resolutionTargetHours}
                        onChange={(e) =>
                          handleTargetChange(
                            cat,
                            'resolutionTargetHours',
                            e.target.value,
                          )
                        }
                        className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900"
                      />
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
        </PanelCard>
      ) : null}

      {loadError ? (
        <DataStateNotice
          variant="error"
          title="Unable to Load Live SLA Data"
          message={loadError}
          sourceLabel="UNAVAILABLE"
        />
      ) : isLoading ? (
        <DataStateNotice
          variant="loading"
          title="Loading Live Complaints & Dispatches"
          message="Evaluating complaint submission timestamps against SLA targets..."
          sourceLabel="LIVE DATABASE"
        />
      ) : (
        <>
          <section
            aria-label="SLA monitoring summary"
            className="grid grid-cols-2 gap-4 lg:grid-cols-4"
          >
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500">
                  Monitored Complaints
                </span>
                <SourceBadge label="LIVE DATABASE" />
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {summary.totalMonitored}
              </p>
              <p className="mt-1 text-xs text-slate-600">
                {summary.onTrackCount} On Track · {summary.resolvedCount} Resolved
              </p>
            </div>

            <div className="rounded-xl border border-rose-200 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500">
                  Overdue / Due Soon
                </span>
                <AlertTriangle
                  className="h-4 w-4 text-rose-600"
                  aria-hidden="true"
                />
              </div>
              <p className="mt-2 text-2xl font-bold text-rose-700">
                {summary.overdueCount} Overdue
              </p>
              <p className="mt-1 text-xs text-amber-800">
                {summary.dueSoonCount} Due Soon (&gt;=75% demo target)
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500">
                  Avg Active Complaint Age
                </span>
                <Clock className="h-4 w-4 text-indigo-600" aria-hidden="true" />
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {summary.avgActiveAgeHours !== null
                  ? formatComplaintAge(summary.avgActiveAgeHours)
                  : '—'}
              </p>
              <p className="mt-1 text-xs text-slate-600">
                {summary.missingTimestampCount > 0
                  ? `${summary.missingTimestampCount} record(s) missing timestamps`
                  : 'Calculated from active Firestore createdAt'}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500">
                  Escalation Advisories
                </span>
                <ShieldCheck
                  className="h-4 w-4 text-violet-600"
                  aria-hidden="true"
                />
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {summary.escalationCandidatesCount}
              </p>
              <p className="mt-1 text-xs text-slate-600">
                {Object.keys(acknowledgments).length} acknowledged this session
              </p>
            </div>
          </section>

          <PanelCard
            title="Filter Monitored Complaints"
            subtitle="Filter live SLA status by linked department, category, official dispatch priority, workflow status, and submission window"
            sourceLabels={['LIVE DATABASE']}
            action={
              <button
                type="button"
                disabled={!hasActiveFilters}
                onClick={() => setFilters(DEFAULT_SLA_FILTERS)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset
              </button>
            }
          >
            <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2 lg:grid-cols-6">
              <label className="space-y-1">
                <span className="block text-[11px] font-semibold text-slate-700">
                  Department (Dispatch)
                </span>
                <select
                  aria-label="Filter by department"
                  value={filters.departmentId}
                  onChange={(e) =>
                    setFilters({ ...filters, departmentId: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                >
                  <option value="all">All Departments</option>
                  <option value="unassigned">Unassigned / No Dispatch</option>
                  {departmentFilterOptions.map(([id, name]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="block text-[11px] font-semibold text-slate-700">
                  Category
                </span>
                <select
                  aria-label="Filter by category"
                  value={filters.category}
                  onChange={(e) =>
                    setFilters({
                      ...filters,
                      category: e.target.value as 'all' | ComplaintCategory,
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                >
                  <option value="all">All Categories</option>
                  {COMPLAINT_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="block text-[11px] font-semibold text-slate-700">
                  Official Priority
                </span>
                <select
                  aria-label="Filter by priority"
                  value={filters.priority}
                  onChange={(e) =>
                    setFilters({
                      ...filters,
                      priority: e.target.value as 'all' | 'unassigned' | DispatchPriority,
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                >
                  <option value="all">All Priorities</option>
                  <option value="unassigned">No Official Priority</option>
                  {DISPATCH_PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {DISPATCH_PRIORITY_META[p].label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="block text-[11px] font-semibold text-slate-700">
                  Complaint Status
                </span>
                <select
                  aria-label="Filter by complaint status"
                  value={filters.status}
                  onChange={(e) =>
                    setFilters({
                      ...filters,
                      status: e.target.value as 'all' | ComplaintStatus,
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                >
                  <option value="all">All Statuses</option>
                  {ALL_COMPLAINT_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {COMPLAINT_STATUS_META[st].label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="block text-[11px] font-semibold text-slate-700">
                  SLA Classification
                </span>
                <select
                  aria-label="Filter by SLA status"
                  value={filters.slaStatus}
                  onChange={(e) =>
                    setFilters({
                      ...filters,
                      slaStatus: e.target.value as 'all' | SlaClassification,
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                >
                  <option value="all">All SLA States</option>
                  {SLA_FILTER_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="block text-[11px] font-semibold text-slate-700">
                  Date Range
                </span>
                <select
                  aria-label="Filter by date range"
                  value={filters.dateRange}
                  onChange={(e) =>
                    setFilters({
                      ...filters,
                      dateRange: e.target.value as SlaDateRange,
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                >
                  <option value="all">All Dates</option>
                  <option value="24h">Last 24 Hours</option>
                  <option value="7d">Last 7 Days</option>
                  <option value="30d">Last 30 Days</option>
                </select>
              </label>
            </div>
          </PanelCard>

          {summary.totalMonitored === 0 ? (
            <DataStateNotice
              variant="empty"
              title="No Complaints Match Current SLA Filters"
              message="Reset filters or wait for submitted complaints to appear in Firestore."
              sourceLabel="LIVE DATABASE"
            />
          ) : (
            <>
              <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
                <PanelCard
                  title="Complaint Aging Breakdown"
                  subtitle="Elapsed duration since Firestore createdAt timestamp"
                  sourceLabels={['LIVE DATABASE']}
                >
                  <div className="h-60 w-full min-w-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={summary.agingBreakdown}
                        margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis
                          dataKey="label"
                          tick={{ fontSize: 11, fill: '#475569' }}
                        />
                        <YAxis
                          allowDecimals={false}
                          tick={{ fontSize: 11, fill: '#475569' }}
                        />
                        <Tooltip
                          contentStyle={{
                            borderRadius: '8px',
                            borderColor: '#e2e8f0',
                            fontSize: '12px',
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: '12px' }} />
                        <Bar
                          dataKey="count"
                          name="Complaints"
                          fill="#4f46e5"
                          radius={[4, 4, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </PanelCard>

                <PanelCard
                  title="Category & Department SLA Summaries"
                  subtitle="Live counts against configurable demo targets"
                  sourceLabels={['LIVE DATABASE', 'SIMULATED']}
                >
                  <div className="overflow-x-auto text-xs">
                    <table className="w-full border-collapse text-left">
                      <thead>
                        <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                          <th className="py-2 pr-3">Category</th>
                          <th className="py-2 pr-3">Demo Targets</th>
                          <th className="py-2 pr-3">On Track</th>
                          <th className="py-2 pr-3">Due Soon</th>
                          <th className="py-2 pr-3">Overdue</th>
                          <th className="py-2">Resolved</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {summary.categorySummaries
                          .filter((c) => c.total > 0)
                          .map((row) => (
                            <tr key={row.category}>
                              <td className="py-2 pr-3 font-medium text-slate-900">
                                {row.category}
                              </td>
                              <td className="py-2 pr-3 text-slate-500">
                                {row.responseTargetHours}h /{' '}
                                {row.resolutionTargetHours}h
                              </td>
                              <td className="py-2 pr-3 text-emerald-700">
                                {row.onTrack}
                              </td>
                              <td className="py-2 pr-3 text-amber-800">
                                {row.dueSoon}
                              </td>
                              <td className="py-2 pr-3 font-semibold text-rose-700">
                                {row.overdue}
                              </td>
                              <td className="py-2 text-slate-700">
                                {row.resolved}
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>

                    {summary.departmentSummaries.length > 0 ? (
                      <div className="mt-4 border-t border-slate-100 pt-3">
                        <p className="mb-1.5 text-[11px] font-semibold text-slate-500 uppercase">
                          By Linked Dispatch Department
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {summary.departmentSummaries.map((dept) => (
                            <span
                              key={dept.departmentKey}
                              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] text-slate-700"
                            >
                              <strong className="text-slate-900">
                                {dept.departmentLabel}
                              </strong>
                              : {dept.total} total ({dept.overdue} overdue,{' '}
                              {dept.dueSoon} due soon)
                            </span>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </div>
                </PanelCard>
              </div>

              <PanelCard
                title={`Escalation Queue & SLA Records (${filteredRecords.length})`}
                subtitle="Officers must review and acknowledge recommendations manually; acknowledgment never alters Firestore records"
                sourceLabels={['LIVE DATABASE', 'SIMULATED']}
                action={
                  <Link
                    to="/incidents"
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
                  >
                    Open Triage Queue
                  </Link>
                }
              >
                {ackError ? (
                  <div
                    role="alert"
                    className="mb-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800"
                  >
                    {ackError}
                  </div>
                ) : null}

                <div className="space-y-3 text-xs">
                  {filteredRecords.map((item) => {
                    const ack = acknowledgments[item.complaint.complaintId];
                    const canAck =
                      item.escalation.level === 'escalate' ||
                      item.escalation.level === 'watch';

                    return (
                      <div
                        key={item.complaint.complaintId}
                        className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${SLA_BADGE_STYLES[item.slaStatus]}`}
                              >
                                {item.slaStatus}
                              </span>
                              <span
                                className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${COMPLAINT_STATUS_META[item.complaint.status].badgeClass}`}
                              >
                                {COMPLAINT_STATUS_META[item.complaint.status].label}
                              </span>
                              <span className="font-mono text-[11px] text-slate-500">
                                {item.complaint.complaintId}
                              </span>
                            </div>
                            <h3 className="text-sm font-semibold text-slate-900">
                              {item.complaint.title}
                            </h3>
                            <p className="text-[11px] text-slate-600">
                              Category: <strong>{item.complaint.category}</strong>{' '}
                              · Location: {item.complaint.location} · Age:{' '}
                              <strong>{item.ageFormatted}</strong> (
                              {item.targetKind} demo target{' '}
                              {item.applicableTargetHours}h)
                              {item.officialPriority
                                ? ` · Dispatch Priority: ${DISPATCH_PRIORITY_META[item.officialPriority].label}`
                                : ''}
                            </p>
                            {item.submittedAtIst ? (
                              <p className="text-[11px] text-slate-500">
                                Submitted: {item.submittedAtIst}
                              </p>
                            ) : null}
                          </div>
                        </div>

                        {canAck ? (
                          <div className="mt-3 rounded-lg border border-amber-200 bg-white p-3">
                            <p className="font-semibold text-slate-900">
                              Escalation Recommendation:{' '}
                              <span className="text-rose-700">
                                {item.escalation.reason}
                              </span>
                            </p>
                            <p className="mt-1 text-[11px] text-slate-600">
                              {item.escalation.recommendedAction}
                            </p>

                            {ack ? (
                              <div
                                role="status"
                                className="mt-2.5 flex items-start gap-2 rounded-md border border-emerald-200 bg-emerald-50 p-2.5 text-[11px] text-emerald-900"
                              >
                                <CheckCircle2
                                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700"
                                  aria-hidden="true"
                                />
                                <div>
                                  <p className="font-semibold">
                                    Acknowledged by {ack.acknowledgedByEmail} (
                                    {ack.acknowledgedAtIst})
                                  </p>
                                  <p>{ack.note}</p>
                                </div>
                              </div>
                            ) : (
                              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                                <input
                                  type="text"
                                  value={ackNotes[item.complaint.complaintId] ?? ''}
                                  onChange={(e) =>
                                    setAckNotes((prev) => ({
                                      ...prev,
                                      [item.complaint.complaintId]: e.target.value,
                                    }))
                                  }
                                  placeholder="Optional officer review note..."
                                  aria-label={`Acknowledgment note for ${item.complaint.complaintId}`}
                                  className="min-w-[220px] flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleAcknowledge(item)}
                                  className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                                >
                                  Acknowledge Escalation
                                </button>
                              </div>
                            )}
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </PanelCard>
            </>
          )}
        </>
      )}

      <p className="text-[11px] text-slate-500">
        Last reference time evaluated: {formatIstDateTime(new Date(referenceNowMs))}
      </p>
    </div>
  );
}
