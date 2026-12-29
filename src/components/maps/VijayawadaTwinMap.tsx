import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { useMemo } from 'react';
import {
  Circle,
  LayerGroup,
  LayersControl,
  MapContainer,
  Marker,
  Popup,
  TileLayer,
} from 'react-leaflet';
import { VIJAYAWADA_CENTER } from '../../data/vijayawadaData';
import type {
  ComplaintHotspotCluster,
  HotspotIntensityLevel,
} from '../../features/civic/complaintHotspots';
import {
  EMERGENCY_FACILITY_LABELS,
  type ExternalEmergencyFacility,
} from '../../features/civic/overpassService';
import {
  COMPLAINT_STATUS_META,
  type CitizenComplaint,
} from '../../features/complaints/types';
import { VIJAYAWADA_ENVIRONMENT_COORDINATES } from '../../features/environment/environmentService';
import type { LiveEnvironmentState } from '../../features/environment/types';
import type { ModuleCategory, TwinLocationNode } from '../../types/citypulse';
import {
  formatIstDateTime,
  formatIstShortTime,
  SEVERITY_STYLES,
} from '../../utils/formatters';
import { DemoBadge, SeverityBadge, SourceBadge } from '../ui/PanelCard';

interface VijayawadaTwinMapProps {
  nodes: TwinLocationNode[];
  liveComplaints?: CitizenComplaint[];
  hotspotClusters?: readonly ComplaintHotspotCluster[];
  liveEnvironment?: LiveEnvironmentState;
  externalFacilities?: ExternalEmergencyFacility[];
  externalFacilitiesUnavailable?: boolean;
  heightClassName?: string;
  selectedNodeId?: string;
  onSelectNode?: (node: TwinLocationNode) => void;
}

const CATEGORY_LABELS: Record<ModuleCategory, string> = {
  traffic: 'Traffic & Corridors (Simulated)',
  water: 'Water & Barrage (Simulated)',
  environment: 'Environment Nodes (Simulated)',
  waste: 'Waste & Industrial (Simulated)',
  emergency: 'Emergency Units (Simulated)',
};

const CATEGORY_SHORT_CODE: Record<ModuleCategory, string> = {
  traffic: 'TRF',
  water: 'WTR',
  environment: 'ENV',
  waste: 'SWM',
  emergency: 'EMS',
};

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function createCustomMarkerIcon(
  node: TwinLocationNode,
  isSelected: boolean,
): L.DivIcon {
  const statusHex = SEVERITY_STYLES[node.status].hex;
  const code = CATEGORY_SHORT_CODE[node.category];
  const ringStyle = isSelected
    ? 'box-shadow: 0 0 0 3px #4f46e5, 0 4px 12px rgba(15, 23, 42, 0.28);'
    : 'box-shadow: 0 3px 8px rgba(15, 23, 42, 0.25);';

  return L.divIcon({
    className: 'citypulse-div-icon',
    iconSize: [120, 36],
    iconAnchor: [18, 18],
    popupAnchor: [0, -18],
    html: `
      <div style="display:inline-flex;align-items:center;gap:6px;background:#0f172a;color:#f8fafc;border:1.5px solid ${statusHex};border-radius:9999px;padding:4px 9px 4px 6px;font-family:Inter,system-ui,sans-serif;font-size:11px;font-weight:600;white-space:nowrap;${ringStyle}">
        <span style="display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;border-radius:9999px;background:${statusHex};color:#ffffff;font-size:9px;font-weight:700;">${code}</span>
        <span>${escapeHtml(node.name)}</span>
      </div>
    `,
  });
}

function createComplaintMarkerIcon(statusLabel: string): L.DivIcon {
  return L.divIcon({
    className: 'citypulse-complaint-icon',
    iconSize: [140, 32],
    iconAnchor: [16, 16],
    popupAnchor: [0, -16],
    html: `
      <div style="display:inline-flex;align-items:center;gap:6px;background:#065f46;color:#ecfdf5;border:1.5px solid #34d399;border-radius:9999px;padding:3px 9px 3px 6px;font-family:Inter,system-ui,sans-serif;font-size:11px;font-weight:600;white-space:nowrap;box-shadow:0 3px 8px rgba(15,23,42,0.25);">
        <span style="display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;border-radius:9999px;background:#10b981;color:#ffffff;font-size:9px;font-weight:700;">CMP</span>
        <span>${escapeHtml(statusLabel)}</span>
      </div>
    `,
  });
}

