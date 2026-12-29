import { useMemo, useState } from 'react';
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
import {
  DataStateNotice,
  ProvenanceStrip,
} from '../components/ui/DataStateNotice';
import {
  PanelCard,
  SeverityBadge,
  SourceBadge,
} from '../components/ui/PanelCard';
import { DEMO_SNAPSHOT_TIMESTAMP } from '../data/vijayawadaData';
import { useAuth } from '../features/authentication/useAuth';
import {
  summarizeComplaintsForReport,
  summarizeDispatchesForReport,
} from '../features/civic/domainAggregators';
import { COMPLAINT_CATEGORIES } from '../features/complaints/types';
import { useLiveComplaints } from '../features/complaints/useLiveComplaints';
import { useLiveDispatches } from '../features/dispatches/useLiveDispatches';
import { useLiveEnvironment } from '../features/environment/useLiveEnvironment';
import type { SeverityLevel } from '../types/citypulse';
import { formatIstDateTime } from '../utils/formatters';

interface DepartmentSlaRow {
  department: string;
  slaCompliancePct: number;
  avgResolutionHours: number;
  demoSamples: number;
  status: SeverityLevel;
}

const SLA_ROWS_BY_WINDOW: Record<'24h' | '7d', DepartmentSlaRow[]> = {
  '24h': [
    {
      department: 'Traffic & Mobility',
      slaCompliancePct: 89,
      avgResolutionHours: 1.8,
      demoSamples: 23,
      status: 'moderate',
    },
    {
      department: 'Water Management',
      slaCompliancePct: 95,
      avgResolutionHours: 2.4,
      demoSamples: 14,
      status: 'normal',
    },
    {
      department: 'Waste Management',
      slaCompliancePct: 92,
      avgResolutionHours: 3.1,
      demoSamples: 25,
      status: 'normal',
    },
    {
      department: 'Environment (Demo)',
      slaCompliancePct: 98,
      avgResolutionHours: 0.9,
      demoSamples: 19,
      status: 'normal',
    },
    {
      department: 'Emergency Dispatch',
      slaCompliancePct: 97,
      avgResolutionHours: 0.4,
      demoSamples: 8,
      status: 'normal',
    },
  ],
  '7d': [
    {
      department: 'Traffic & Mobility',
      slaCompliancePct: 91,
      avgResolutionHours: 1.6,
      demoSamples: 148,
      status: 'normal',
    },
    {
      department: 'Water Management',
      slaCompliancePct: 94,
      avgResolutionHours: 2.6,
      demoSamples: 92,
      status: 'normal',
    },
    {
      department: 'Waste Management',
      slaCompliancePct: 88,
      avgResolutionHours: 3.5,
      demoSamples: 174,
      status: 'moderate',
    },
    {
      department: 'Environment (Demo)',
      slaCompliancePct: 97,
      avgResolutionHours: 1.1,
      demoSamples: 121,
      status: 'normal',
    },
    {
      department: 'Emergency Dispatch',
      slaCompliancePct: 98,
      avgResolutionHours: 0.3,
      demoSamples: 54,
      status: 'normal',
    },
  ],
};

