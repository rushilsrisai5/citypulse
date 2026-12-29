import { Hospital, MapPin, Phone, ShieldAlert } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  DataStateNotice,
  ProvenanceStrip,
} from '../components/ui/DataStateNotice';
import {
  PanelCard,
  SeverityBadge,
  SourceBadge,
} from '../components/ui/PanelCard';
import { getSimulatedEmergencySummary } from '../features/civic/domainAggregators';
import {
  EMERGENCY_FACILITY_LABELS,
  type EmergencyFacilityType,
} from '../features/civic/overpassService';
import { useVijayawadaInfrastructure } from '../features/civic/useVijayawadaInfrastructure';
import { COMPLAINT_STATUS_META } from '../features/complaints/types';
import { useLiveComplaints } from '../features/complaints/useLiveComplaints';
import { getDomainDatasets } from '../services/simulationService';
import type { EmergencyUnit } from '../types/citypulse';
import { formatIstDateTime } from '../utils/formatters';

export function EmergencyResponsePage() {
  const { emergencyUnits, timestamp } = getDomainDatasets();
  const emergencySummary = useMemo(
    () => getSimulatedEmergencySummary(emergencyUnits),
    [emergencyUnits],
  );
  const infrastructure = useVijayawadaInfrastructure();
  const {
    complaints,
    loading: complaintsLoading,
    error: complaintsError,
    lastUpdatedAt: complaintsUpdatedAt,
    scope: complaintScope,
  } = useLiveComplaints();

  const [readinessFilter, setReadinessFilter] = useState<
    'all' | EmergencyUnit['readiness']
  >('all');
  const [facilityFilter, setFacilityFilter] = useState<
    'all' | EmergencyFacilityType
  >('all');

  const filteredUnits =
    readinessFilter === 'all'
      ? emergencyUnits
      : emergencyUnits.filter((unit) => unit.readiness === readinessFilter);

  const facilities = useMemo(
    () => infrastructure.data?.emergencyFacilities ?? [],
    [infrastructure.data],
  );

  const filteredFacilities = useMemo(
    () =>
      facilityFilter === 'all'
        ? facilities
        : facilities.filter((f) => f.facilityType === facilityFilter),
    [facilities, facilityFilter],
  );

  const publicSafetyComplaints = useMemo(
    () => complaints.filter((item) => item.category === 'Public Safety'),
    [complaints],
  );

  const activeSafetyComplaints = useMemo(
    () =>
      publicSafetyComplaints.filter(
        (item) => item.status !== 'resolved' && item.status !== 'rejected',
      ),
    [publicSafetyComplaints],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Emergency Response
            </h1>
            {infrastructure.loading ? (
              <span className="inline-flex items-center rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-slate-600 uppercase">
                Loading OSM
              </span>
            ) : (
              <SourceBadge
                label={infrastructure.data ? 'EXTERNAL API' : 'UNAVAILABLE'}
              />
            )}
            {complaintScope !== 'restricted' ? (
              <SourceBadge label="LIVE DATABASE" />
            ) : null}
            <SourceBadge label="SIMULATED" />
          </div>
          <p className="mt-1 text-sm text-slate-600">
            External OpenStreetMap emergency facility locations in Vijayawada,
            live Firestore Public Safety reports, and clearly marked simulated
            dispatch readiness fixtures.
          </p>
        </div>
      </div>

      <ProvenanceStrip
        sourceLabel={
          infrastructure.loading
            ? null
            : infrastructure.data
              ? 'EXTERNAL API'
              : 'UNAVAILABLE'
        }
        loadingBadgeText={infrastructure.loading ? 'Loading OSM' : null}
        summary={
          infrastructure.loading
            ? 'Loading Vijayawada emergency facility locations from OpenStreetMap Overpass API...'
            : 'Hospitals, clinics, fire stations, and police stations are retrieved from OpenStreetMap Overpass geographic records.'
        }
        detail="Live hospital bed capacity, ambulance GPS locations, and real-time dispatch ETA are NOT available (marked UNAVAILABLE). The readiness board below uses SIMULATED unit records."
        timestampIso={infrastructure.lastFetchedAtIso}
        timestampPrefix="OSM retrieved"
        onRefresh={infrastructure.refresh}
        refreshing={infrastructure.refreshing}
      />

      <section
        aria-label="Emergency response summary metrics"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">
              OSM Emergency Facilities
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
            <Hospital className="h-4 w-4 text-sky-600" aria-hidden="true" />
            <p className="text-2xl font-bold text-slate-900">
              {infrastructure.loading
                ? 'Syncing...'
                : infrastructure.data
                  ? facilities.length
                  : 'Unavailable'}
            </p>
          </div>
          <p className="mt-1 text-xs text-slate-600">
            {infrastructure.data
              ? 'Geographic locations only (no capacity/availability feed)'
              : infrastructure.error ?? 'External geographic lookup pending'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">
              Live Public Safety Reports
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
                  : activeSafetyComplaints.length}
          </p>
          <p className="mt-1 text-xs text-slate-600">
            {complaintScope === 'restricted'
              ? 'Direct complaint access restricted for field_worker'
              : complaintsError
                ? complaintsError
                : `${publicSafetyComplaints.length} total Public Safety complaints in Firestore`}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">
              Demo Units Available
            </span>
            <SourceBadge label="SIMULATED" />
          </div>
          <div className="mt-2 flex items-center justify-between gap-2">
            <p className="text-2xl font-bold text-slate-900">
              {emergencySummary.availableUnits} / {emergencySummary.totalUnits}
            </p>
            <SeverityBadge level={emergencySummary.status} />
          </div>
          <p className="mt-1 text-xs text-slate-600">
            {emergencySummary.enRouteUnits} En Route · {emergencySummary.onSceneUnits}{' '}
            On Scene (simulated)
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">
              Live Ambulance &amp; Bed Telemetry
            </span>
            <SourceBadge label="UNAVAILABLE" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <ShieldAlert className="h-4 w-4 text-rose-600" aria-hidden="true" />
            <p className="text-2xl font-bold text-rose-700">Unavailable</p>
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Live 108 CAD, hospital beds &amp; ambulance GPS not connected
          </p>
        </div>
      </section>

      <PanelCard
        title="Vijayawada Emergency Facilities Directory (OpenStreetMap)"
        subtitle={
          infrastructure.loading
            ? 'Querying OpenStreetMap Overpass geographic directory for Vijayawada...'
            : infrastructure.data
              ? `Verified geographic locations from OpenStreetMap Overpass API · Retrieved ${infrastructure.data.fetchedAtIst}`
              : 'External emergency facility locations around Vijayawada (16.5062, 80.6480)'
        }
        sourceLabels={
          infrastructure.loading
            ? null
            : infrastructure.data
              ? ['EXTERNAL API']
              : ['UNAVAILABLE']
        }
        action={
          <div
            className="flex flex-wrap gap-1.5"
            role="group"
            aria-label="Filter facilities by type"
          >
            {(
              ['all', 'hospital', 'fire_station', 'police', 'clinic'] as const
            ).map((type) => (
              <button
                key={type}
                type="button"
                aria-pressed={facilityFilter === type}
                onClick={() => setFacilityFilter(type)}
                className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                  facilityFilter === type
                    ? 'border-sky-600 bg-sky-600 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {type === 'all' ? 'All' : EMERGENCY_FACILITY_LABELS[type]}
              </button>
            ))}
          </div>
        }
      >
        {infrastructure.loading ? (
          <DataStateNotice
            variant="loading"
            title="Loading Emergency Locations"
            message="Querying OpenStreetMap Overpass API for Vijayawada hospitals, fire stations, and police stations..."
            sourceLabel="EXTERNAL API"
          />
        ) : infrastructure.error || !infrastructure.data ? (
          <DataStateNotice
            variant="unavailable"
            title="External Facility Directory Unavailable"
            message={
              infrastructure.error ??
              'OpenStreetMap Overpass emergency directory could not be loaded.'
            }
            sourceLabel="UNAVAILABLE"
            onRetry={infrastructure.refresh}
            retryBusy={infrastructure.refreshing}
          />
        ) : filteredFacilities.length === 0 ? (
          <DataStateNotice
            variant="empty"
            title="No Facilities Match Filter"
            message="No tagged facilities of this category were returned by Overpass within 7 km of Vijayawada center."
            sourceLabel="EXTERNAL API"
            timestampIso={infrastructure.data.fetchedAtIso}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left text-xs">
              <caption className="sr-only">
                OpenStreetMap emergency facilities in Vijayawada
              </caption>
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                  <th scope="col" className="py-2.5 pr-4">
                    Facility Name
                  </th>
                  <th scope="col" className="py-2.5 pr-4">
                    Category
                  </th>
                  <th scope="col" className="py-2.5 pr-4">
                    Tagged Address / Phone
                  </th>
                  <th scope="col" className="py-2.5 pr-4">
                    Coordinates
                  </th>
                  <th scope="col" className="py-2.5">
                    Live Capacity
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredFacilities.slice(0, 15).map((facility) => (
                  <tr key={facility.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pr-4 font-medium text-slate-900">
                      {facility.name}
                    </td>
                    <td className="py-2.5 pr-4 text-slate-700">
                      {EMERGENCY_FACILITY_LABELS[facility.facilityType]}
                    </td>
                    <td className="py-2.5 pr-4 text-slate-600">
                      <div className="space-y-0.5">
                        <p>{facility.address ?? 'Address not tagged in OSM'}</p>
                        {facility.phone ? (
                          <p className="flex items-center gap-1 text-[11px] text-slate-500">
                            <Phone className="h-3 w-3" aria-hidden="true" />
                            {facility.phone}
                          </p>
                        ) : null}
                      </div>
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-[11px] text-slate-600">
                      {facility.latitude.toFixed(4)},{' '}
                      {facility.longitude.toFixed(4)}
                    </td>
                    <td className="py-2.5">
                      <SourceBadge label="UNAVAILABLE" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </PanelCard>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <PanelCard
          title="Simulated Dispatch Readiness Board"
          subtitle={`Demonstration fixtures only (not live CAD or ambulance GPS) · Snapshot ${formatIstDateTime(timestamp)}`}
          sourceLabels={['SIMULATED']}
          action={
            <div
              className="flex flex-wrap gap-1.5"
              role="group"
              aria-label="Filter by readiness"
            >
              {(['all', 'Available', 'En Route', 'On Scene'] as const).map(
                (state) => (
                  <button
                    key={state}
                    type="button"
                    aria-pressed={readinessFilter === state}
                    onClick={() => setReadinessFilter(state)}
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                      readinessFilter === state
                        ? 'border-indigo-600 bg-indigo-600 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {state === 'all' ? 'All Units' : state}
                  </button>
                ),
              )}
            </div>
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] border-collapse text-left text-xs">
              <caption className="sr-only">
                Simulated emergency response units in Vijayawada
              </caption>
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                  <th scope="col" className="py-2.5 pr-4">
                    Unit Code
                  </th>
                  <th scope="col" className="py-2.5 pr-4">
                    Service
                  </th>
                  <th scope="col" className="py-2.5 pr-4">
                    Station Hub
                  </th>
                  <th scope="col" className="py-2.5 pr-4">
                    Readiness
                  </th>
                  <th scope="col" className="py-2.5">
                    Alert Level
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredUnits.map((unit) => (
                  <tr key={unit.id} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-4 font-mono font-semibold text-slate-900">
                      {unit.unitCode}
                    </td>
                    <td className="py-3 pr-4 font-medium text-slate-800">
                      {unit.serviceType}
                    </td>
                    <td className="py-3 pr-4 text-slate-600">{unit.station}</td>
                    <td className="py-3 pr-4">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                        {unit.readiness}
                      </span>
                    </td>
                    <td className="py-3">
                      <SeverityBadge level={unit.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </PanelCard>

        <PanelCard
          title="Live Public Safety Citizen Reports"
          subtitle={
            complaintScope === 'citywide'
              ? `Live Firestore Public Safety complaints${complaintsUpdatedAt ? ` · Synced ${formatIstDateTime(complaintsUpdatedAt)}` : ''}`
              : complaintScope === 'citizen_own'
                ? 'Your submitted Public Safety complaints in Firestore'
                : 'Direct complaint reads restricted for field_worker'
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
                Open Incidents
              </Link>
            ) : undefined
          }
        >
          {complaintScope === 'restricted' ? (
            <DataStateNotice
              variant="restricted"
              title="Complaint Feed Restricted"
              message="Direct citizen complaint queries are blocked for field_worker accounts by Firestore rules. View assigned tasks on Field Dispatch."
              sourceLabel="UNAVAILABLE"
            />
          ) : complaintsError ? (
            <DataStateNotice
              variant="error"
              title="Unable to Load Public Safety Reports"
              message={complaintsError}
              sourceLabel="UNAVAILABLE"
            />
          ) : complaintsLoading ? (
            <DataStateNotice
              variant="loading"
              title="Syncing Safety Reports"
              message="Loading Public Safety reports from Firestore..."
              sourceLabel="LIVE DATABASE"
            />
          ) : publicSafetyComplaints.length === 0 ? (
            <DataStateNotice
              variant="empty"
              title="No Public Safety Complaints"
              message="Zero Public Safety citizen complaints exist in your visible Firestore scope."
              sourceLabel="LIVE DATABASE"
            />
          ) : (
            <ul className="divide-y divide-slate-100 text-xs">
              {publicSafetyComplaints.slice(0, 6).map((item) => (
                <li
                  key={item.complaintId}
                  className="flex items-start justify-between gap-3 py-2.5"
                >
                  <div>
                    <p className="font-semibold text-slate-900">{item.title}</p>
                    <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500">
                      <MapPin className="h-3 w-3 text-rose-600" aria-hidden="true" />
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
          )}
        </PanelCard>
      </div>
    </div>
  );
}
