import { MapPin, Recycle, Truck } from 'lucide-react';
import { useMemo } from 'react';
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
import { getSimulatedWasteSummary } from '../features/civic/domainAggregators';
import { COMPLAINT_STATUS_META } from '../features/complaints/types';
import { useLiveComplaints } from '../features/complaints/useLiveComplaints';
import { DISPATCH_STATUS_META } from '../features/dispatches/types';
import { useLiveDispatches } from '../features/dispatches/useLiveDispatches';
import { getDomainDatasets } from '../services/simulationService';
import { formatIstDateTime } from '../utils/formatters';

export function WasteManagementPage() {
  const { wasteZones, timestamp } = getDomainDatasets();
  const wasteSummary = useMemo(
    () => getSimulatedWasteSummary(wasteZones),
    [wasteZones],
  );
  const {
    complaints,
    loading: complaintsLoading,
    error: complaintsError,
    lastUpdatedAt: complaintsUpdatedAt,
    scope: complaintScope,
  } = useLiveComplaints();
  const {
    dispatches,
    loading: dispatchesLoading,
    error: dispatchError,
    scope: dispatchScope,
  } = useLiveDispatches();

  const wasteComplaints = useMemo(
    () =>
      complaints.filter((item) => item.category === 'Waste Management'),
    [complaints],
  );

  const activeWasteComplaints = useMemo(
    () =>
      wasteComplaints.filter(
        (item) => item.status !== 'resolved' && item.status !== 'rejected',
      ),
    [wasteComplaints],
  );

  const activeStaffDispatches = useMemo(
    () =>
      dispatches.filter(
        (d) => d.status !== 'resolved' && d.status !== 'cancelled',
      ),
    [dispatches],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Waste Management
            </h1>
            <SourceBadge label="SIMULATED" />
            {complaintScope !== 'restricted' || dispatchScope !== 'restricted' ? (
              <SourceBadge label="LIVE DATABASE" />
            ) : null}
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Simulated collection targets &amp; fleet schedules paired with live
            citizen waste collection requests and staff dispatch records.
          </p>
        </div>
      </div>

      <ProvenanceStrip
        sourceLabel="SIMULATED"
        summary="Ward cluster tonnage, segregation ratios, and fleet counts are SIMULATED demonstration schedules."
        detail="Live compactor GPS telemetry is not integrated (UNAVAILABLE). Live Waste Management complaints and operational dispatches come from Firestore."
        timestampIso={timestamp}
        timestampPrefix="Demo snapshot"
      />

      <section
        aria-label="Waste management summary metrics"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">
              Collection Progress
            </span>
            <SourceBadge label="SIMULATED" />
          </div>
          <div className="mt-2 flex items-center justify-between gap-2">
            <p className="text-2xl font-bold text-slate-900">
              {wasteSummary.completionPct}%
            </p>
            <SeverityBadge level={wasteSummary.status} />
          </div>
          <p className="mt-1 text-xs text-slate-600">
            {wasteSummary.collectedTons} / {wasteSummary.targetTons} MT across{' '}
            {wasteSummary.clusterCount} clusters
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">
              Simulated Fleet &amp; Segregation
            </span>
            <SourceBadge label="SIMULATED" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <Recycle className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            <p className="text-2xl font-bold text-slate-900">
              {wasteSummary.avgSegregationPct}%
            </p>
          </div>
          <p className="mt-1 text-xs text-slate-600">
            {wasteSummary.activeVehicles} scheduled fleet units (not live GPS)
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">
              Live Waste Requests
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
                  : activeWasteComplaints.length}
          </p>
          <p className="mt-1 text-xs text-slate-600">
            {complaintScope === 'restricted'
              ? 'Direct complaint access restricted for field_worker'
              : complaintsError
                ? complaintsError
                : `${wasteComplaints.length} total Waste Management complaints`}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">
              Active Staff Dispatches
            </span>
            <SourceBadge
              label={
                dispatchScope === 'restricted' || dispatchError
                  ? 'UNAVAILABLE'
                  : 'LIVE DATABASE'
              }
            />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <Truck className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            <p className="text-2xl font-bold text-slate-900">
              {dispatchScope === 'restricted'
                ? 'Staff Only'
                : dispatchError
                  ? 'Unavailable'
                  : dispatchesLoading
                    ? 'Syncing...'
                    : activeStaffDispatches.length}
            </p>
          </div>
          <p className="mt-1 text-xs text-slate-600">
            {dispatchScope === 'restricted'
              ? 'Operational dispatches visible to municipal staff only'
              : dispatchScope === 'super_admin'
                ? 'Live citywide active dispatches'
                : `Scoped active dispatches (${dispatchScope})`}
          </p>
        </div>
      </section>

      <PanelCard
        title="Ward Cluster Collection vs. Daily Target"
        subtitle={`Collected vs. target metric tons (MT) by Vijayawada sanitation cluster · Snapshot ${formatIstDateTime(timestamp)}`}
        sourceLabels={['SIMULATED']}
      >
        <div className="h-64 w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={wasteZones}
              margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis
                dataKey="wardCluster"
                tick={{ fontSize: 10, fill: '#475569' }}
                tickFormatter={(value: string) => value.split(' (')[0]}
              />
              <YAxis unit=" MT" tick={{ fontSize: 11, fill: '#475569' }} />
              <Tooltip
                contentStyle={{
                  borderRadius: '8px',
                  borderColor: '#e2e8f0',
                  fontSize: '12px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Bar
                dataKey="collectedTons"
                name="Collected (MT)"
                fill="#4f46e5"
                radius={[4, 4, 0, 0]}
              />
              <Bar
                dataKey="targetTons"
                name="Target (MT)"
                fill="#cbd5e1"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </PanelCard>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <PanelCard
          title="Sanitation Cluster Schedule & Processing"
          subtitle="Demonstration collection schedule and segregation ratios (not live vehicle GPS)"
          sourceLabels={['SIMULATED']}
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] border-collapse text-left text-xs">
              <caption className="sr-only">
                Simulated solid waste collection metrics by cluster
              </caption>
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                  <th scope="col" className="py-2.5 pr-4">
                    Ward Cluster
                  </th>
                  <th scope="col" className="py-2.5 pr-4">
                    Collected / Target
                  </th>
                  <th scope="col" className="py-2.5 pr-4">
                    Scheduled Vehicles
                  </th>
                  <th scope="col" className="py-2.5 pr-4">
                    Segregation
                  </th>
                  <th scope="col" className="py-2.5">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {wasteZones.map((zone) => (
                  <tr key={zone.id} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-4 font-medium text-slate-900">
                      {zone.wardCluster}
                    </td>
                    <td className="py-3 pr-4 font-semibold text-slate-900">
                      {zone.collectedTons} / {zone.targetTons} MT
                    </td>
                    <td className="py-3 pr-4 text-slate-700">
                      {zone.activeVehicles} scheduled
                    </td>
                    <td className="py-3 pr-4 text-slate-700">
                      {zone.segregationPct}%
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
          title="Live Waste Collection Requests & Operations"
          subtitle={
            complaintScope === 'citywide'
              ? `Live Firestore Waste Management complaints${complaintsUpdatedAt ? ` · Synced ${formatIstDateTime(complaintsUpdatedAt)}` : ''}`
              : complaintScope === 'citizen_own'
                ? 'Your submitted Waste Management collection requests'
                : 'Assigned operational dispatches (complaint queue restricted)'
          }
          sourceLabels={
            complaintScope === 'restricted' && dispatchScope === 'restricted'
              ? ['UNAVAILABLE']
              : ['LIVE DATABASE', 'USER REPORTED']
          }
          action={
            complaintScope !== 'restricted' ? (
              <Link
                to="/incidents"
                className="text-xs font-semibold text-indigo-600 hover:underline"
              >
                Open Incidents
              </Link>
            ) : (
              <Link
                to="/field-operations"
                className="text-xs font-semibold text-indigo-600 hover:underline"
              >
                Open Field Dispatch
              </Link>
            )
          }
        >
          {complaintScope !== 'restricted' ? (
            complaintsError ? (
              <DataStateNotice
                variant="error"
                title="Unable to Load Waste Complaints"
                message={complaintsError}
                sourceLabel="UNAVAILABLE"
              />
            ) : complaintsLoading ? (
              <DataStateNotice
                variant="loading"
                title="Syncing Waste Requests"
                message="Loading live Waste Management requests from Firestore..."
                sourceLabel="LIVE DATABASE"
              />
            ) : wasteComplaints.length === 0 ? (
              <DataStateNotice
                variant="empty"
                title="No Waste Collection Requests"
                message="Zero Waste Management citizen complaints are recorded in your visible Firestore scope."
                sourceLabel="LIVE DATABASE"
              />
            ) : (
              <ul className="divide-y divide-slate-100 text-xs">
                {wasteComplaints.slice(0, 6).map((item) => (
                  <li
                    key={item.complaintId}
                    className="flex items-start justify-between gap-3 py-2.5"
                  >
                    <div>
                      <p className="font-semibold text-slate-900">
                        {item.title}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500">
                        <MapPin className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                        {item.location}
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
            )
          ) : dispatchError ? (
            <DataStateNotice
              variant="error"
              title="Unable to Load Assigned Dispatches"
              message={dispatchError}
              sourceLabel="UNAVAILABLE"
            />
          ) : activeStaffDispatches.length === 0 ? (
            <DataStateNotice
              variant="empty"
              title="No Assigned Dispatches"
              message="No active field dispatches are currently assigned to your account."
              sourceLabel="LIVE DATABASE"
            />
          ) : (
            <ul className="divide-y divide-slate-100 text-xs">
              {activeStaffDispatches.slice(0, 6).map((d) => (
                <li
                  key={d.dispatchId}
                  className="flex items-start justify-between gap-3 py-2.5"
                >
                  <div>
                    <p className="font-semibold text-slate-900">{d.title}</p>
                    <p className="text-[11px] text-slate-500">
                      {d.location ?? 'Location unspecified'}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium ${DISPATCH_STATUS_META[d.status].badgeClass}`}
                  >
                    {DISPATCH_STATUS_META[d.status].label}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </PanelCard>
      </div>

      <PanelCard
        title="Live Compactor Vehicle GPS Feed"
        subtitle="Municipal fleet tracking telemetry status"
        sourceLabels={['UNAVAILABLE']}
      >
        <DataStateNotice
          variant="unavailable"
          title="Real-Time Fleet GPS Tracking Unavailable"
          message="Live AVL/GPS transponders for waste compactor vehicles are not integrated. Displayed vehicle numbers represent scheduled shift allocations only."
          sourceLabel="UNAVAILABLE"
        />
      </PanelCard>
    </div>
  );
}
