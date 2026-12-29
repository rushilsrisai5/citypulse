import { CloudRain, Droplets, Gauge, MapPin } from 'lucide-react';
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { WaterSupplyChartCard } from '../components/dashboard/DashboardCharts';
import {
  DataStateNotice,
  ProvenanceStrip,
} from '../components/ui/DataStateNotice';
import {
  PanelCard,
  SeverityBadge,
  SourceBadge,
} from '../components/ui/PanelCard';
import { getSimulatedWaterSummary } from '../features/civic/domainAggregators';
import { COMPLAINT_STATUS_META } from '../features/complaints/types';
import { useLiveComplaints } from '../features/complaints/useLiveComplaints';
import { useLiveEnvironment } from '../features/environment/useLiveEnvironment';
import { getDomainDatasets } from '../services/simulationService';
import { formatIstDateTime } from '../utils/formatters';

export function WaterManagementPage() {
  const { waterZones, timestamp } = getDomainDatasets();
  const waterSummary = useMemo(
    () => getSimulatedWaterSummary(waterZones),
    [waterZones],
  );
  const {
    complaints,
    loading: complaintsLoading,
    error: complaintsError,
    lastUpdatedAt: complaintsUpdatedAt,
    scope: complaintScope,
  } = useLiveComplaints();
  const environment = useLiveEnvironment();

  const waterComplaints = useMemo(
    () =>
      complaints.filter(
        (item) =>
          item.category === 'Water Supply' || item.category === 'Drainage',
      ),
    [complaints],
  );

  const activeWaterComplaints = useMemo(
    () =>
      waterComplaints.filter(
        (item) => item.status !== 'resolved' && item.status !== 'rejected',
      ),
    [waterComplaints],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Water Management
            </h1>
            <SourceBadge label="SIMULATED" />
            {complaintScope !== 'restricted' ? (
              <SourceBadge label="LIVE DATABASE" />
            ) : null}
            <SourceBadge
              label={environment.weather ? 'EXTERNAL API' : 'UNAVAILABLE'}
            />
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Simulated reservoir supply benchmarks paired with live citizen
            water/drainage reports and Open-Meteo precipitation context for
            Vijayawada.
          </p>
        </div>
      </div>

      <ProvenanceStrip
        sourceLabel="SIMULATED"
        summary="Reservoir pond levels, supply MLD, and line pressures are SIMULATED demonstration telemetry."
        detail="Live SCADA reservoir gauges and municipal water-quality lab sensors are not connected (marked UNAVAILABLE). Citizen Water Supply & Drainage reports come live from Firestore."
        timestampIso={timestamp}
        timestampPrefix="Demo snapshot"
      />

      <section
        aria-label="Water management summary metrics"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">
              Simulated Total Supply
            </span>
            <SourceBadge label="SIMULATED" />
          </div>
          <div className="mt-2 flex items-center justify-between gap-2">
            <div className="flex items-baseline gap-2">
              <Droplets className="h-4 w-4 text-blue-600" aria-hidden="true" />
              <p className="text-2xl font-bold text-slate-900">
                {waterSummary.totalSupplyMld} MLD
              </p>
            </div>
            <SeverityBadge level={waterSummary.status} />
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Mean coverage {waterSummary.avgCoveragePct}% across{' '}
            {waterSummary.zoneCount} simulated zones
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">
              Mean Line Pressure
            </span>
            <SourceBadge label="SIMULATED" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <Gauge className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            <p className="text-2xl font-bold text-slate-900">
              {waterSummary.avgPressurePsi} PSI
            </p>
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Simulated Barrage pond benchmark: 11.8 ft · {waterSummary.elevatedCount}{' '}
            advisory zone
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">
              Water &amp; Drainage Issues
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
                  : activeWaterComplaints.length}
          </p>
          <p className="mt-1 text-xs text-slate-600">
            {complaintScope === 'restricted'
              ? 'Direct complaint access restricted for field_worker'
              : complaintsError
                ? complaintsError
                : `${waterComplaints.length} total live Water Supply & Drainage complaints`}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">
              Precipitation (Open-Meteo)
            </span>
            <SourceBadge
              label={
                environment.loading || environment.weather
                  ? 'EXTERNAL API'
                  : 'UNAVAILABLE'
              }
            />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <CloudRain className="h-4 w-4 text-sky-600" aria-hidden="true" />
            <p className="text-2xl font-bold text-slate-900">
              {environment.loading
                ? 'Syncing...'
                : environment.weather
                  ? `${environment.weather.precipitationMm} mm`
                  : 'Unavailable'}
            </p>
          </div>
          <p className="mt-1 text-xs text-slate-600">
            {environment.weather
              ? `${environment.weather.weatherLabel} · Observed ${environment.weather.observationTimeIst}`
              : environment.weatherError ?? 'Open-Meteo weather context unavailable'}
          </p>
        </div>
      </section>

      <WaterSupplyChartCard />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <PanelCard
          title="Municipal Circle Distribution Zones"
          subtitle={`Simulated service reservoir output, line pressure, and ward coverage · Snapshot ${formatIstDateTime(timestamp)}`}
          sourceLabels={['SIMULATED']}
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] border-collapse text-left text-xs">
              <caption className="sr-only">
                Simulated water distribution zones across Vijayawada
              </caption>
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                  <th scope="col" className="py-2.5 pr-4">
                    Circle Zone
                  </th>
                  <th scope="col" className="py-2.5 pr-4">
                    Reservoir
                  </th>
                  <th scope="col" className="py-2.5 pr-4">
                    Supply
                  </th>
                  <th scope="col" className="py-2.5 pr-4">
                    Pressure
                  </th>
                  <th scope="col" className="py-2.5 pr-4">
                    Coverage
                  </th>
                  <th scope="col" className="py-2.5">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {waterZones.map((zone) => (
                  <tr key={zone.id} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-4 font-medium text-slate-900">
                      {zone.zone}
                    </td>
                    <td className="py-3 pr-4 text-slate-600">{zone.reservoir}</td>
                    <td className="py-3 pr-4 font-semibold text-slate-900">
                      {zone.supplyMld} MLD
                    </td>
                    <td className="py-3 pr-4 text-slate-700">
                      {zone.pressurePsi} PSI
                    </td>
                    <td className="py-3 pr-4 text-slate-700">
                      {zone.coveragePct}%
                    </td>
                    <td className="py-3">
                      <SeverityBadge level={zone.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </PanelCard>

        <PanelCard
          title="Live Leakage, Supply & Drainage Reports"
          subtitle={
            complaintScope === 'citywide'
              ? `Live Firestore Water Supply & Drainage incidents${complaintsUpdatedAt ? ` · Synced ${formatIstDateTime(complaintsUpdatedAt)}` : ''}`
              : complaintScope === 'citizen_own'
                ? 'Your submitted Water Supply & Drainage complaints'
                : 'Direct complaint reads restricted for field_worker accounts'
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
                Manage Incidents
              </Link>
            ) : undefined
          }
        >
          {complaintScope === 'restricted' ? (
            <DataStateNotice
              variant="restricted"
              title="Complaint Feed Restricted"
              message="Direct citizen complaint reads are denied for field_worker accounts. Check Field Dispatch for assigned pipeline/drainage work."
              sourceLabel="UNAVAILABLE"
            />
          ) : complaintsError ? (
            <DataStateNotice
              variant="error"
              title="Unable to Load Water Reports"
              message={complaintsError}
              sourceLabel="UNAVAILABLE"
            />
          ) : complaintsLoading ? (
            <DataStateNotice
              variant="loading"
              title="Syncing Live Water Reports"
              message="Loading Water Supply and Drainage complaints from Firestore..."
              sourceLabel="LIVE DATABASE"
            />
          ) : waterComplaints.length === 0 ? (
            <DataStateNotice
              variant="empty"
              title="No Active Water or Drainage Complaints"
              message="Zero Water Supply or Drainage citizen reports exist in your visible Firestore scope."
              sourceLabel="LIVE DATABASE"
            />
          ) : (
            <ul className="divide-y divide-slate-100 text-xs">
              {waterComplaints.slice(0, 6).map((item) => (
                <li
                  key={item.complaintId}
                  className="flex items-start justify-between gap-3 py-2.5"
                >
                  <div>
                    <p className="font-semibold text-slate-900">{item.title}</p>
                    <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500">
                      <MapPin className="h-3 w-3 text-blue-600" aria-hidden="true" />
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
        title="SCADA Water Quality & Live Reservoir Sensors"
        subtitle="Municipal sensor feed status"
        sourceLabels={['UNAVAILABLE']}
      >
        <DataStateNotice
          variant="unavailable"
          title="Live Municipal Water Quality & Barrage Telemetry Unavailable"
          message="Real-time Prakasam Barrage telemetry, turbidity, residual chlorine, and pH SCADA endpoints are not integrated in CityPulse. No live water-quality sensor measurements are fabricated."
          sourceLabel="UNAVAILABLE"
        />
      </PanelCard>
    </div>
  );
}
