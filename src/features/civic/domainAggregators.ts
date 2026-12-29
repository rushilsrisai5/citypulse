import type {
  CorridorTelemetry,
  EmergencyUnit,
  SeverityLevel,
  WasteZoneStatus,
  WaterZoneStatus,
} from '../../types/citypulse.ts';
import type { CitizenComplaint, ComplaintCategory } from '../complaints/types.ts';
import type { OperationalDispatch } from '../dispatches/types.ts';

export interface SimulatedTrafficSummary {
  corridorCount: number;
  avgCongestionPct: number;
  avgSpeedKmh: number;
  elevatedCount: number;
  status: SeverityLevel;
}

export interface SimulatedWaterSummary {
  zoneCount: number;
  totalSupplyMld: number;
  avgCoveragePct: number;
  avgPressurePsi: number;
  elevatedCount: number;
  status: SeverityLevel;
}

export interface SimulatedWasteSummary {
  clusterCount: number;
  collectedTons: number;
  targetTons: number;
  completionPct: number;
  activeVehicles: number;
  avgSegregationPct: number;
  status: SeverityLevel;
}

export interface SimulatedEmergencySummary {
  totalUnits: number;
  availableUnits: number;
  enRouteUnits: number;
  onSceneUnits: number;
  avgResponseMin: number;
  status: SeverityLevel;
}

export interface LiveComplaintReportSummary {
  total: number;
  activeCount: number;
  submitted: number;
  inReview: number;
  assigned: number;
  inProgress: number;
  resolved: number;
  rejected: number;
  resolutionRatePct: number | null;
  byCategory: Array<{
    category: ComplaintCategory;
    total: number;
    active: number;
    resolved: number;
  }>;
}

export interface LiveDispatchReportSummary {
  total: number;
  pending: number;
  activeField: number;
  awaitingVerification: number;
  verifiedResolved: number;
  cancelled: number;
}

export function getSimulatedTrafficSummary(
  corridors: readonly CorridorTelemetry[],
): SimulatedTrafficSummary {
  if (corridors.length === 0) {
    return {
      corridorCount: 0,
      avgCongestionPct: 0,
      avgSpeedKmh: 0,
      elevatedCount: 0,
      status: 'normal',
    };
  }
  const totalCongestion = corridors.reduce((acc, c) => acc + c.congestionPct, 0);
  const totalSpeed = corridors.reduce((acc, c) => acc + c.avgSpeedKmh, 0);
  const avgCongestionPct = Math.round(totalCongestion / corridors.length);
  const avgSpeedKmh = Math.round(totalSpeed / corridors.length);
  const elevatedCount = corridors.filter(
    (c) => c.status === 'high' || c.status === 'critical',
  ).length;
  const status: SeverityLevel =
    avgCongestionPct >= 75
      ? 'critical'
      : avgCongestionPct >= 60
        ? 'high'
        : avgCongestionPct >= 40
          ? 'moderate'
          : 'normal';

  return {
    corridorCount: corridors.length,
    avgCongestionPct,
    avgSpeedKmh,
    elevatedCount,
    status,
  };
}

export function getSimulatedWaterSummary(
  zones: readonly WaterZoneStatus[],
): SimulatedWaterSummary {
  if (zones.length === 0) {
    return {
      zoneCount: 0,
      totalSupplyMld: 0,
      avgCoveragePct: 0,
      avgPressurePsi: 0,
      elevatedCount: 0,
      status: 'normal',
    };
  }
  const totalSupplyMld = zones.reduce((acc, z) => acc + z.supplyMld, 0);
  const avgCoveragePct = Number(
    (zones.reduce((acc, z) => acc + z.coveragePct, 0) / zones.length).toFixed(1),
  );
  const avgPressurePsi = Math.round(
    zones.reduce((acc, z) => acc + z.pressurePsi, 0) / zones.length,
  );
  const elevatedCount = zones.filter((z) => z.status !== 'normal').length;
  const status: SeverityLevel =
    avgCoveragePct < 80 ? 'high' : avgCoveragePct < 92 ? 'moderate' : 'normal';

  return {
    zoneCount: zones.length,
    totalSupplyMld,
    avgCoveragePct,
    avgPressurePsi,
    elevatedCount,
    status,
  };
}

