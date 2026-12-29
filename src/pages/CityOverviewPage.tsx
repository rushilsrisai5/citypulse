import { CloudSun, RefreshCw } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  AirQualityTrendChartCard,
  IncidentStatisticsChartCard,
  TrafficTrendChartCard,
  WaterSupplyChartCard,
} from '../components/dashboard/DashboardCharts';
import { DemoDataBanner } from '../components/dashboard/DemoDataBanner';
import { IncidentsList } from '../components/dashboard/IncidentsList';
import { KpiCard } from '../components/dashboard/KpiCard';
import { VijayawadaTwinMap } from '../components/maps/VijayawadaTwinMap';
import { PanelCard, SourceBadge } from '../components/ui/PanelCard';
import {
  getSimulatedEmergencySummary,
  getSimulatedTrafficSummary,
  getSimulatedWasteSummary,
  getSimulatedWaterSummary,
} from '../features/civic/domainAggregators';
import { useVijayawadaInfrastructure } from '../features/civic/useVijayawadaInfrastructure';
import { useLiveComplaints } from '../features/complaints/useLiveComplaints';
import { useLiveEnvironment } from '../features/environment/useLiveEnvironment';
import {
  getDomainDatasets,
  getSimulatedOverviewData,
} from '../services/simulationService';
import type {
  DataProvenanceLabel,
  KpiMetric,
  TwinLocationNode,
} from '../types/citypulse';

