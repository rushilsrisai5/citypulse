import type {
  AirQualityTrendPoint,
  CorridorTelemetry,
  EmergencyUnit,
  EnvironmentStation,
  IncidentStatPoint,
  KpiMetric,
  MunicipalIncident,
  NotificationAlert,
  TrafficTrendPoint,
  TwinLocationNode,
  WasteZoneStatus,
  WaterMonitoringPoint,
  WaterZoneStatus,
} from '../types/citypulse';

export const VIJAYAWADA_CENTER: [number, number] = [16.5062, 80.648];
export const DEMO_SNAPSHOT_TIMESTAMP = '2026-12-02T12:30:00+05:30';

const SIMULATED_META = {
  source: 'simulated' as const,
  isSimulated: true as const,
  timestamp: DEMO_SNAPSHOT_TIMESTAMP,
};

export const OVERVIEW_KPIS: KpiMetric[] = [
  {
    id: 'active-incidents',
    label: 'Active Incidents',
    value: '18',
    sublabel: '4 High Priority · 14 Standard',
    trend: '-2 vs last 2h',
    trendDirection: 'down',
    status: 'moderate',
    category: 'incidents',
    ...SIMULATED_META,
  },
  {
    id: 'traffic-congestion',
    label: 'Traffic Congestion',
    value: '46%',
    sublabel: 'Peak corridors: Benz Circle, MG Road',
    trend: '+6% midday load',
    trendDirection: 'up',
    status: 'high',
    category: 'traffic',
    ...SIMULATED_META,
  },
  {
    id: 'air-quality-index',
    label: 'Air Quality Index',
    value: '84 AQI',
    sublabel: 'PM2.5: 31 µg/m³ · Moderate Band',
    trend: '-4 AQI vs morning',
    trendDirection: 'down',
    status: 'normal',
    category: 'environment',
    ...SIMULATED_META,
  },
  {
    id: 'water-supply-status',
    label: 'Water Supply Status',
    value: '94.2%',
    sublabel: '218 MLD delivered · Barrage 11.8 ft',
    trend: 'Stable pressure',
    trendDirection: 'stable',
    status: 'normal',
    category: 'water',
    ...SIMULATED_META,
  },
  {
    id: 'waste-collection',
    label: 'Waste Collection',
    value: '88.5%',
    sublabel: '472 / 533 MT cleared across 64 wards',
    trend: '+5.4% since 10:00',
    trendDirection: 'up',
    status: 'normal',
    category: 'waste',
    ...SIMULATED_META,
  },
  {
    id: 'emergency-services',
    label: 'Emergency Services',
    value: '26 / 28',
    sublabel: 'Units ready · Avg response 6.4 min',
    trend: '2 units dispatched',
    trendDirection: 'stable',
    status: 'normal',
    category: 'emergency',
    ...SIMULATED_META,
  },
];

export const VIJAYAWADA_TWIN_NODES: TwinLocationNode[] = [
  {
    id: 'benz-circle',
    name: 'Benz Circle',
    zone: 'Central Junction · NH-16 / Bandar Rd',
    category: 'traffic',
    coordinates: [16.4971, 80.6549],
    status: 'high',
    summary: 'Primary arterial interchange experiencing elevated midday freight & commuter density.',
    metrics: [
      { label: 'Congestion Index', value: '72%' },
      { label: 'Avg Speed', value: '19 km/h' },
      { label: 'Signal Cycle', value: '115 sec' },
    ],
    ...SIMULATED_META,
  },
  {
    id: 'prakasam-barrage',
    name: 'Prakasam Barrage',
    zone: 'Krishna Riverfront · West Headworks',
    category: 'water',
    coordinates: [16.5057, 80.605],
    status: 'normal',
    summary: 'Krishna River pond level and canal head regulator operating within normal seasonal range.',
    metrics: [
      { label: 'Pond Level', value: '11.8 ft' },
      { label: 'Canal Outflow', value: '8,450 cusecs' },
      { label: 'Gate Status', value: '4 / 70 Regulated' },
    ],
    ...SIMULATED_META,
  },
  {
    id: 'kanaka-durga-varadhi',
    name: 'Kanaka Durga Varadhi',
    zone: 'Krishna River Bridge Corridor',
    category: 'traffic',
    coordinates: [16.5008, 80.6143],
    status: 'moderate',
    summary: 'Inter-city bridge corridor carrying Vijayawada–Tadepalli–Guntur transit flow.',
    metrics: [
      { label: 'Congestion Index', value: '54%' },
      { label: 'Avg Speed', value: '31 km/h' },
      { label: 'Vehicle Throughput', value: '3,420 / hr' },
    ],
    ...SIMULATED_META,
  },
  {
    id: 'mg-road',
    name: 'MG Road',
    zone: 'Bandar Road Commercial Spine',
    category: 'environment',
    coordinates: [16.5078, 80.6416],
    status: 'moderate',
    summary: 'Commercial & transit corridor monitored for urban heat, PM2.5, and curb congestion.',
    metrics: [
      { label: 'Corridor AQI', value: '96 AQI' },
      { label: 'PM2.5', value: '36 µg/m³' },
      { label: 'Ambient Temp', value: '31.4 °C' },
    ],
    ...SIMULATED_META,
  },
  {
    id: 'autonagar',
    name: 'Autonagar',
    zone: 'Eastern Industrial & Logistics Estate',
    category: 'waste',
    coordinates: [16.4962, 80.6789],
    status: 'high',
    summary: 'Industrial logistics hub, waste transfer node, and eastern emergency staging sector.',
    metrics: [
      { label: 'Transfer Load', value: '164 MT' },
      { label: 'Particulate PM10', value: '74 µg/m³' },
      { label: 'Fleet Turnaround', value: '24 min' },
    ],
    ...SIMULATED_META,
  },
];