export function ReportsAnalyticsPage() {
  const { role, departmentId } = useAuth();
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
    lastUpdatedAt: dispatchesUpdatedAt,
    scope: dispatchScope,
  } = useLiveDispatches();
  const environment = useLiveEnvironment();

  const [windowRange, setWindowRange] = useState<'24h' | '7d'>('24h');
  const rows = SLA_ROWS_BY_WINDOW[windowRange];

  const complaintSummary = useMemo(
    () => summarizeComplaintsForReport(complaints, COMPLAINT_CATEGORIES),
    [complaints],
  );
  const dispatchSummary = useMemo(
    () => summarizeDispatchesForReport(dispatches),
    [dispatches],
  );

  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Reports &amp; Analytics
          </h1>
          <SourceBadge label="LIVE DATABASE" />
          <SourceBadge
            label={
              environment.weather || environment.airQuality
                ? 'EXTERNAL API'
                : 'UNAVAILABLE'
            }
          />
          <SourceBadge label="SIMULATED" />
        </div>
        <p className="mt-1 text-sm text-slate-600">
          Verified Firestore complaint and dispatch operational summaries paired
          with external Open-Meteo metrics and clearly isolated simulated SLA
          projections.
        </p>
      </div>

      <ProvenanceStrip
        sourceLabel="LIVE DATABASE"
        summary="Live operational metrics below are calculated strictly from verified Firestore records in your authorized scope."
        detail="Simulated departmental SLA percentages are kept in a separate labeled section below and are never mixed into official live database counts."
        timestampIso={complaintsUpdatedAt ?? dispatchesUpdatedAt}
        timestampPrefix="Firestore synced"
      />

      <section
        aria-label="Verified live operational KPIs"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">
              Citywide Live Complaints
            </span>
            <SourceBadge
              label={complaintsError ? 'UNAVAILABLE' : 'LIVE DATABASE'}
            />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {complaintsLoading
              ? 'Syncing...'
              : complaintsError
                ? 'Unavailable'
                : complaintSummary.total}
          </p>
          <p className="mt-1 text-xs text-slate-600">
            {complaintsError
              ? complaintsError
              : `${complaintSummary.activeCount} active · ${complaintSummary.resolved} resolved · ${complaintSummary.rejected} rejected`}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">
              Verified Complaint Resolution
            </span>
            <SourceBadge
              label={complaintsError ? 'UNAVAILABLE' : 'LIVE DATABASE'}
            />
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-700">
            {complaintsLoading
              ? 'Syncing...'
              : complaintsError
                ? 'Unavailable'
                : complaintSummary.resolutionRatePct !== null
                  ? `${complaintSummary.resolutionRatePct}%`
                  : 'No Records'}
          </p>
          <p className="mt-1 text-xs text-slate-600">
            Computed from {complaintSummary.total} live Firestore complaint(s)
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">
              Operational Dispatches (
              {role === 'super_admin'
                ? 'Citywide'
                : `Dept ${departmentId ?? '—'}`}
              )
            </span>
            <SourceBadge
              label={dispatchesError ? 'UNAVAILABLE' : 'LIVE DATABASE'}
            />
          </div>
          <p className="mt-2 text-2xl font-bold text-indigo-700">
            {dispatchesLoading
              ? 'Syncing...'
              : dispatchesError
                ? 'Unavailable'
                : dispatchSummary.total}
          </p>
          <p className="mt-1 text-xs text-slate-600">
            {dispatchesError
              ? dispatchesError
              : `${dispatchSummary.activeField} active · ${dispatchSummary.awaitingVerification} awaiting sign-off · ${dispatchSummary.verifiedResolved} verified`}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">
              Open-Meteo Atmosphere (Grid)
            </span>
            <SourceBadge
              label={
                environment.loading ||
                environment.airQuality ||
                environment.weather
                  ? 'EXTERNAL API'
                  : 'UNAVAILABLE'
              }
            />
          </div>
          <p className="mt-2 text-2xl font-bold text-sky-700">
            {environment.loading
              ? 'Syncing...'
              : environment.airQuality
                ? `${environment.airQuality.usAqi} US AQI`
                : environment.weather
                  ? `${environment.weather.temperatureC} °C`
                  : 'Unavailable'}
          </p>
          <p className="mt-1 text-xs text-slate-600">
            {environment.weather
              ? `${environment.weather.temperatureC} °C · ${environment.weather.weatherLabel}${environment.lastFetchedAtIst ? ` · ${environment.lastFetchedAtIst}` : ''}`
              : environment.error ?? 'External atmosphere snapshot'}
          </p>
        </div>
      </section>

      <PanelCard
        title="Verified Firestore Complaint Breakdown by Category"
        subtitle={`Computed strictly from ${complaintSummary.total} live complaint record(s) in Firestore${complaintsUpdatedAt ? ` · Synced ${formatIstDateTime(complaintsUpdatedAt)}` : ''}`}
        sourceLabels={
          complaintsError ? ['UNAVAILABLE'] : ['LIVE DATABASE', 'USER REPORTED']
        }
      >
        {complaintsError ? (
          <DataStateNotice
            variant="error"
            title="Unable to Load Live Complaint Statistics"
            message={complaintsError}
            sourceLabel="UNAVAILABLE"
          />
        ) : complaintsLoading ? (
          <DataStateNotice
            variant="loading"
            title="Calculating Verified Totals"
            message="Aggregating live Firestore complaint records..."
            sourceLabel="LIVE DATABASE"
          />
        ) : complaintSummary.total === 0 ? (
          <DataStateNotice
            variant="empty"
            title="No Citizen Complaints in Firestore"
            message="Zero live complaint records exist in Firestore yet."
            sourceLabel="LIVE DATABASE"
          />
        ) : (
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <div className="h-64 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={complaintSummary.byCategory.filter((r) => r.total > 0)}
                  margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    dataKey="category"
                    tick={{ fontSize: 10, fill: '#475569' }}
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
                    dataKey="active"
                    name="Active"
                    fill="#4f46e5"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="resolved"
                    name="Resolved"
                    fill="#10b981"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <caption className="sr-only">
                  Live Firestore complaint totals by category
                </caption>
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                    <th scope="col" className="py-2 pr-4">
                      Category
                    </th>
                    <th scope="col" className="py-2 pr-4">
                      Total
                    </th>
                    <th scope="col" className="py-2 pr-4">
                      Active
                    </th>
                    <th scope="col" className="py-2">
                      Resolved
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {complaintSummary.byCategory.map((row) => (
                    <tr key={row.category}>
                      <td className="py-2 pr-4 font-medium text-slate-900">
                        {row.category}
                      </td>
                      <td className="py-2 pr-4 font-semibold text-slate-900">
                        {row.total}
                      </td>
                      <td className="py-2 pr-4 text-slate-700">{row.active}</td>
                      <td className="py-2 text-emerald-700">{row.resolved}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-2 text-[11px] text-slate-500">
                Dispatch scope note:{' '}
                {dispatchScope === 'super_admin'
                  ? 'All municipal departments included in dispatch metrics.'
                  : `Officer dispatch metrics reflect department "${departmentId ?? '—'}" only.`}
              </p>
            </div>
          </div>
        )}
      </PanelCard>

      <PanelCard
        title="Simulated Departmental SLA Projections (Demonstration Only)"
        subtitle={`Not official Firestore filings · Simulated projection snapshot ${formatIstDateTime(DEMO_SNAPSHOT_TIMESTAMP)}`}
        sourceLabels={['SIMULATED']}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/sla-monitoring"
              className="rounded-md border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
            >
              Open Live SLA &amp; Escalations
            </Link>
            <div
              className="flex gap-1.5"
              role="group"
              aria-label="Reporting window"
            >
              {(['24h', '7d'] as const).map((period) => (
                <button
                  key={period}
                  type="button"
                  aria-pressed={windowRange === period}
                  onClick={() => setWindowRange(period)}
                  className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                    windowRange === period
                      ? 'border-indigo-600 bg-indigo-600 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {period === '24h' ? 'Last 24 Hours' : 'Last 7 Days'}
                </button>
              ))}
            </div>
          </div>
        }
      >
        <div className="space-y-6">
          <div className="h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={rows}
                margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="department"
                  tick={{ fontSize: 10, fill: '#475569' }}
                />
                <YAxis
                  domain={[0, 100]}
                  unit="%"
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
                  dataKey="slaCompliancePct"
                  name="Simulated SLA Compliance (%)"
                  fill="#4f46e5"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] border-collapse text-left text-xs">
              <caption className="sr-only">
                Simulated departmental SLA compliance benchmarks
              </caption>
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                  <th scope="col" className="py-2.5 pr-4">
                    Department
                  </th>
                  <th scope="col" className="py-2.5 pr-4">
                    Simulated SLA %
                  </th>
                  <th scope="col" className="py-2.5 pr-4">
                    Simulated Avg Resolution
                  </th>
                  <th scope="col" className="py-2.5 pr-4">
                    Demo Samples
                  </th>
                  <th scope="col" className="py-2.5">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => (
                  <tr key={row.department} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-4 font-medium text-slate-900">
                      {row.department}
                    </td>
                    <td className="py-3 pr-4 font-semibold text-slate-900">
                      {row.slaCompliancePct}%
                    </td>
                    <td className="py-3 pr-4 text-slate-700">
                      {row.avgResolutionHours} hrs
                    </td>
                    <td className="py-3 pr-4 text-slate-600">
                      {row.demoSamples}
                    </td>
                    <td className="py-3">
                      <SeverityBadge level={row.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </PanelCard>
    </div>
  );
}
