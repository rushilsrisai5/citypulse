import { Flame, RotateCcw, ShieldCheck } from 'lucide-react';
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
import { DataStateNotice } from '../../components/ui/DataStateNotice';
import { PanelCard, SourceBadge } from '../../components/ui/PanelCard';
import type { ComplaintFeedScope } from '../complaints/useLiveComplaints';
import {
  ALL_COMPLAINT_STATUSES,
  COMPLAINT_CATEGORIES,
  COMPLAINT_STATUS_META,
  type ComplaintCategory,
  type ComplaintStatus,
} from '../complaints/types';
import {
  DEFAULT_HOTSPOT_FILTERS,
  type ComplaintHotspotCluster,
  type ComplaintHotspotSummary,
  type HotspotDateRange,
  type HotspotFilterState,
  type HotspotIntensityLevel,
} from '../civic/complaintHotspots';
import { formatIstDateTime } from '../../utils/formatters';

interface LiveComplaintHotspotsPanelProps {
  scope: ComplaintFeedScope;
  loading: boolean;
  error: string | null;
  lastUpdatedAt: string | null;
  filters: HotspotFilterState;
  onChangeFilters: (next: HotspotFilterState) => void;
  availableWards: readonly string[];
  clusters: readonly ComplaintHotspotCluster[];
  summary: ComplaintHotspotSummary;
}

const INTENSITY_STYLES: Record<
  HotspotIntensityLevel,
  { badge: string; label: string }
> = {
  low: {
    badge: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    label: 'Low',
  },
  elevated: {
    badge: 'border-amber-200 bg-amber-50 text-amber-800',
    label: 'Elevated',
  },
  high: {
    badge: 'border-orange-200 bg-orange-50 text-orange-800',
    label: 'High',
  },
  critical: {
    badge: 'border-rose-200 bg-rose-50 text-rose-700',
    label: 'Critical',
  },
};