export const TRAFFIC_TREND_DATA: TrafficTrendPoint[] = [
  { time: '06:00', benzCircle: 22, mgRoad: 18, kanakaDurgaVaradhi: 20, cityAverage: 19, ...SIMULATED_META },
  { time: '08:00', benzCircle: 58, mgRoad: 49, kanakaDurgaVaradhi: 46, cityAverage: 44, ...SIMULATED_META },
  { time: '09:30', benzCircle: 84, mgRoad: 74, kanakaDurgaVaradhi: 69, cityAverage: 66, ...SIMULATED_META },
  { time: '11:00', benzCircle: 68, mgRoad: 61, kanakaDurgaVaradhi: 52, cityAverage: 51, ...SIMULATED_META },
  { time: '12:30', benzCircle: 72, mgRoad: 59, kanakaDurgaVaradhi: 54, cityAverage: 46, ...SIMULATED_META },
  { time: '14:00', benzCircle: 61, mgRoad: 53, kanakaDurgaVaradhi: 48, cityAverage: 43, ...SIMULATED_META },
  { time: '16:30', benzCircle: 76, mgRoad: 68, kanakaDurgaVaradhi: 63, cityAverage: 58, ...SIMULATED_META },
  { time: '18:30', benzCircle: 88, mgRoad: 79, kanakaDurgaVaradhi: 75, cityAverage: 71, ...SIMULATED_META },
];

export const AIR_QUALITY_TREND_DATA: AirQualityTrendPoint[] = [
  { time: '06:00', aqi: 72, pm25: 24, pm10: 51, ...SIMULATED_META },
  { time: '08:00', aqi: 89, pm25: 33, pm10: 66, ...SIMULATED_META },
  { time: '09:30', aqi: 98, pm25: 38, pm10: 73, ...SIMULATED_META },
  { time: '11:00', aqi: 91, pm25: 34, pm10: 68, ...SIMULATED_META },
  { time: '12:30', aqi: 84, pm25: 31, pm10: 62, ...SIMULATED_META },
  { time: '14:00', aqi: 79, pm25: 28, pm10: 57, ...SIMULATED_META },
  { time: '16:30', aqi: 88, pm25: 32, pm10: 64, ...SIMULATED_META },
  { time: '18:30', aqi: 102, pm25: 40, pm10: 76, ...SIMULATED_META },
];

export const INCIDENT_STATISTICS_DATA: IncidentStatPoint[] = [
  { category: 'Traffic', open: 4, inProgress: 5, resolved: 14, ...SIMULATED_META },
  { category: 'Water Leak', open: 2, inProgress: 3, resolved: 9, ...SIMULATED_META },
  { category: 'Sanitation', open: 3, inProgress: 4, resolved: 18, ...SIMULATED_META },
  { category: 'Lighting', open: 1, inProgress: 2, resolved: 11, ...SIMULATED_META },
  { category: 'Emergency', open: 1, inProgress: 1, resolved: 6, ...SIMULATED_META },
];

export const WATER_MONITORING_DATA: WaterMonitoringPoint[] = [
  { time: '06:00', supplyMld: 232, demandMld: 228, barrageLevelFt: 11.9, ...SIMULATED_META },
  { time: '08:00', supplyMld: 245, demandMld: 249, barrageLevelFt: 11.8, ...SIMULATED_META },
  { time: '10:00', supplyMld: 224, demandMld: 220, barrageLevelFt: 11.8, ...SIMULATED_META },
  { time: '12:30', supplyMld: 218, demandMld: 215, barrageLevelFt: 11.8, ...SIMULATED_META },
  { time: '15:00', supplyMld: 205, demandMld: 201, barrageLevelFt: 11.7, ...SIMULATED_META },
  { time: '18:00', supplyMld: 238, demandMld: 241, barrageLevelFt: 11.7, ...SIMULATED_META },
];

