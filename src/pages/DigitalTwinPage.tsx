import { MapPin } from 'lucide-react';
import { useMemo, useState } from 'react';
import { VijayawadaTwinMap } from '../components/maps/VijayawadaTwinMap';
import { ProvenanceStrip } from '../components/ui/DataStateNotice';
import {
  DemoBadge,
  PanelCard,
  SeverityBadge,
  SourceBadge,
} from '../components/ui/PanelCard';
import { DEMO_SNAPSHOT_TIMESTAMP } from '../data/vijayawadaData';
import {
  buildComplaintHotspotClusters,
  DEFAULT_HOTSPOT_FILTERS,
  filterComplaintsForHotspots,
  summarizeComplaintHotspots,
  type HotspotFilterState,
} from '../features/civic/complaintHotspots';
import { useVijayawadaInfrastructure } from '../features/civic/useVijayawadaInfrastructure';
import { useLiveComplaints } from '../features/complaints/useLiveComplaints';
import { useLiveEnvironment } from '../features/environment/useLiveEnvironment';
import { LiveComplaintHotspotsPanel } from '../features/twin/LiveComplaintHotspotsPanel';
import { ScenarioControls } from '../features/twin/ScenarioControls';
import { getScenarioAdjustedNodes } from '../services/simulationService';
import type {
  DataProvenanceLabel,
  SimulationScenarioId,
} from '../types/citypulse';
import { formatIstDateTime } from '../utils/formatters';