export function LiveComplaintHotspotsPanel({
  scope,
  loading,
  error,
  lastUpdatedAt,
  filters,
  onChangeFilters,
  availableWards,
  clusters,
  summary,
}: LiveComplaintHotspotsPanelProps) {
  const isRestricted = scope === 'restricted';
  const hasActiveFilters =
    filters.category !== 'all' ||
    filters.status !== 'all' ||
    filters.dateRange !== 'all' ||
    filters.ward !== 'all';

  return (
    <PanelCard
      title="Live Complaint Hotspot Analysis"
      subtitle={
        scope === 'citywide'
          ? 'Privacy-safe spatial clustering and trends aggregated from citywide authorized Firestore complaints'
          : scope === 'citizen_own'
            ? 'Privacy-isolated view limited strictly to your own submitted Firestore complaints'
            : 'Direct complaint hotspot reads are restricted for field worker accounts'
      }
      sourceLabels={
        isRestricted
          ? ['UNAVAILABLE']
          : error
            ? ['UNAVAILABLE']
            : ['LIVE DATABASE']
      }
      action={
        lastUpdatedAt && !isRestricted ? (
          <span className="text-[11px] text-slate-500">
            Synced {formatIstDateTime(lastUpdatedAt)}
          </span>
        ) : null
      }
    >
      {isRestricted ? (
        <DataStateNotice
          variant="restricted"
          title="Complaint Hotspots Unavailable for Field Worker Role"
          message="Firestore security rules restrict direct citizen complaint queries for field worker accounts. Check Field Dispatch for your assigned operational tasks."
          sourceLabel="UNAVAILABLE"
        />
      ) : error ? (
        <DataStateNotice
          variant="error"
          title="Unable to Load Live Complaint Records"
          message={error}
          sourceLabel="UNAVAILABLE"
        />
      ) : loading ? (
        <DataStateNotice
          variant="loading"
          title="Loading Live Complaint Hotspots"
          message="Querying authorized Firestore complaints and computing geographic clusters..."
          sourceLabel="LIVE DATABASE"
        />
      ) : (
        <div className="space-y-5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-emerald-950">
            <div className="flex items-start gap-2">
              <ShieldCheck
                className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700"
                aria-hidden="true"
              />
              <div>
                <span className="font-semibold">
                  Privacy &amp; Role Isolation Enforced:
                </span>{' '}
                {scope === 'citizen_own'
                  ? 'You only see clusters derived from your own submitted complaints; other citizens’ private records are never queried or exposed.'
                  : 'Cluster summaries and map popups aggregate counts and categories only, omitting reporter names and UIDs.'}
              </div>
            </div>
            <SourceBadge label="LIVE DATABASE" />
          </div>

          <div
            aria-label="Complaint hotspot filters"
            className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 sm:grid-cols-2 lg:grid-cols-5"
          >
            <div className="space-y-1">
              <label
                htmlFor="hotspot-filter-category"
                className="block text-[11px] font-semibold text-slate-700"
              >
                Category
              </label>
              <select
                id="hotspot-filter-category"
                value={filters.category}
                onChange={(event) =>
                  onChangeFilters({
                    ...filters,
                    category: event.target.value as 'all' | ComplaintCategory,
                  })
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-indigo-600 focus:outline-none"
              >
                <option value="all">All Categories</option>
                {COMPLAINT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="hotspot-filter-status"
                className="block text-[11px] font-semibold text-slate-700"
              >
                Status
              </label>
              <select
                id="hotspot-filter-status"
                value={filters.status}
                onChange={(event) =>
                  onChangeFilters({
                    ...filters,
                    status: event.target.value as 'all' | ComplaintStatus,
                  })
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-indigo-600 focus:outline-none"
              >
                <option value="all">All Statuses</option>
                {ALL_COMPLAINT_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {COMPLAINT_STATUS_META[st].label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="hotspot-filter-date"
                className="block text-[11px] font-semibold text-slate-700"
              >
                Date Range
              </label>
              <select
                id="hotspot-filter-date"
                value={filters.dateRange}
                onChange={(event) =>
                  onChangeFilters({
                    ...filters,
                    dateRange: event.target.value as HotspotDateRange,
                  })
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-indigo-600 focus:outline-none"
              >
                <option value="all">All Recorded Dates</option>
                <option value="24h">Last 24 Hours</option>
                <option value="7d">Last 7 Days</option>
                <option value="30d">Last 30 Days</option>
              </select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="hotspot-filter-ward"
                className="block text-[11px] font-semibold text-slate-700"
              >
                Ward (Extracted)
              </label>
              <select
                id="hotspot-filter-ward"
                value={filters.ward}
                disabled={availableWards.length === 0}
                onChange={(event) =>
                  onChangeFilters({
                    ...filters,
                    ward: event.target.value,
                  })
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-indigo-600 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
              >
                <option value="all">
                  {availableWards.length > 0
                    ? 'All Mentioned Wards'
                    : 'No ward tags in records'}
                </option>
                {availableWards.map((ward) => (
                  <option key={ward} value={ward}>
                    {ward}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-end">
              <button
                type="button"
                disabled={!hasActiveFilters}
                onClick={() => onChangeFilters(DEFAULT_HOTSPOT_FILTERS)}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset Filters
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <p className="text-[11px] text-slate-500">Matching Complaints</p>
              <p className="mt-1 text-lg font-bold text-slate-900">
                {summary.totalMatching}
              </p>
              <p className="text-[11px] text-slate-600">
                {summary.activeCount} active · {summary.resolvedCount} resolved
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <p className="text-[11px] text-slate-500">Hotspot Clusters</p>
              <p className="mt-1 text-lg font-bold text-slate-900">
                {summary.clusterCount}
              </p>
              <p className="text-[11px] text-slate-600">
                {summary.geolocatedCount} geolocated record(s)
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <p className="text-[11px] text-slate-500">Top Hotspot Zone</p>
              <p className="mt-1 truncate text-sm font-bold text-slate-900">
                {summary.topCluster?.areaLabel ?? '—'}
              </p>
              <p className="text-[11px] text-slate-600">
                {summary.topCluster
                  ? `${summary.topCluster.totalCount} total (${summary.topCluster.dominantCategory})`
                  : 'No geolocated clusters'}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <p className="text-[11px] text-slate-500">Missing GPS Coords</p>
              <p className="mt-1 text-lg font-bold text-slate-900">
                {summary.missingCoordinatesCount}
              </p>
              <p className="text-[11px] text-slate-600">
                Excluded from map layer
              </p>
            </div>
          </div>

          {summary.missingCoordinatesCount > 0 ? (
            <p className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-900">
              {summary.missingCoordinatesCount} matching complaint(s) do not
              include latitude/longitude coordinates and are included in totals
              and date trends below, but omitted from the geographic map cluster
              layer.
            </p>
          ) : null}

          {summary.totalMatching === 0 ? (
            <DataStateNotice
              variant="empty"
              title="No Live Complaints Match Selected Filters"
              message="Try clearing one or more filters above, or wait for authorized complaints matching these criteria."
              sourceLabel="LIVE DATABASE"
            />
          ) : (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                    <Flame
                      className="h-4 w-4 text-orange-600"
                      aria-hidden="true"
                    />
                    Ranked Hotspot Clusters
                  </h3>
                  <SourceBadge label="LIVE DATABASE" />
                </div>

                {clusters.length === 0 ? (
                  <p className="py-6 text-center text-slate-500">
                    Matching complaints lack GPS coordinates, so no spatial
                    clusters can be plotted on the map.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {clusters.slice(0, 6).map((cluster) => {
                      const style = INTENSITY_STYLES[cluster.intensityLevel];
                      return (
                        <li
                          key={cluster.clusterId}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2"
                        >
                          <div>
                            <p className="font-semibold text-slate-900">
                              {cluster.areaLabel}
                              {cluster.wardLabels.length > 0
                                ? ` · ${cluster.wardLabels.join(', ')}`
                                : ''}
                            </p>
                            <p className="text-[11px] text-slate-600">
                              Top: {cluster.dominantCategory} ·{' '}
                              {cluster.activeCount} active /{' '}
                              {cluster.resolvedCount} resolved
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold text-slate-900">
                              {cluster.totalCount}
                            </span>
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${style.badge}`}
                            >
                              {style.label}
                            </span>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Actual Daily Complaint Trend (IST)
                  </h3>
                  <SourceBadge label="LIVE DATABASE" />
                </div>

                {summary.dailyTrends.length === 0 ? (
                  <p className="py-6 text-center text-slate-500">
                    Server timestamps are pending or unavailable for matching
                    complaints.
                  </p>
                ) : (
                  <div className="h-52 w-full min-w-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={summary.dailyTrends}
                        margin={{ top: 6, right: 8, left: -16, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis
                          dataKey="label"
                          tick={{ fontSize: 10, fill: '#475569' }}
                        />
                        <YAxis
                          allowDecimals={false}
                          tick={{ fontSize: 10, fill: '#475569' }}
                        />
                        <Tooltip
                          contentStyle={{
                            borderRadius: '8px',
                            borderColor: '#e2e8f0',
                            fontSize: '11px',
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: '11px' }} />
                        <Bar
                          dataKey="active"
                          name="Active"
                          stackId="a"
                          fill="#ea580c"
                          radius={[0, 0, 0, 0]}
                        />
                        <Bar
                          dataKey="resolved"
                          name="Resolved"
                          stackId="a"
                          fill="#059669"
                          radius={[4, 4, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </PanelCard>
  );
}
