export type SeverityLevel = 'normal' | 'moderate' | 'high' | 'critical';

export type DataProvenanceLabel =
  | 'LIVE DATABASE'
  | 'EXTERNAL API'
  | 'OFFICIAL ADVISORY'
  | 'USER REPORTED'
  | 'AI ADVISORY'
  | 'AI FALLBACK'
  | 'SIMULATED'
  | 'UNAVAILABLE';

export type ModuleCategory =
  | 'traffic'
  | 'water'
  | 'environment'
  | 'emergency'
  | 'waste';

export interface SimulatedMetadata {
  source: 'simulated';
  isSimulated: true;
  timestamp: string;
}

export interface KpiMetric {
  id: string;
  label: string;
  value: string;
  sublabel: string;
  trend: string;
  trendDirection: 'up' | 'down' | 'stable';
  status: SeverityLevel;
  category: ModuleCategory | 'incidents';
  source: 'simulated' | 'live' | 'external' | 'unavailable';
  isSimulated: boolean;
  timestamp: string;
  provenanceLabels?: readonly DataProvenanceLabel[];
}

export interface TwinLocationNode extends SimulatedMetadata {
  id: string;
  name: string;
  zone: string;
  category: ModuleCategory;
  coordinates: [number, number];
  status: SeverityLevel;
  summary: string;
  metrics: Array<{
    label: string;
    value: string;
  }>;
}

export interface TrafficTrendPoint extends SimulatedMetadata {
  time: string;
  benzCircle: number;
  mgRoad: number;
  kanakaDurgaVaradhi: number;
  cityAverage: number;
}

export interface AirQualityTrendPoint extends SimulatedMetadata {
  time: string;
  aqi: number;
  pm25: number;
  pm10: number;
}

export interface IncidentStatPoint extends SimulatedMetadata {
  category: string;
  open: number;
  inProgress: number;
  resolved: number;
}

export interface WaterMonitoringPoint extends SimulatedMetadata {
  time: string;
  supplyMld: number;
  demandMld: number;
  barrageLevelFt: number;
}

export interface MunicipalIncident extends SimulatedMetadata {
  id: string;
  title: string;
  ward: string;
  location: string;
  category: ModuleCategory;
  severity: SeverityLevel;
  status: 'Open' | 'Dispatched' | 'In Progress' | 'Resolved';
  reportedAt: string;
  assignedUnit: string;
}

export interface CorridorTelemetry extends SimulatedMetadata {
  id: string;
  corridor: string;
  avgSpeedKmh: number;
  congestionPct: number;
  signalCycleSec: number;
  status: SeverityLevel;
}

export interface EnvironmentStation extends SimulatedMetadata {
  id: string;
  station: string;
  aqi: number;
  pm25: number;
  pm10: number;
  no2: number;
  tempC: number;
  humidityPct: number;
  status: SeverityLevel;
}

export interface WaterZoneStatus extends SimulatedMetadata {
  id: string;
  zone: string;
  reservoir: string;
  supplyMld: number;
  pressurePsi: number;
  coveragePct: number;
  status: SeverityLevel;
}

export interface WasteZoneStatus extends SimulatedMetadata {
  id: string;
  wardCluster: string;
  collectedTons: number;
  targetTons: number;
  activeVehicles: number;
  segregationPct: number;
  status: SeverityLevel;
}

export interface EmergencyUnit extends SimulatedMetadata {
  id: string;
  unitCode: string;
  serviceType: 'Fire & Rescue' | 'Medical EMS' | 'Traffic Rapid' | 'Flood SDRF';
  station: string;
  readiness: 'Available' | 'En Route' | 'On Scene';
  avgResponseMin: number;
  status: SeverityLevel;
}

export interface NotificationAlert extends SimulatedMetadata {
  id: string;
  title: string;
  detail: string;
  severity: SeverityLevel;
  timeAgo: string;
  read: boolean;
}

export type SimulationScenarioId = 'baseline' | 'peak-hour' | 'monsoon-alert';
