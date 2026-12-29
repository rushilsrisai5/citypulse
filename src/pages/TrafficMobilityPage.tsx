import { Car, MapPin, Navigation, Route } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { TrafficTrendChartCard } from '../components/dashboard/DashboardCharts';
import {
  DataStateNotice,
  ProvenanceStrip,
} from '../components/ui/DataStateNotice';
import {
  PanelCard,
  SeverityBadge,
  SourceBadge,
} from '../components/ui/PanelCard';
import { useLiveComplaints } from '../features/complaints/useLiveComplaints';
import { COMPLAINT_STATUS_META } from '../features/complaints/types';
import { getSimulatedTrafficSummary } from '../features/civic/domainAggregators';
import { useVijayawadaInfrastructure } from '../features/civic/useVijayawadaInfrastructure';
import { getDomainDatasets } from '../services/simulationService';
import type { SeverityLevel } from '../types/citypulse';
import { formatIstDateTime } from '../utils/formatters';

export function TrafficMobilityPage() {
  const { corridors, timestamp } = getDomainDatasets();
  const trafficSummary = useMemo(
    () => getSimulatedTrafficSummary(corridors),
    [corridors],
  );
  const {
    complaints,
    loading: complaintsLoading,
    error: complaintsError,
    lastUpdatedAt: complaintsUpdatedAt,
    scope: complaintScope,
  } = useLiveComplaints();
  const infrastructure = useVijayawadaInfrastructure();
  const [severityFilter, setSeverityFilter] = useState<'all' | SeverityLevel>(
    'all',
  );

  const filteredCorridors =
    severityFilter === 'all'
      ? corridors
      : corridors.filter((item) => item.status === severityFilter);

  const mobilityComplaints = useMemo(
    () =>
      complaints.filter(
        (item) => item.category === 'Traffic' || item.category === 'Roads',
      ),
    [complaints],
  );

  const activeMobilityComplaints = useMemo(
    () =>
      mobilityComplaints.filter(
        (item) => item.status !== 'resolved' && item.status !== 'rejected',
      ),
    [mobilityComplaints],
  );

  const roadCorridors = infrastructure.data?.roadCorridors ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Traffic &amp; Mobility
            </h1>
            <SourceBadge label="SIMULATED" />
            {complaintScope !== 'restricted' ? (
              <SourceBadge label="LIVE DATABASE" />
            ) : null}
            {infrastructure.loading ? (
              <span className="inline-flex items-center rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-slate-600 uppercase">
                Loading OSM
              </span>
            ) : (
              <SourceBadge
                label={infrastructure.data ? 'EXTERNAL API' : 'UNAVAILABLE'}
              />
            )}
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Simulated corridor congestion benchmarks paired with live citizen
            road/traffic reports and OpenStreetMap road topology in Vijayawada.
          </p>
        </div>
      </div>

      <ProvenanceStrip
        sourceLabel="SIMULATED"
        summary="Corridor congestion percentages, speeds, and signal cycles are SIMULATED demonstration telemetry."
        detail="OpenStreetMap provides static highway topology only (never live vehicle counts or sensor speeds). Live traffic/road complaints come from Firestore."
        timestampIso={timestamp}
        timestampPrefix="Demo snapshot"
      />

      <section
        aria-label="Traffic and mobility summary metrics"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">
              Avg Corridor Congestion
            </span>
            <SourceBadge label="SIMULATED" />
          </div>
          <div className="mt-2 flex items-center justify-between gap-2">
            <p className="text-2xl font-bold text-slate-900">
              {trafficSummary.avgCongestionPct}%
            </p>
            <SeverityBadge level={trafficSummary.status} />
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Mean across {trafficSummary.corridorCount} simulated corridors ·{' '}
            {trafficSummary.elevatedCount} high-load
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">
              Mean Corridor Speed
            </span>
            <SourceBadge label="SIMULATED" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <Car className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            <p className="text-2xl font-bold text-slate-900">
              {trafficSummary.avgSpeedKmh} km/h
            </p>
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Simulated arterial speed benchmark (live loop sensors unavailable)
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">
              Traffic &amp; Road Reports
            </span>
            <SourceBadge
              label={
                complaintScope === 'restricted' || complaintsError
                  ? 'UNAVAILABLE'
                  : 'LIVE DATABASE'
              }
            />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {complaintScope === 'restricted'
              ? 'Restricted'
              : complaintsError
                ? 'Unavailable'
                : complaintsLoading
                  ? 'Syncing...'
                  : activeMobilityComplaints.length}
          </p>
          <p className="mt-1 text-xs text-slate-600">
            {complaintScope === 'restricted'
              ? 'Direct complaint access restricted for field_worker'
              : complaintsError
                ? complaintsError
                : `${mobilityComplaints.length} total live Traffic/Roads complaint(s)`}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">
              OSM Arterial Network
            </span>
            {infrastructure.loading ? (
              <span className="inline-flex items-center rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-slate-600 uppercase">
                Loading
              </span>
            ) : (
              <SourceBadge
                label={infrastructure.data ? 'EXTERNAL API' : 'UNAVAILABLE'}
              />
            )}
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <Route className="h-4 w-4 text-sky-600" aria-hidden="true" />
            <p className="text-2xl font-bold text-slate-900">
              {infrastructure.loading
                ? 'Syncing...'
                : infrastructure.data
                  ? `${roadCorridors.length} roads`
                  : 'Unavailable'}
            </p>
          </div>
          <p className="mt-1 text-xs text-slate-600">
            {infrastructure.data
              ? 'OpenStreetMap trunk & primary road geometry only'
              : infrastructure.error ?? 'Overpass road topology check pending'}
          </p>
        </div>
      </section>

      <TrafficTrendChartCard />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <PanelCard
          title="Arterial Corridor Telemetry"
          subtitle="Simulated Vijayawada corridor congestion, speed, and signal cycles"
          sourceLabels={['SIMULATED']}
          action={
            <div
              className="flex flex-wrap gap-1.5"
              role="group"
              aria-label="Filter by severity"
            >
              {(['all', 'normal', 'moderate', 'high'] as const).map((level) => (
                <button
                  key={level}
                  type="button"
                  aria-pressed={severityFilter === level}
                  onClick={() => setSeverityFilter(level)}
                  className={`rounded-md border px-2.5 py-1 text-xs font-medium capitalize ${
                    severityFilter === level
                      ? 'border-indigo-600 bg-indigo-600 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {level}
                </button>
              ))}
            </div>
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] border-collapse text-left text-xs">
              <caption className="sr-only">
                Simulated corridor telemetry across Vijayawada
              </caption>
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                  <th scope="col" className="py-2.5 pr-4">
                    Corridor
                  </th>
                  <th scope="col" className="py-2.5 pr-4">
                    Avg Speed
                  </th>
                  <th scope="col" className="py-2.5 pr-4">
                    Congestion
                  </th>
                  <th scope="col" className="py-2.5 pr-4">
                    Signal Cycle
                  </th>
                  <th scope="col" className="py-2.5">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCorridors.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-4 font-medium text-slate-900">
                      {row.corridor}
                    </td>
                    <td className="py-3 pr-4 text-slate-700">
                      {row.avgSpeedKmh} km/h
                    </td>
                    <td className="py-3 pr-4 font-semibold text-slate-900">
                      {row.congestionPct}%
                    </td>
                    <td className="py-3 pr-4 text-slate-600">
                      {row.signalCycleSec} sec
                    </td>
                    <td className="py-3">
                      <SeverityBadge level={row.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </PanelCard>

        <PanelCard
          title="Live Road & Traffic Citizen Reports"
          subtitle={
            complaintScope === 'citywide'
              ? `Live Firestore Traffic & Roads complaints${complaintsUpdatedAt ? ` · Synced ${formatIstDateTime(complaintsUpdatedAt)}` : ''}`
              : complaintScope === 'citizen_own'
                ? 'Your submitted Traffic & Roads complaints in Firestore'
                : 'Access restricted for field_worker accounts'
          }
          sourceLabels={
            complaintScope === 'restricted' || complaintsError
              ? ['UNAVAILABLE']
              : ['LIVE DATABASE', 'USER REPORTED']
          }
          action={
            complaintScope !== 'restricted' ? (
              <Link
                to="/incidents"
                className="text-xs font-semibold text-indigo-600 hover:underline"
              >
                View All Incidents
              </Link>
            ) : undefined
          }
        >
          {complaintScope === 'restricted' ? (
            <DataStateNotice
              variant="restricted"
              title="Complaint Feed Restricted"
              message="Direct citizen complaint queries are disabled for field_worker accounts by Firestore security rules. View assigned roadwork tasks on Field Dispatch."
              sourceLabel="UNAVAILABLE"
            />
          ) : complaintsError ? (
            <DataStateNotice
              variant="error"
              title="Unable to Load Traffic Complaints"
              message={complaintsError}
              sourceLabel="UNAVAILABLE"
            />
          ) : complaintsLoading ? (
            <DataStateNotice
              variant="loading"
              title="Syncing Live Reports"
              message="Loading live Traffic & Roads citizen reports from Firestore..."
              sourceLabel="LIVE DATABASE"
            />
          ) : mobilityComplaints.length === 0 ? (
            <DataStateNotice
              variant="empty"
              title="No Traffic or Road Reports"
              message="No Traffic or Roads citizen complaints are currently recorded in your visible Firestore scope."
              sourceLabel="LIVE DATABASE"
            />
          ) : (
            <ul className="divide-y divide-slate-100 text-xs">
              {mobilityComplaints.slice(0, 6).map((item) => (
                <li
                  key={item.complaintId}
                  className="flex items-start justify-between gap-3 py-2.5"
                >
                  <div>
                    <p className="font-semibold text-slate-900">{item.title}</p>
                    <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500">
                      <MapPin className="h-3 w-3 text-indigo-600" aria-hidden="true" />
                      {item.location} · {item.category}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium ${COMPLAINT_STATUS_META[item.status].badgeClass}`}
                  >
                    {COMPLAINT_STATUS_META[item.status].label}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </PanelCard>
      </div>

      <PanelCard
        title="OpenStreetMap Arterial Road Topology (Vijayawada)"
        subtitle={
          infrastructure.loading
            ? 'Loading OpenStreetMap road network topology via Overpass API...'
            : infrastructure.data
              ? `Static OSM road network classification via Overpass API · Retrieved ${infrastructure.data.fetchedAtIst} (no live traffic speeds or vehicle counts)`
              : 'OpenStreetMap road network topology via Overpass API'
        }
        sourceLabels={
          infrastructure.loading
            ? null
            : infrastructure.data
              ? ['EXTERNAL API']
              : ['UNAVAILABLE']
        }
        action={
          <button
            type="button"
            disabled={infrastructure.loading || infrastructure.refreshing}
            onClick={infrastructure.refresh}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            {infrastructure.refreshing ? 'Refreshing...' : 'Refresh OSM Topology'}
          </button>
        }
      >
        {infrastructure.loading ? (
          <DataStateNotice
            variant="loading"
            title="Loading OSM Road Topology"
            message="Fetching Vijayawada trunk and primary highway references from OpenStreetMap Overpass API..."
            sourceLabel="EXTERNAL API"
          />
        ) : infrastructure.error || !infrastructure.data ? (
          <DataStateNotice
            variant="unavailable"
            title="OSM Road Topology Unavailable"
            message={
              infrastructure.error ??
              'Live traffic flow sensors are unavailable and Overpass geographic data could not be retrieved.'
            }
            sourceLabel="UNAVAILABLE"
            onRetry={infrastructure.refresh}
            retryBusy={infrastructure.refreshing}
          />
        ) : roadCorridors.length === 0 ? (
          <DataStateNotice
            variant="empty"
            title="No Named Primary Roads Returned"
            message="Overpass returned zero named trunk/primary roads within the Vijayawada search radius."
            sourceLabel="EXTERNAL API"
            timestampIso={infrastructure.data.fetchedAtIso}
          />
        ) : (
          <div className="space-y-3">
            <p className="text-[11px] text-slate-600">
              Verified geographic road segments from OpenStreetMap Overpass.
              Real-time vehicle counts, loop-detector speeds, and live traffic
              feeds are <strong>UNAVAILABLE</strong> (external traffic telemetry is
              not connected).
            </p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {roadCorridors.slice(0, 12).map((road) => (
                <div
                  key={road.id}
                  className="flex items-start justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-slate-900">{road.name}</p>
                    <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500">
                      <Navigation className="h-3 w-3 text-sky-600" aria-hidden="true" />
                      {road.highwayClass.toUpperCase()}
                      {road.ref ? ` · ${road.ref}` : ''}
                    </p>
                  </div>
                  <span className="font-mono text-[10px] text-slate-500">
                    {road.latitude.toFixed(3)}, {road.longitude.toFixed(3)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </PanelCard>
    </div>
  );
}