export const MUNICIPAL_INCIDENTS: MunicipalIncident[] = [
  {
    id: 'INC-VJA-4091',
    title: 'Adaptive signal phase drift at Benz Circle North Arm',
    ward: 'Ward 24 · Patamata',
    location: 'Benz Circle',
    category: 'traffic',
    severity: 'high',
    status: 'Dispatched',
    reportedAt: '12:14 IST',
    assignedUnit: 'VMC-TRF-04',
    ...SIMULATED_META,
  },
  {
    id: 'INC-VJA-4090',
    title: 'Secondary feeder line pressure drop near Autonagar Phase II',
    ward: 'Ward 11 · Autonagar',
    location: 'Autonagar',
    category: 'water',
    severity: 'moderate',
    status: 'In Progress',
    reportedAt: '11:48 IST',
    assignedUnit: 'VMC-WTR-09',
    ...SIMULATED_META,
  },
  {
    id: 'INC-VJA-4089',
    title: 'PM10 dust spike adjacent to logistics loading bay',
    ward: 'Ward 12 · Autonagar East',
    location: 'Autonagar',
    category: 'environment',
    severity: 'high',
    status: 'Open',
    reportedAt: '11:32 IST',
    assignedUnit: 'APPCB-ENV-02',
    ...SIMULATED_META,
  },
  {
    id: 'INC-VJA-4088',
    title: 'Ambulance corridor green-wave request via Kanaka Durga Varadhi',
    ward: 'Ward 38 · Krishnalanka',
    location: 'Kanaka Durga Varadhi',
    category: 'emergency',
    severity: 'critical',
    status: 'In Progress',
    reportedAt: '12:22 IST',
    assignedUnit: 'EMS-108-VJA-07',
    ...SIMULATED_META,
  },
  {
    id: 'INC-VJA-4087',
    title: 'Compactor route delay on MG Road commercial lane 3',
    ward: 'Ward 29 · Labbipet',
    location: 'MG Road',
    category: 'waste',
    severity: 'normal',
    status: 'Resolved',
    reportedAt: '10:05 IST',
    assignedUnit: 'VMC-SWM-16',
    ...SIMULATED_META,
  },
];

export const CORRIDOR_TELEMETRY: CorridorTelemetry[] = [
  { id: 'cor-1', corridor: 'Benz Circle Flyover & Junction', avgSpeedKmh: 19, congestionPct: 72, signalCycleSec: 115, status: 'high', ...SIMULATED_META },
  { id: 'cor-2', corridor: 'MG Road (Bandar Road)', avgSpeedKmh: 24, congestionPct: 59, signalCycleSec: 95, status: 'moderate', ...SIMULATED_META },
  { id: 'cor-3', corridor: 'Kanaka Durga Varadhi', avgSpeedKmh: 31, congestionPct: 54, signalCycleSec: 80, status: 'moderate', ...SIMULATED_META },
  { id: 'cor-4', corridor: 'Eluru Road Corridor', avgSpeedKmh: 27, congestionPct: 48, signalCycleSec: 90, status: 'moderate', ...SIMULATED_META },
  { id: 'cor-5', corridor: 'Prakasam Barrage Approach', avgSpeedKmh: 38, congestionPct: 29, signalCycleSec: 65, status: 'normal', ...SIMULATED_META },
  { id: 'cor-6', corridor: 'Autonagar Industrial Ring', avgSpeedKmh: 22, congestionPct: 63, signalCycleSec: 105, status: 'high', ...SIMULATED_META },
];

export const ENVIRONMENT_STATIONS: EnvironmentStation[] = [
  { id: 'env-1', station: 'MG Road Commercial Hub', aqi: 96, pm25: 36, pm10: 68, no2: 29, tempC: 31.4, humidityPct: 58, status: 'moderate', ...SIMULATED_META },
  { id: 'env-2', station: 'Autonagar Industrial Zone', aqi: 118, pm25: 44, pm10: 82, no2: 37, tempC: 32.1, humidityPct: 54, status: 'high', ...SIMULATED_META },
  { id: 'env-3', station: 'Prakasam Barrage Riverfront', aqi: 58, pm25: 19, pm10: 41, no2: 14, tempC: 29.8, humidityPct: 66, status: 'normal', ...SIMULATED_META },
  { id: 'env-4', station: 'Benz Circle Interchange', aqi: 104, pm25: 39, pm10: 74, no2: 34, tempC: 31.8, humidityPct: 56, status: 'high', ...SIMULATED_META },
  { id: 'env-5', station: 'Bhavanipuram Residential', aqi: 64, pm25: 22, pm10: 46, no2: 18, tempC: 30.2, humidityPct: 62, status: 'normal', ...SIMULATED_META },
];