export function DigitalTwinPage() {
  const [scenarioId, setScenarioId] =
    useState<SimulationScenarioId>('baseline');
  const [hotspotFilters, setHotspotFilters] = useState<HotspotFilterState>(
    DEFAULT_HOTSPOT_FILTERS,
  );
  const [initialNowMs] = useState(() => Date.now());
  const {
    complaints,
    loading: complaintsLoading,
    error: complaintsError,
    lastUpdatedAt: complaintsUpdatedAt,
    scope: complaintScope,
  } = useLiveComplaints();
  const environment = useLiveEnvironment();
  const infrastructure = useVijayawadaInfrastructure();

  const referenceNowMs = useMemo(() => {
    if (complaintsUpdatedAt) {
      const parsed = Date.parse(complaintsUpdatedAt);
      if (Number.isFinite(parsed)) return parsed;
    }
    return initialNowMs;
  }, [complaintsUpdatedAt, initialNowMs]);

  const filteredHotspots = useMemo(
    () =>
      filterComplaintsForHotspots(complaints, hotspotFilters, referenceNowMs),
    [complaints, hotspotFilters, referenceNowMs],
  );
  const hotspotClusters = useMemo(
    () => buildComplaintHotspotClusters(filteredHotspots.geolocatedComplaints),
    [filteredHotspots.geolocatedComplaints],
  );
  const hotspotSummary = useMemo(
    () => summarizeComplaintHotspots(filteredHotspots, hotspotClusters),
    [filteredHotspots, hotspotClusters],
  );

  const nodes = useMemo(
    () => getScenarioAdjustedNodes(scenarioId),
    [scenarioId],
  );
  const geolocatedCount = filteredHotspots.geolocatedComplaints.length;
  const externalFacilityCount =
    infrastructure.data?.emergencyFacilities.length ?? 0;
  const hasExternalData = Boolean(
    environment.weather ||
      environment.airQuality ||
      externalFacilityCount > 0,
  );
  const hasUnavailableExternal = Boolean(
    environment.error ||
      infrastructure.error ||
      complaintsError ||
      complaintScope === 'restricted',
  );

  const mapSourceLabels: DataProvenanceLabel[] = [
    ...(geolocatedCount > 0 ? (['LIVE DATABASE'] as const) : []),
    ...(hasExternalData ? (['EXTERNAL API'] as const) : []),
    'SIMULATED',
    ...(hasUnavailableExternal ? (['UNAVAILABLE'] as const) : []),
  ];

  const [selectedNodeId, setSelectedNodeId] = useState<string>(nodes[0].id);

  const selectedNode =
    nodes.find((node) => node.id === selectedNodeId) ?? nodes[0];

  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Vijayawada Digital Twin
          </h1>
          <SourceBadge label="SIMULATED" />
          {hasExternalData ? <SourceBadge label="EXTERNAL API" /> : null}
          {geolocatedCount > 0 ? <SourceBadge label="LIVE DATABASE" /> : null}
        </div>
        <p className="mt-1 text-sm text-slate-600">
          Multi-layer geospatial twin combining Open-Meteo model grid telemetry,
          OpenStreetMap emergency locations, live citizen complaints, and
          simulated infrastructure scenario nodes.
        </p>
      </div>

      <ProvenanceStrip
        sourceLabel="SIMULATED"
        summary="Scenario presets and landmark infrastructure nodes remain SIMULATED digital twin models."
        detail="Overlaid Open-Meteo Weather/US AQI and OpenStreetMap emergency locations carry EXTERNAL API badges; geolocated complaints carry LIVE DATABASE badges."
        timestampIso={DEMO_SNAPSHOT_TIMESTAMP}
        timestampPrefix="Scenario snapshot"
      />

      <PanelCard
        title="Simulation Scenario Presets"
        subtitle="Switch operating scenarios to evaluate simulated node conditions across Vijayawada"
        sourceLabels={['SIMULATED']}
      >
        <ScenarioControls
          selectedScenario={scenarioId}
          onSelectScenario={setScenarioId}
        />
      </PanelCard>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <PanelCard
            title="Geospatial Twin Canvas"
            subtitle={`OpenStreetMap base · Centered 16.5062° N, 80.6480° E · ${hotspotClusters.length} hotspot(s) · ${geolocatedCount} live complaint(s) · ${externalFacilityCount} OSM feature(s)`}
            sourceLabels={mapSourceLabels}
          >
            <VijayawadaTwinMap
              nodes={nodes}
              liveComplaints={filteredHotspots.filteredComplaints}
              hotspotClusters={hotspotClusters}
              liveEnvironment={environment}
              externalFacilities={infrastructure.data?.emergencyFacilities ?? []}
              externalFacilitiesUnavailable={Boolean(infrastructure.error)}
              heightClassName="h-[420px] lg:h-[520px]"
              selectedNodeId={selectedNode.id}
              onSelectNode={(node) => setSelectedNodeId(node.id)}
            />
          </PanelCard>
        </div>

        <PanelCard
          title="Node & Layer Inspector"
          subtitle="Select a landmark below or inspect live external map feeds"
          sourceLabels={
            hasExternalData ? ['SIMULATED', 'EXTERNAL API'] : ['SIMULATED']
          }
        >
          <div className="space-y-4">
            <div className="flex flex-wrap gap-1.5">
              {nodes.map((node) => {
                const active = node.id === selectedNode.id;
                return (
                  <button
                    key={node.id}
                    type="button"
                    onClick={() => setSelectedNodeId(node.id)}
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                      active
                        ? 'border-indigo-600 bg-indigo-600 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {node.name}
                  </button>
                );
              })}
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">
                    {selectedNode.name}
                  </h3>
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                    <MapPin
                      className="h-3.5 w-3.5 text-indigo-600"
                      aria-hidden="true"
                    />
                    {selectedNode.zone}
                  </p>
                </div>
                <SeverityBadge level={selectedNode.status} />
              </div>

              <p className="mt-3 text-xs leading-relaxed text-slate-600">
                {selectedNode.summary}
              </p>

              <dl className="mt-4 space-y-2 border-t border-slate-200 pt-3 text-xs">
                {selectedNode.metrics.map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center justify-between"
                  >
                    <dt className="text-slate-500">{item.label}</dt>
                    <dd className="font-semibold text-slate-900">
                      {item.value}
                    </dd>
                  </div>
                ))}
                <div className="flex items-center justify-between border-t border-slate-200 pt-2 text-[11px] text-slate-500">
                  <dt>Coordinates</dt>
                  <dd className="font-mono">
                    {selectedNode.coordinates[0].toFixed(4)},{' '}
                    {selectedNode.coordinates[1].toFixed(4)}
                  </dd>
                </div>
              </dl>

              <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500">
                <DemoBadge />
                <span>{formatIstDateTime(selectedNode.timestamp)}</span>
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3.5 text-xs">
              <p className="font-semibold text-slate-900">
                External Map Overlay Feeds
              </p>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-600">Open-Meteo Grid</span>
                {environment.loading &&
                !environment.weather &&
                !environment.airQuality ? (
                  <span className="inline-flex items-center rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-slate-600 uppercase">
                    Loading
                  </span>
                ) : (
                  <SourceBadge
                    label={
                      environment.weather || environment.airQuality
                        ? 'EXTERNAL API'
                        : 'UNAVAILABLE'
                    }
                  />
                )}
              </div>
              <p className="text-[11px] text-slate-500">
                {environment.airQuality || environment.weather
                  ? `${environment.weather?.temperatureC ?? '—'} °C · ${environment.airQuality?.usAqi ?? '—'} US AQI · ${environment.lastFetchedAtIst ?? ''}`
                  : environment.error ?? 'Loading external atmosphere feed...'}
              </p>

              <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
                <span className="text-slate-600">OSM Emergency POIs</span>
                {infrastructure.loading && !infrastructure.data ? (
                  <span className="inline-flex items-center rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-slate-600 uppercase">
                    Loading OSM
                  </span>
                ) : (
                  <SourceBadge
                    label={
                      infrastructure.data ? 'EXTERNAL API' : 'UNAVAILABLE'
                    }
                  />
                )}
              </div>
              <p className="text-[11px] text-slate-500">
                {infrastructure.data
                  ? `${externalFacilityCount} facilities plotted · Retrieved ${infrastructure.data.fetchedAtIst}`
                  : infrastructure.error ?? 'Loading Overpass geographic POIs...'}
              </p>
            </div>
          </div>
        </PanelCard>
      </div>

      <LiveComplaintHotspotsPanel
        scope={complaintScope}
        loading={complaintsLoading}
        error={complaintsError}
        lastUpdatedAt={complaintsUpdatedAt}
        filters={hotspotFilters}
        onChangeFilters={setHotspotFilters}
        availableWards={filteredHotspots.availableWards}
        clusters={hotspotClusters}
        summary={hotspotSummary}
      />
    </div>
  );
}