const HOTSPOT_COLOR_BY_LEVEL: Record<
  HotspotIntensityLevel,
  { stroke: string; fill: string; bg: string }
> = {
  low: { stroke: '#d97706', fill: '#fbbf24', bg: '#78350f' },
  elevated: { stroke: '#ea580c', fill: '#fb923c', bg: '#7c2d12' },
  high: { stroke: '#dc2626', fill: '#f87171', bg: '#7f1d1d' },
  critical: { stroke: '#991b1b', fill: '#ef4444', bg: '#450a0a' },
};

function createHotspotClusterIcon(cluster: ComplaintHotspotCluster): L.DivIcon {
  const palette = HOTSPOT_COLOR_BY_LEVEL[cluster.intensityLevel];
  return L.divIcon({
    className: 'citypulse-hotspot-icon',
    iconSize: [148, 32],
    iconAnchor: [16, 16],
    popupAnchor: [0, -16],
    html: `
      <div style="display:inline-flex;align-items:center;gap:6px;background:${palette.bg};color:#fff7ed;border:1.5px solid ${palette.fill};border-radius:9999px;padding:3px 9px 3px 5px;font-family:Inter,system-ui,sans-serif;font-size:11px;font-weight:700;white-space:nowrap;box-shadow:0 3px 8px rgba(15,23,42,0.28);">
        <span style="display:inline-flex;align-items:center;justify-content:center;min-width:18px;height:18px;padding:0 4px;border-radius:9999px;background:${palette.stroke};color:#ffffff;font-size:10px;font-weight:800;">${cluster.totalCount}</span>
        <span>${escapeHtml(cluster.areaLabel)}</span>
      </div>
    `,
  });
}

function createExternalBadgeIcon(
  code: string,
  label: string,
  accentHex: string,
): L.DivIcon {
  return L.divIcon({
    className: 'citypulse-external-icon',
    iconSize: [150, 32],
    iconAnchor: [16, 16],
    popupAnchor: [0, -16],
    html: `
      <div style="display:inline-flex;align-items:center;gap:6px;background:#0c4a6e;color:#f0f9ff;border:1.5px solid ${accentHex};border-radius:9999px;padding:3px 9px 3px 6px;font-family:Inter,system-ui,sans-serif;font-size:11px;font-weight:600;white-space:nowrap;box-shadow:0 3px 8px rgba(15,23,42,0.25);">
        <span style="display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;border-radius:9999px;background:${accentHex};color:#ffffff;font-size:9px;font-weight:700;">${escapeHtml(code)}</span>
        <span>${escapeHtml(label)}</span>
      </div>
    `,
  });
}