export const WATER_ZONES: WaterZoneStatus[] = [
  { id: 'wz-1', zone: 'Circle I · One Town & Bhavanipuram', reservoir: 'Headworks GLSR-1', supplyMld: 64, pressurePsi: 38, coveragePct: 96, status: 'normal', ...SIMULATED_META },
  { id: 'wz-2', zone: 'Circle II · Governorpet & MG Road', reservoir: 'Gandhi Hill OHSR', supplyMld: 58, pressurePsi: 36, coveragePct: 95, status: 'normal', ...SIMULATED_META },
  { id: 'wz-3', zone: 'Circle III · Patamata & Benz Circle', reservoir: 'Patamata Booster', supplyMld: 54, pressurePsi: 34, coveragePct: 93, status: 'normal', ...SIMULATED_META },
  { id: 'wz-4', zone: 'Circle IV · Autonagar & Gunadala', reservoir: 'Gunadala Reservoir', supplyMld: 42, pressurePsi: 29, coveragePct: 89, status: 'moderate', ...SIMULATED_META },
];

export const WASTE_ZONES: WasteZoneStatus[] = [
  { id: 'swm-1', wardCluster: 'Central Commercial (MG Road / Labbipet)', collectedTons: 128, targetTons: 138, activeVehicles: 42, segregationPct: 76, status: 'normal', ...SIMULATED_META },
  { id: 'swm-2', wardCluster: 'East Industrial (Autonagar / Patamata)', collectedTons: 164, targetTons: 185, activeVehicles: 54, segregationPct: 68, status: 'moderate', ...SIMULATED_META },
  { id: 'swm-3', wardCluster: 'West Riverfront (One Town / Vidyadharapuram)', collectedTons: 98, targetTons: 112, activeVehicles: 36, segregationPct: 71, status: 'normal', ...SIMULATED_META },
  { id: 'swm-4', wardCluster: 'North Corridor (Ajit Singh Nagar / Payakapuram)', collectedTons: 82, targetTons: 98, activeVehicles: 31, segregationPct: 64, status: 'moderate', ...SIMULATED_META },
];

export const EMERGENCY_UNITS: EmergencyUnit[] = [
  { id: 'em-1', unitCode: 'FIRE-VJA-01', serviceType: 'Fire & Rescue', station: 'Autonagar Fire Station', readiness: 'Available', avgResponseMin: 5.8, status: 'normal', ...SIMULATED_META },
  { id: 'em-2', unitCode: 'EMS-108-07', serviceType: 'Medical EMS', station: 'GGH Vijayawada Hub', readiness: 'En Route', avgResponseMin: 6.4, status: 'high', ...SIMULATED_META },
  { id: 'em-3', unitCode: 'TRF-RPD-04', serviceType: 'Traffic Rapid', station: 'Benz Circle Outpost', readiness: 'On Scene', avgResponseMin: 4.9, status: 'moderate', ...SIMULATED_META },
  { id: 'em-4', unitCode: 'SDRF-RVR-02', serviceType: 'Flood SDRF', station: 'Prakasam Barrage Dock', readiness: 'Available', avgResponseMin: 7.2, status: 'normal', ...SIMULATED_META },
];

export const INITIAL_NOTIFICATIONS: NotificationAlert[] = [
  {
    id: 'not-1',
    title: 'Benz Circle Midday Congestion (72%)',
    detail: 'Simulated corridor telemetry indicates queue buildup on NH-16 south approach.',
    severity: 'high',
    timeAgo: '4m ago',
    read: false,
    ...SIMULATED_META,
  },
  {
    id: 'not-2',
    title: 'Autonagar PM10 Sensor Elevated',
    detail: 'Simulated particulate reading reached 82 µg/m³ near logistics bay.',
    severity: 'moderate',
    timeAgo: '14m ago',
    read: false,
    ...SIMULATED_META,
  },
  {
    id: 'not-3',
    title: 'Prakasam Barrage Level Nominal',
    detail: 'Pond level steady at 11.8 ft with 8,450 cusecs canal outflow (demo stream).',
    severity: 'normal',
    timeAgo: '32m ago',
    read: true,
    ...SIMULATED_META,
  },
];