export function CityOverviewPage() {
  const overview = getSimulatedOverviewData();
  const { corridors, waterZones, wasteZones, emergencyUnits, timestamp } =
    getDomainDatasets();

  const {
    complaints,
    loading: complaintsLoading,
    error: complaintsError,
    lastUpdatedAt,
    scope,
  } = useLiveComplaints();
  const environment = useLiveEnvironment();
  const infrastructure = useVijayawadaInfrastructure();
  const [selectedNode, setSelectedNode] = useState<TwinLocationNode>(
    overview.nodes[0],
  );

  const liveKpis: KpiMetric[] = useMemo(() => {
    const activeComplaints = complaints.filter(
      (item) => item.status !== 'resolved' && item.status !== 'rejected',
    );
    const closedCount = complaints.length - activeComplaints.length;
    const fallbackTimestamp =
      environment.lastFetchedAtIso ?? lastUpdatedAt ?? overview.timestamp;

    const liveComplaintKpi: KpiMetric =
      scope === 'restricted'
        ? {
            id: 'active-incidents',
            label: 'Citizen Complaints',
            value: 'Restricted',
            sublabel: 'Direct complaint reads unavailable for field_worker role',
            trend: 'Policy scoped',
            trendDirection: 'stable',
            status: 'normal',
            category: 'incidents',
            source: 'unavailable',
            isSimulated: false,
            timestamp: fallbackTimestamp,
            provenanceLabels: ['UNAVAILABLE'],
          }
        : complaintsError
          ? {
              id: 'active-incidents',
              label: 'Citizen Complaints',
              value: 'Unavailable',
              sublabel: complaintsError,
              trend: 'Firestore sync error',
              trendDirection: 'stable',
              status: 'high',
              category: 'incidents',
              source: 'unavailable',
              isSimulated: false,
              timestamp: fallbackTimestamp,
              provenanceLabels: ['UNAVAILABLE'],
            }
          : complaintsLoading
            ? {
                id: 'active-incidents',
                label:
                  scope === 'citizen_own'
                    ? 'My Active Complaints'
                    : 'Active Citizen Complaints',
                value: 'Syncing...',
                sublabel: 'Loading live Firestore complaint records',
                trend: 'Connecting',
                trendDirection: 'stable',
                status: 'normal',
                category: 'incidents',
                source: 'live',
                isSimulated: false,
                timestamp: fallbackTimestamp,
                provenanceLabels: ['LIVE DATABASE', 'USER REPORTED'],
              }
            : {
                id: 'active-incidents',
                label:
                  scope === 'citizen_own'
                    ? 'My Active Complaints'
                    : 'Active Citizen Complaints',
                value: String(activeComplaints.length),
                sublabel:
                  complaints.length === 0
                    ? 'No active complaints in Firestore'
                    : `${complaints.length} total · ${closedCount} resolved/closed`,
                trend:
                  scope === 'citywide'
                    ? 'Live citywide Firestore stream'
                    : 'Live account Firestore stream',
                trendDirection: activeComplaints.length > 0 ? 'up' : 'stable',
                status:
                  activeComplaints.length >= 10
                    ? 'high'
                    : activeComplaints.length > 0
                      ? 'moderate'
                      : 'normal',
                category: 'incidents',
                source: 'live',
                isSimulated: false,
                timestamp: lastUpdatedAt ?? fallbackTimestamp,
                provenanceLabels: ['LIVE DATABASE', 'USER REPORTED'],
              };

    const trafficRollup = getSimulatedTrafficSummary(corridors);
    const waterRollup = getSimulatedWaterSummary(waterZones);
    const wasteRollup = getSimulatedWasteSummary(wasteZones);
    const emergencyRollup = getSimulatedEmergencySummary(emergencyUnits);

    const trafficKpi: KpiMetric = {
      id: 'traffic-congestion',
      label: 'Traffic Congestion',
      value: `${trafficRollup.avgCongestionPct}%`,
      sublabel: `Mean across ${trafficRollup.corridorCount} simulated corridors · Avg ${trafficRollup.avgSpeedKmh} km/h`,
      trend: `${trafficRollup.elevatedCount} elevated corridor(s) (simulated)`,
      trendDirection: 'stable',
      status: trafficRollup.status,
      category: 'traffic',
      source: 'simulated',
      isSimulated: true,
      timestamp,
      provenanceLabels: ['SIMULATED'],
    };

    const { weather, airQuality } = environment;
    const liveEnvironmentKpi: KpiMetric = environment.loading
      ? {
          id: 'air-quality-index',
          label: 'Air Quality & Weather (US AQI)',
          value: 'Syncing...',
          sublabel:
            'Fetching Open-Meteo gridded Weather & US AQI estimates for Vijayawada',
          trend: 'Connecting',
          trendDirection: 'stable',
          status: 'normal',
          category: 'environment',
          source: 'external',
          isSimulated: false,
          timestamp: fallbackTimestamp,
          provenanceLabels: ['EXTERNAL API'],
        }
      : airQuality && weather
        ? {
            id: 'air-quality-index',
            label: 'Air Quality & Weather (US AQI)',
            value: `${airQuality.usAqi} US AQI`,
            sublabel: `PM2.5: ${airQuality.pm25} µg/m³ · ${airQuality.primaryClassification.categoryLabel} (US AQI) · ${weather.temperatureC} °C ${weather.weatherLabel}`,
            trend: `Feels ${weather.apparentTemperatureC} °C · ${weather.relativeHumidityPct}% RH · Wind ${weather.windSpeedKmh} km/h`,
            trendDirection: 'stable',
            status: airQuality.primaryClassification.severity,
            category: 'environment',
            source: 'external',
            isSimulated: false,
            timestamp: airQuality.observationTimeIso,
            provenanceLabels: ['EXTERNAL API'],
          }
        : airQuality
          ? {
              id: 'air-quality-index',
              label: 'Air Quality & Weather (US AQI)',
              value: `${airQuality.usAqi} US AQI`,
              sublabel: `PM2.5: ${airQuality.pm25} µg/m³ · ${airQuality.primaryClassification.categoryLabel} (US AQI) · Weather unavailable`,
              trend: 'Open-Meteo model grid (not municipal sensors)',
              trendDirection: 'stable',
              status: airQuality.primaryClassification.severity,
              category: 'environment',
              source: 'external',
              isSimulated: false,
              timestamp: airQuality.observationTimeIso,
              provenanceLabels: ['EXTERNAL API'],
            }
          : weather
            ? {
                id: 'air-quality-index',
                label: 'Air Quality & Weather',
                value: `${weather.temperatureC} °C`,
                sublabel: `${weather.weatherLabel} · Feels ${weather.apparentTemperatureC} °C · ${weather.relativeHumidityPct}% RH · US AQI unavailable`,
                trend: `Wind ${weather.windSpeedKmh} km/h · Precip ${weather.precipitationMm} mm`,
                trendDirection: 'stable',
                status: 'moderate',
                category: 'environment',
                source: 'external',
                isSimulated: false,
                timestamp: weather.observationTimeIso,
                provenanceLabels: ['EXTERNAL API', 'UNAVAILABLE'],
              }
            : {
                id: 'air-quality-index',
                label: 'Air Quality & Weather',
                value: 'Unavailable',
                sublabel:
                  environment.error ??
                  'Open-Meteo Weather & Air Quality feeds are currently unavailable.',
                trend: 'External API unavailable',
                trendDirection: 'stable',
                status: 'high',
                category: 'environment',
                source: 'unavailable',
                isSimulated: false,
                timestamp: fallbackTimestamp,
                provenanceLabels: ['UNAVAILABLE'],
              };

    const waterKpi: KpiMetric = {
      id: 'water-supply-status',
      label: 'Water Supply Coverage',
      value: `${waterRollup.avgCoveragePct}%`,
      sublabel: `${waterRollup.totalSupplyMld} MLD delivered across ${waterRollup.zoneCount} zones · Mean ${waterRollup.avgPressurePsi} PSI`,
      trend: 'Simulated Barrage benchmark 11.8 ft',
      trendDirection: 'stable',
      status: waterRollup.status,
      category: 'water',
      source: 'simulated',
      isSimulated: true,
      timestamp,
      provenanceLabels: ['SIMULATED'],
    };

    const wasteKpi: KpiMetric = {
      id: 'waste-collection',
      label: 'Waste Collection',
      value: `${wasteRollup.completionPct}%`,
      sublabel: `${wasteRollup.collectedTons} / ${wasteRollup.targetTons} MT cleared · ${wasteRollup.activeVehicles} scheduled vehicles`,
      trend: `Mean segregation ${wasteRollup.avgSegregationPct}% (simulated)`,
      trendDirection: 'up',
      status: wasteRollup.status,
      category: 'waste',
      source: 'simulated',
      isSimulated: true,
      timestamp,
      provenanceLabels: ['SIMULATED'],
    };

    const emergencyKpi: KpiMetric = {
      id: 'emergency-services',
      label: 'Emergency Units (Demo)',
      value: `${emergencyRollup.availableUnits} / ${emergencyRollup.totalUnits}`,
      sublabel: `${emergencyRollup.enRouteUnits} En Route · ${emergencyRollup.onSceneUnits} On Scene · ${infrastructure.data ? `${infrastructure.data.emergencyFacilities.length} OSM facilities` : 'OSM directory pending/unavailable'}`,
      trend: `Demo avg ${emergencyRollup.avgResponseMin} min (live CAD unavailable)`,
      trendDirection: 'stable',
      status: emergencyRollup.status,
      category: 'emergency',
      source: 'simulated',
      isSimulated: true,
      timestamp,
      provenanceLabels: ['SIMULATED'],
    };

    return [
      liveComplaintKpi,
      trafficKpi,
      liveEnvironmentKpi,
      waterKpi,
      wasteKpi,
      emergencyKpi,
    ];
  }, [
    complaints,
    complaintsError,
    complaintsLoading,
    corridors,
    emergencyUnits,
    environment,
    infrastructure.data,
    lastUpdatedAt,
    overview.timestamp,
    scope,
    timestamp,
    wasteZones,
    waterZones,
  ]);

  const geolocatedCount = complaints.filter(
    (item) => item.latitude !== null && item.longitude !== null,
  ).length;
  const externalFacilities = infrastructure.data?.emergencyFacilities ?? [];
  const hasExternalMapFeatures = Boolean(
    environment.weather ||
      environment.airQuality ||
      externalFacilities.length > 0,
  );
  const mapSourceLabels: DataProvenanceLabel[] = [
    ...(geolocatedCount > 0 ? (['LIVE DATABASE'] as const) : []),
    ...(hasExternalMapFeatures ? (['EXTERNAL API'] as const) : []),
    'SIMULATED',
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            City Overview
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Unified municipal telemetry &amp; geospatial operational command for
            Vijayawada, Andhra Pradesh.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-xs">
          <CloudSun
            className="h-4 w-4 shrink-0 text-sky-600"
            aria-hidden="true"
          />
          <SourceBadge
            label={
              environment.status === 'unavailable' ||
              environment.status === 'error'
                ? 'UNAVAILABLE'
                : 'EXTERNAL API'
            }
          />
          {environment.loading ? (
            <span className="text-slate-600">
              Syncing Vijayawada Open-Meteo Weather &amp; US AQI...
            </span>
          ) : environment.weather ? (
            <span className="text-slate-700">
              <strong className="font-semibold text-slate-900">
                {environment.weather.temperatureC} °C
              </strong>{' '}
              · {environment.weather.weatherLabel} · Feels{' '}
              {environment.weather.apparentTemperatureC} °C ·{' '}
              {environment.weather.relativeHumidityPct}% RH · Wind{' '}
              {environment.weather.windSpeedKmh} km/h · Precip{' '}
              {environment.weather.precipitationMm} mm
              {environment.airQuality
                ? ` · ${environment.airQuality.usAqi} US AQI`
                : ' · US AQI unavailable'}
              <span className="text-slate-500">
                {' '}
                (Open-Meteo grid · Observed {environment.weather.observationTimeIst}
                {environment.lastFetchedAtIst
                  ? ` · Updated ${environment.lastFetchedAtIst}`
                  : ''}
                )
              </span>
            </span>
          ) : environment.airQuality ? (
            <span className="text-slate-700">
              <strong className="font-semibold text-slate-900">
                {environment.airQuality.usAqi} US AQI
              </strong>{' '}
              ({environment.airQuality.primaryClassification.categoryLabel}) ·
              Weather unavailable
              <span className="text-slate-500">
                {' '}
                (Open-Meteo grid · Observed{' '}
                {environment.airQuality.observationTimeIst})
              </span>
            </span>
          ) : (
            <span className="text-rose-700">
              Open-Meteo Weather &amp; Air Quality unavailable
            </span>
          )}

          <button
            type="button"
            disabled={environment.loading || environment.refreshing}
            onClick={environment.refresh}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3 w-3 ${environment.refreshing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            {environment.refreshing ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>
      </div>

      <DemoDataBanner
        timestamp={
          environment.lastFetchedAtIso ?? lastUpdatedAt ?? overview.timestamp
        }
        contextLabel="Citizen Complaints are LIVE DATABASE records; Vijayawada Weather, US AQI & OSM emergency locations are EXTERNAL API data; Traffic, Water, Waste & Emergency Readiness cards match each module's SIMULATED benchmark datasets."
      />

      {environment.status === 'partial_success' && environment.error ? (
        <div
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900"
        >
          <span className="font-semibold">Partial Open-Meteo API status:</span>{' '}
          {environment.error}
        </div>
      ) : null}

      <section aria-label="City key performance indicators">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {liveKpis.map((metric) => (
            <KpiCard key={metric.id} metric={metric} />
          ))}
        </div>
      </section>

      <PanelCard
        title="Vijayawada Digital Twin Map"
        subtitle={`Focused node: ${selectedNode.name} (${selectedNode.zone}) · ${geolocatedCount} live complaint(s) · ${externalFacilities.length} OSM emergency feature(s)`}
        sourceLabels={mapSourceLabels}
      >
        <VijayawadaTwinMap
          nodes={overview.nodes}
          liveComplaints={complaints}
          liveEnvironment={environment}
          externalFacilities={externalFacilities}
          externalFacilitiesUnavailable={Boolean(infrastructure.error)}
          selectedNodeId={selectedNode.id}
          onSelectNode={setSelectedNode}
        />
      </PanelCard>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <IncidentStatisticsChartCard
          complaints={complaints}
          loading={complaintsLoading}
          error={complaintsError}
          restrictedReason={
            scope === 'restricted'
              ? 'Direct complaint records are restricted for field_worker accounts.'
              : null
          }
          lastUpdatedAt={lastUpdatedAt}
        />
        <TrafficTrendChartCard />
        <AirQualityTrendChartCard
          mode="live"
          airQuality={environment.airQuality}
          loading={environment.loading}
          error={environment.airQualityError}
          lastFetchedAtIst={environment.lastFetchedAtIst}
        />
        <WaterSupplyChartCard />
      </div>

      <IncidentsList
        complaints={complaints}
        loading={complaintsLoading}
        error={complaintsError}
        scope={scope}
        lastUpdatedAt={lastUpdatedAt}
      />
    </div>
  );
}
