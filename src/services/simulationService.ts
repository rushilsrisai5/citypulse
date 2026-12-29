import {
  AIR_QUALITY_TREND_DATA,
  CORRIDOR_TELEMETRY,
  DEMO_SNAPSHOT_TIMESTAMP,
  EMERGENCY_UNITS,
  ENVIRONMENT_STATIONS,
  INCIDENT_STATISTICS_DATA,
  INITIAL_NOTIFICATIONS,
  MUNICIPAL_INCIDENTS,
  OVERVIEW_KPIS,
  TRAFFIC_TREND_DATA,
  VIJAYAWADA_TWIN_NODES,
  WASTE_ZONES,
  WATER_MONITORING_DATA,
  WATER_ZONES,
} from '../data/vijayawadaData';
import type {
  SimulationScenarioId,
  TwinLocationNode,
} from '../types/citypulse';

export interface ScenarioDefinition {
  id: SimulationScenarioId;
  label: string;
  description: string;
  congestionMultiplier: number;
  aqiDelta: number;
  barrageLevelFt: number;
  outflowCusecs: number;
}

export const SIMULATION_SCENARIOS: ScenarioDefinition[] = [
  {
    id: 'baseline',
    label: 'Midday Standard Operations',
    description: 'Normal Vijayawada urban traffic, nominal Krishna River barrage levels, and standard municipal load.',
    congestionMultiplier: 1,
    aqiDelta: 0,
    barrageLevelFt: 11.8,
    outflowCusecs: 8450,
  },
  {
    id: 'peak-hour',
    label: 'Evening Peak Corridor Surge',
    description: 'Simulated 18:30 commute surge across Benz Circle, MG Road, and Kanaka Durga Varadhi.',
    congestionMultiplier: 1.24,
    aqiDelta: 16,
    barrageLevelFt: 11.8,
    outflowCusecs: 8600,
  },
  {
    id: 'monsoon-alert',
    label: 'Krishna River Monsoon Discharge',
    description: 'Simulated elevated inflow at Prakasam Barrage with SDRF readiness and arterial drainage monitoring.',
    congestionMultiplier: 1.15,
    aqiDelta: -14,
    barrageLevelFt: 13.4,
    outflowCusecs: 42500,
  },
];

export function getSimulatedOverviewData() {
  return {
    source: 'simulated' as const,
    isSimulated: true as const,
    timestamp: DEMO_SNAPSHOT_TIMESTAMP,
    kpis: OVERVIEW_KPIS,
    nodes: VIJAYAWADA_TWIN_NODES,
    trafficTrend: TRAFFIC_TREND_DATA,
    airQualityTrend: AIR_QUALITY_TREND_DATA,
    incidentStats: INCIDENT_STATISTICS_DATA,
    waterMonitoring: WATER_MONITORING_DATA,
    incidents: MUNICIPAL_INCIDENTS,
    notifications: INITIAL_NOTIFICATIONS,
  };
}

export function getScenarioAdjustedNodes(scenarioId: SimulationScenarioId): TwinLocationNode[] {
  const scenario =
    SIMULATION_SCENARIOS.find((item) => item.id === scenarioId) ?? SIMULATION_SCENARIOS[0];

  return VIJAYAWADA_TWIN_NODES.map((node) => {
    if (scenarioId === 'baseline') {
      return node;
    }

    if (node.id === 'prakasam-barrage') {
      return {
        ...node,
        status: scenarioId === 'monsoon-alert' ? 'high' : node.status,
        metrics: [
          { label: 'Pond Level', value: `${scenario.barrageLevelFt.toFixed(1)} ft` },
          { label: 'Canal Outflow', value: `${scenario.outflowCusecs.toLocaleString('en-IN')} cusecs` },
          {
            label: 'Gate Status',
            value: scenarioId === 'monsoon-alert' ? '28 / 70 Crest Open' : '4 / 70 Regulated',
          },
        ],
      };
    }

    if (node.id === 'benz-circle' || node.id === 'kanaka-durga-varadhi') {
      const basePct = node.id === 'benz-circle' ? 72 : 54;
      const adjustedPct = Math.min(96, Math.round(basePct * scenario.congestionMultiplier));
      const adjustedSpeed = Math.max(11, Math.round((node.id === 'benz-circle' ? 19 : 31) / scenario.congestionMultiplier));
      return {
        ...node,
        status: adjustedPct >= 80 ? 'critical' : adjustedPct >= 65 ? 'high' : 'moderate',
        metrics: [
          { label: 'Congestion Index', value: `${adjustedPct}%` },
          { label: 'Avg Speed', value: `${adjustedSpeed} km/h` },
          node.metrics[2],
        ],
      };
    }

    if (node.id === 'mg-road') {
      const adjustedAqi = Math.max(45, 96 + scenario.aqiDelta);
      return {
        ...node,
        status: adjustedAqi >= 105 ? 'high' : adjustedAqi >= 80 ? 'moderate' : 'normal',
        metrics: [
          { label: 'Corridor AQI', value: `${adjustedAqi} AQI` },
          node.metrics[1],
          node.metrics[2],
        ],
      };
    }

    return node;
  });
}

export function getDomainDatasets() {
  return {
    source: 'simulated' as const,
    isSimulated: true as const,
    timestamp: DEMO_SNAPSHOT_TIMESTAMP,
    corridors: CORRIDOR_TELEMETRY,
    stations: ENVIRONMENT_STATIONS,
    waterZones: WATER_ZONES,
    wasteZones: WASTE_ZONES,
    emergencyUnits: EMERGENCY_UNITS,
    incidents: MUNICIPAL_INCIDENTS,
  };
}