export function VijayawadaTwinMap({
  nodes,
  liveComplaints = [],
  hotspotClusters = [],
  liveEnvironment,
  externalFacilities = [],
  externalFacilitiesUnavailable = false,
  heightClassName = 'h-[360px] sm:h-[420px] lg:h-[460px]',
  selectedNodeId,
  onSelectNode,
}: VijayawadaTwinMapProps) {
  const geolocatedComplaints = useMemo(
    () =>
      liveComplaints
        .filter(
          (item): item is CitizenComplaint & { latitude: number; longitude: number } =>
            typeof item.latitude === 'number' &&
            Number.isFinite(item.latitude) &&
            typeof item.longitude === 'number' &&
            Number.isFinite(item.longitude),
        )
        .slice(0, 150),
    [liveComplaints],
  );

  const groupedNodes = useMemo(() => {
    const groups: Record<ModuleCategory, TwinLocationNode[]> = {
      traffic: [],
      water: [],
      environment: [],
      waste: [],
      emergency: [],
    };
    for (const node of nodes) {
      groups[node.category].push(node);
    }
    return groups;
  }, [nodes]);

  const activeCategories = (
    Object.keys(groupedNodes) as ModuleCategory[]
  ).filter((category) => groupedNodes[category].length > 0);

  const visibleFacilities = useMemo(
    () => externalFacilities.slice(0, 20),
    [externalFacilities],
  );

  const hasLiveEnvironment = Boolean(
    liveEnvironment?.weather || liveEnvironment?.airQuality,
  );
  const envUnavailable = Boolean(
    liveEnvironment &&
      (liveEnvironment.status === 'unavailable' ||
        liveEnvironment.status === 'error'),
  );

  return (
    <div
      className={`relative w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100 ${heightClassName}`}
    >
      <MapContainer
        center={VIJAYAWADA_CENTER}
        zoom={13}
        zoomControl
        scrollWheelZoom
        className="z-0 h-full w-full"
      >
        <LayersControl position="topright">
          <LayersControl.BaseLayer checked name="OpenStreetMap Standard">
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
          </LayersControl.BaseLayer>

          {activeCategories.map((category) => (
            <LayersControl.Overlay
              key={category}
              checked
              name={CATEGORY_LABELS[category]}
            >
              <LayerGroup>
                {groupedNodes[category].map((node) => (
                  <Marker
                    key={node.id}
                    position={node.coordinates}
                    icon={createCustomMarkerIcon(
                      node,
                      selectedNodeId === node.id,
                    )}
                    eventHandlers={{
                      click: () => {
                        onSelectNode?.(node);
                      },
                    }}
                  >
                    <Popup>
                      <div className="min-w-52 space-y-2 text-xs text-slate-700">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold text-slate-900">
                              {node.name}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {node.zone}
                            </p>
                          </div>
                          <SeverityBadge level={node.status} />
                        </div>

                        <p className="leading-relaxed text-slate-600">
                          {node.summary}
                        </p>

                        <div className="grid grid-cols-1 gap-1 rounded-lg bg-slate-50 p-2">
                          {node.metrics.map((metric) => (
                            <div
                              key={metric.label}
                              className="flex items-center justify-between gap-3"
                            >
                              <span className="text-slate-500">
                                {metric.label}
                              </span>
                              <span className="font-semibold text-slate-900">
                                {metric.value}
                              </span>
                            </div>
                          ))}
                        </div>

                        <div className="flex items-center justify-between border-t border-slate-100 pt-1.5 text-[10px] text-slate-500">
                          <DemoBadge />
                          <span>
                            {node.source} · {formatIstShortTime(node.timestamp)}
                          </span>
                        </div>
                      </div>
                    </Popup>
                  </Marker>
                ))}
              </LayerGroup>
            </LayersControl.Overlay>
          ))}

          {hasLiveEnvironment && liveEnvironment ? (
            <LayersControl.Overlay
              checked
              name="Open-Meteo Weather & US AQI (External API)"
            >
              <LayerGroup>
                <Marker
                  position={[
                    VIJAYAWADA_ENVIRONMENT_COORDINATES.latitude,
                    VIJAYAWADA_ENVIRONMENT_COORDINATES.longitude,
                  ]}
                  icon={createExternalBadgeIcon(
                    'API',
                    liveEnvironment.airQuality
                      ? `${liveEnvironment.airQuality.usAqi} US AQI`
                      : `${liveEnvironment.weather?.temperatureC ?? ''}°C`,
                    '#0284c7',
                  )}
                >
                  <Popup>
                    <div className="min-w-56 space-y-2 text-xs text-slate-700">
                      <div className="flex items-center justify-between gap-2">
                        <SourceBadge label="EXTERNAL API" />
                        {liveEnvironment.airQuality ? (
                          <SeverityBadge
                            level={
                              liveEnvironment.airQuality.primaryClassification
                                .severity
                            }
                            customLabel={
                              liveEnvironment.airQuality.primaryClassification
                                .categoryLabel
                            }
                          />
                        ) : null}
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          Vijayawada Open-Meteo Grid
                        </p>
                        <p className="text-[11px] text-slate-500">
                          16.5062° N, 80.6480° E · External model estimate (not
                          a municipal ground sensor)
                        </p>
                      </div>
                      <div className="space-y-1 rounded-lg bg-slate-50 p-2">
                        {liveEnvironment.weather ? (
                          <>
                            <div className="flex justify-between gap-2">
                              <span className="text-slate-500">Weather</span>
                              <span className="font-semibold text-slate-900">
                                {liveEnvironment.weather.temperatureC} °C ·{' '}
                                {liveEnvironment.weather.weatherLabel}
                              </span>
                            </div>
                            <div className="flex justify-between gap-2">
                              <span className="text-slate-500">
                                Humidity / Wind
                              </span>
                              <span className="font-semibold text-slate-900">
                                {liveEnvironment.weather.relativeHumidityPct}% ·{' '}
                                {liveEnvironment.weather.windSpeedKmh} km/h
                              </span>
                            </div>
                          </>
                        ) : null}
                        {liveEnvironment.airQuality ? (
                          <>
                            <div className="flex justify-between gap-2">
                              <span className="text-slate-500">
                                Primary US AQI
                              </span>
                              <span className="font-semibold text-slate-900">
                                {liveEnvironment.airQuality.usAqi} US AQI (PM2.5{' '}
                                {liveEnvironment.airQuality.pm25} µg/m³)
                              </span>
                            </div>
                            {liveEnvironment.airQuality.europeanAqi !== null ? (
                              <div className="flex justify-between gap-2">
                                <span className="text-slate-500">
                                  European AQI
                                </span>
                                <span className="font-semibold text-slate-900">
                                  {liveEnvironment.airQuality.europeanAqi} EU
                                  AQI
                                </span>
                              </div>
                            ) : null}
                          </>
                        ) : null}
                      </div>
                      <p className="border-t border-slate-100 pt-1.5 text-[10px] text-slate-500">
                        Updated:{' '}
                        {liveEnvironment.lastFetchedAtIst ?? 'Open-Meteo API'}
                      </p>
                    </div>
                  </Popup>
                </Marker>
              </LayerGroup>
            </LayersControl.Overlay>
          ) : null}

          <LayersControl.Overlay
            checked={visibleFacilities.length > 0}
            name={`Emergency Facilities OSM (${visibleFacilities.length})`}
          >
            <LayerGroup>
              {visibleFacilities.map((facility) => (
                <Marker
                  key={facility.id}
                  position={[facility.latitude, facility.longitude]}
                  icon={createExternalBadgeIcon(
                    facility.facilityType === 'fire_station'
                      ? 'FIR'
                      : facility.facilityType === 'police'
                        ? 'POL'
                        : 'MED',
                    facility.name,
                    '#0369a1',
                  )}
                >
                  <Popup>
                    <div className="min-w-52 space-y-2 text-xs text-slate-700">
                      <div className="flex items-center justify-between gap-2">
                        <SourceBadge label="EXTERNAL API" />
                        <span className="text-[11px] font-medium text-sky-800">
                          {EMERGENCY_FACILITY_LABELS[facility.facilityType]}
                        </span>
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {facility.name}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {facility.address ?? 'OpenStreetMap location'}
                        </p>
                      </div>
                      {facility.phone ? (
                        <p className="text-[11px] text-slate-700">
                          Phone: {facility.phone}
                        </p>
                      ) : null}
                      <p className="rounded bg-slate-50 p-1.5 text-[10px] text-slate-600">
                        Geographic location from Overpass API only. Live bed
                        capacity &amp; unit availability are UNAVAILABLE.
                      </p>
                      <p className="border-t border-slate-100 pt-1.5 text-[10px] text-slate-500">
                        Retrieved: {facility.fetchedAtIst}
                      </p>
                    </div>
                  </Popup>
                </Marker>
              ))}
            </LayerGroup>
          </LayersControl.Overlay>

          <LayersControl.Overlay
            checked
            name={`Complaint Hotspot Heatmap (${hotspotClusters.length})`}
          >
            <LayerGroup>
              {hotspotClusters.map((cluster) => {
                const palette = HOTSPOT_COLOR_BY_LEVEL[cluster.intensityLevel];
                const fillOpacity = Number(
                  (0.2 + cluster.intensity * 0.28).toFixed(2),
                );
                return (
                  <LayerGroup key={cluster.clusterId}>
                    <Circle
                      center={[cluster.centroidLat, cluster.centroidLng]}
                      radius={cluster.radiusMeters}
                      pathOptions={{
                        color: palette.stroke,
                        weight: 1.5,
                        fillColor: palette.fill,
                        fillOpacity,
                      }}
                    />
                    <Marker
                      position={[cluster.centroidLat, cluster.centroidLng]}
                      icon={createHotspotClusterIcon(cluster)}
                    >
                      <Popup>
                        <div className="min-w-56 space-y-2 text-xs text-slate-700">
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <SourceBadge label="LIVE DATABASE" />
                            <span className="rounded bg-orange-50 px-1.5 py-0.5 text-[10px] font-semibold text-orange-800 uppercase">
                              Aggregated Hotspot
                            </span>
                          </div>
                          <div>
                            <p className="text-sm font-semibold text-slate-900">
                              {cluster.areaLabel}
                            </p>
                            {cluster.wardLabels.length > 0 ? (
                              <p className="text-[11px] text-slate-500">
                                {cluster.wardLabels.join(', ')}
                              </p>
                            ) : null}
                          </div>
                          <div className="space-y-1 rounded-lg bg-slate-50 p-2">
                            <div className="flex justify-between gap-2">
                              <span className="text-slate-500">Total Reports</span>
                              <span className="font-semibold text-slate-900">
                                {cluster.totalCount} ({cluster.activeCount} active,{' '}
                                {cluster.resolvedCount} resolved)
                              </span>
                            </div>
                            <div className="flex justify-between gap-2">
                              <span className="text-slate-500">Top Category</span>
                              <span className="font-semibold text-slate-900">
                                {cluster.dominantCategory}
                              </span>
                            </div>
                            <div className="flex justify-between gap-2">
                              <span className="text-slate-500">Breakdown</span>
                              <span className="text-right font-medium text-slate-800">
                                {cluster.categoryCounts
                                  .slice(0, 3)
                                  .map((c) => `${c.category}: ${c.count}`)
                                  .join(', ')}
                              </span>
                            </div>
                          </div>
                          <p className="border-t border-slate-100 pt-1.5 text-[10px] text-slate-500">
                            Privacy-safe aggregate (~{cluster.radiusMeters}m zone)
                            {cluster.latestTimestampMs
                              ? ` · Latest: ${formatIstDateTime(new Date(cluster.latestTimestampMs))}`
                              : ''}
                          </p>
                        </div>
                      </Popup>
                    </Marker>
                  </LayerGroup>
                );
              })}
            </LayerGroup>
          </LayersControl.Overlay>

          <LayersControl.Overlay
            checked
            name={`Live Citizen Complaints (${geolocatedComplaints.length})`}
          >
            <LayerGroup>
              {geolocatedComplaints.map((complaint) => {
                const statusMeta = COMPLAINT_STATUS_META[complaint.status];
                return (
                  <Marker
                    key={complaint.complaintId}
                    position={[complaint.latitude, complaint.longitude]}
                    icon={createComplaintMarkerIcon(statusMeta.label)}
                  >
                    <Popup>
                      <div className="min-w-52 space-y-2 text-xs text-slate-700">
                        <div className="flex flex-wrap items-center gap-1">
                          <SourceBadge label="LIVE DATABASE" />
                          <SourceBadge label="USER REPORTED" />
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-slate-900">
                            {complaint.title}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {complaint.category} · {complaint.location}
                          </p>
                        </div>
                        <p className="leading-relaxed text-slate-600">
                          {complaint.description}
                        </p>
                        <div className="flex items-center justify-between border-t border-slate-100 pt-1.5 text-[10px] text-slate-500">
                          <span className="font-semibold text-slate-800">
                            Status: {statusMeta.label}
                          </span>
                          <span>
                            {complaint.updatedAt
                              ? formatIstDateTime(complaint.updatedAt.toDate())
                              : 'Pending'}
                          </span>
                        </div>
                      </div>
                    </Popup>
                  </Marker>
                );
              })}
            </LayerGroup>
          </LayersControl.Overlay>
        </LayersControl>
      </MapContainer>

      <div
        aria-label="Map status legend"
        className="pointer-events-auto absolute bottom-3 left-3 z-[400] max-w-[calc(100%-1.5rem)] rounded-lg border border-slate-200 bg-white/95 px-3 py-2 text-[11px] text-slate-700 shadow-sm backdrop-blur-xs"
      >
        <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
          <span className="font-semibold text-slate-900">
            Vijayawada Twin Legend
          </span>
          <DemoBadge label="SIMULATED" />
          {hasLiveEnvironment || visibleFacilities.length > 0 ? (
            <SourceBadge label="EXTERNAL API" />
          ) : null}
          {geolocatedComplaints.length > 0 ? (
            <SourceBadge label="LIVE DATABASE" />
          ) : null}
          {envUnavailable || externalFacilitiesUnavailable ? (
            <SourceBadge label="UNAVAILABLE" />
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {(['normal', 'moderate', 'high', 'critical'] as const).map(
            (level) => (
              <span key={level} className="inline-flex items-center gap-1.5">
                <span
                  className={`h-2.5 w-2.5 rounded-full ${SEVERITY_STYLES[level].dotColor}`}
                  aria-hidden="true"
                />
                <span>{SEVERITY_STYLES[level].label}</span>
              </span>
            ),
          )}
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 rounded-full bg-sky-600 ring-1 ring-sky-300"
              aria-hidden="true"
            />
            <span>External API ({visibleFacilities.length + (hasLiveEnvironment ? 1 : 0)})</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 rounded-full bg-emerald-600 ring-1 ring-emerald-300"
              aria-hidden="true"
            />
            <span>Live Complaints ({geolocatedComplaints.length})</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 rounded-full bg-orange-600 ring-1 ring-orange-300"
              aria-hidden="true"
            />
            <span>Hotspots ({hotspotClusters.length})</span>
          </span>
        </div>
      </div>
    </div>
  );
}