export function getSimulatedWasteSummary(
  zones: readonly WasteZoneStatus[],
): SimulatedWasteSummary {
  if (zones.length === 0) {
    return {
      clusterCount: 0,
      collectedTons: 0,
      targetTons: 0,
      completionPct: 0,
      activeVehicles: 0,
      avgSegregationPct: 0,
      status: 'normal',
    };
  }
  const collectedTons = zones.reduce((acc, z) => acc + z.collectedTons, 0);
  const targetTons = zones.reduce((acc, z) => acc + z.targetTons, 0);
  const completionPct =
    targetTons > 0
      ? Number(((collectedTons / targetTons) * 100).toFixed(1))
      : 0;
  const activeVehicles = zones.reduce((acc, z) => acc + z.activeVehicles, 0);
  const avgSegregationPct = Number(
    (
      zones.reduce((acc, z) => acc + z.segregationPct, 0) / zones.length
    ).toFixed(1),
  );
  const status: SeverityLevel =
    completionPct < 75 ? 'high' : completionPct < 88 ? 'moderate' : 'normal';

  return {
    clusterCount: zones.length,
    collectedTons,
    targetTons,
    completionPct,
    activeVehicles,
    avgSegregationPct,
    status,
  };
}

export function getSimulatedEmergencySummary(
  units: readonly EmergencyUnit[],
): SimulatedEmergencySummary {
  if (units.length === 0) {
    return {
      totalUnits: 0,
      availableUnits: 0,
      enRouteUnits: 0,
      onSceneUnits: 0,
      avgResponseMin: 0,
      status: 'normal',
    };
  }
  const availableUnits = units.filter((u) => u.readiness === 'Available').length;
  const enRouteUnits = units.filter((u) => u.readiness === 'En Route').length;
  const onSceneUnits = units.filter((u) => u.readiness === 'On Scene').length;
  const avgResponseMin = Number(
    (units.reduce((acc, u) => acc + u.avgResponseMin, 0) / units.length).toFixed(
      1,
    ),
  );
  const status: SeverityLevel =
    availableUnits === 0
      ? 'critical'
      : availableUnits < Math.ceil(units.length / 2)
        ? 'moderate'
        : 'normal';

  return {
    totalUnits: units.length,
    availableUnits,
    enRouteUnits,
    onSceneUnits,
    avgResponseMin,
    status,
  };
}

export function summarizeComplaintsForReport(
  complaints: readonly CitizenComplaint[],
  categories: readonly ComplaintCategory[],
): LiveComplaintReportSummary {
  const submitted = complaints.filter((c) => c.status === 'submitted').length;
  const inReview = complaints.filter((c) => c.status === 'in_review').length;
  const assigned = complaints.filter((c) => c.status === 'assigned').length;
  const inProgress = complaints.filter((c) => c.status === 'in_progress').length;
  const resolved = complaints.filter((c) => c.status === 'resolved').length;
  const rejected = complaints.filter((c) => c.status === 'rejected').length;
  const activeCount = submitted + inReview + assigned + inProgress;
  const resolutionRatePct =
    complaints.length > 0
      ? Number(((resolved / complaints.length) * 100).toFixed(1))
      : null;

  const byCategory = categories.map((category) => {
    const subset = complaints.filter((c) => c.category === category);
    const active = subset.filter(
      (c) => c.status !== 'resolved' && c.status !== 'rejected',
    ).length;
    const catResolved = subset.filter((c) => c.status === 'resolved').length;
    return {
      category,
      total: subset.length,
      active,
      resolved: catResolved,
    };
  });

  return {
    total: complaints.length,
    activeCount,
    submitted,
    inReview,
    assigned,
    inProgress,
    resolved,
    rejected,
    resolutionRatePct,
    byCategory,
  };
}

export function summarizeDispatchesForReport(
  dispatches: readonly OperationalDispatch[],
): LiveDispatchReportSummary {
  const pending = dispatches.filter((d) => d.status === 'pending').length;
  const activeField = dispatches.filter(
    (d) =>
      d.status === 'dispatched' ||
      d.status === 'en_route' ||
      d.status === 'in_progress',
  ).length;
  const awaitingVerification = dispatches.filter(
    (d) => d.status === 'completed',
  ).length;
  const verifiedResolved = dispatches.filter(
    (d) => d.status === 'resolved',
  ).length;
  const cancelled = dispatches.filter((d) => d.status === 'cancelled').length;

  return {
    total: dispatches.length,
    pending,
    activeField,
    awaitingVerification,
    verifiedResolved,
    cancelled,
  };
}
