import {
  COMPLAINT_CATEGORIES,
  type CitizenComplaint,
  type ComplaintCategory,
  type ComplaintStatus,
} from '../complaints/types.ts';

export type HotspotDateRange = 'all' | '24h' | '7d' | '30d';

export type HotspotIntensityLevel = 'low' | 'elevated' | 'high' | 'critical';

export interface HotspotFilterState {
  category: 'all' | ComplaintCategory;
  status: 'all' | ComplaintStatus;
  dateRange: HotspotDateRange;
  ward: 'all' | string;
}

export const DEFAULT_HOTSPOT_FILTERS: HotspotFilterState = {
  category: 'all',
  status: 'all',
  dateRange: 'all',
  ward: 'all',
};

export interface ComplaintHotspotCluster {
  clusterId: string;
  areaLabel: string;
  wardLabels: string[];
  centroidLat: number;
  centroidLng: number;
  radiusMeters: number;
  totalCount: number;
  activeCount: number;
  resolvedCount: number;
  rejectedCount: number;
  dominantCategory: ComplaintCategory;
  categoryCounts: Array<{ category: ComplaintCategory; count: number }>;
  intensity: number;
  intensityLevel: HotspotIntensityLevel;
  latestTimestampMs: number | null;
}

export interface ComplaintTrendBucket {
  dateKey: string;
  label: string;
  total: number;
  active: number;
  resolved: number;
}

export interface HotspotFilteredResult {
  filteredComplaints: CitizenComplaint[];
  geolocatedComplaints: Array<
    CitizenComplaint & { latitude: number; longitude: number }
  >;
  missingCoordinatesCount: number;
  availableWards: string[];
  missingTimestampCount: number;
}

export interface ComplaintHotspotSummary {
  totalMatching: number;
  geolocatedCount: number;
  missingCoordinatesCount: number;
  activeCount: number;
  resolvedCount: number;
  rejectedCount: number;
  clusterCount: number;
  topCluster: ComplaintHotspotCluster | null;
  categoryBreakdown: Array<{
    category: ComplaintCategory;
    total: number;
    active: number;
  }>;
  dailyTrends: ComplaintTrendBucket[];
}

const KNOWN_VIJAYAWADA_LOCALITIES: ReadonlyArray<{
  pattern: RegExp;
  label: string;
}> = [
  { pattern: /\bbenz\s*circle\b/i, label: 'Benz Circle' },
  { pattern: /\bmg\s*road\b|\bmahathma\s*gandhi\b/i, label: 'MG Road' },
  { pattern: /\bpatamata\b/i, label: 'Patamata' },
  { pattern: /\bautonagar\b|\bauto\s*nagar\b/i, label: 'Autonagar' },
  { pattern: /\bone\s*town\b|\b1\s*town\b/i, label: 'One Town' },
  { pattern: /\bprakasam\s*barrage\b|\bbarrage\b/i, label: 'Prakasam Barrage' },
  { pattern: /\bvaradhi\b/i, label: 'Kanaka Durga Varadhi' },
  { pattern: /\blabbipet\b/i, label: 'Labbipet' },
  { pattern: /\bvidyadharapuram\b/i, label: 'Vidyadharapuram' },
  { pattern: /\bajit\s*singh\s*nagar\b/i, label: 'Ajit Singh Nagar' },
  { pattern: /\bpayakapuram\b/i, label: 'Payakapuram' },
  { pattern: /\bgovernorpet\b/i, label: 'Governorpet' },
  { pattern: /\bgunadala\b/i, label: 'Gunadala' },
  { pattern: /\bbhavanipuram\b/i, label: 'Bhavanipuram' },
  { pattern: /\bkrishnalanka\b/i, label: 'Krishnalanka' },
  { pattern: /\bsuryaraopet\b/i, label: 'Suryaraopet' },
];

// ~0.008 deg approximates ~850m neighborhood grid cells at 16.5° N (Vijayawada).
const DEFAULT_GRID_STEP_DEG = 0.008;

export function getComplaintTimestampMs(
  complaint: Pick<CitizenComplaint, 'createdAt' | 'updatedAt'>,
): number | null {
  const ts = complaint.createdAt ?? complaint.updatedAt;
  if (!ts) return null;
  if (typeof ts.toMillis === 'function') {
    const ms = ts.toMillis();
    return Number.isFinite(ms) ? ms : null;
  }
  if (typeof ts.toDate === 'function') {
    const ms = ts.toDate().getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  return null;
}

export function extractWardLabel(location: string): string | null {
  if (typeof location !== 'string' || !location.trim()) {
    return null;
  }
  const match = location.match(/\bward\s*[-:#]?\s*(\d{1,3})\b/i);
  if (!match) {
    return null;
  }
  return `Ward ${Number(match[1])}`;
}

export function extractLocalityLabel(location: string): string {
  if (typeof location !== 'string' || !location.trim()) {
    return 'Vijayawada Zone';
  }
  for (const item of KNOWN_VIJAYAWADA_LOCALITIES) {
    if (item.pattern.test(location)) {
      return item.label;
    }
  }
  const firstSegment = location
    .split(',')[0]
    .replace(/\bward\s*[-:#]?\s*\d{1,3}\b/gi, '')
    .trim();
  if (firstSegment.length >= 3) {
    return firstSegment.slice(0, 36);
  }
  const ward = extractWardLabel(location);
  return ward ?? 'Vijayawada Zone';
}

export function hasValidComplaintCoordinates(
  complaint: Pick<CitizenComplaint, 'latitude' | 'longitude'>,
): complaint is Pick<CitizenComplaint, 'latitude' | 'longitude'> & {
  latitude: number;
  longitude: number;
} {
  return (
    typeof complaint.latitude === 'number' &&
    Number.isFinite(complaint.latitude) &&
    complaint.latitude >= -90 &&
    complaint.latitude <= 90 &&
    typeof complaint.longitude === 'number' &&
    Number.isFinite(complaint.longitude) &&
    complaint.longitude >= -180 &&
    complaint.longitude <= 180
  );
}

export function extractAvailableWards(
  complaints: readonly CitizenComplaint[],
): string[] {
  const wardMap = new Map<number, string>();
  for (const item of complaints) {
    const label = extractWardLabel(item.location);
    if (label) {
      const num = Number(label.replace('Ward ', ''));
      if (Number.isFinite(num)) {
        wardMap.set(num, label);
      }
    }
  }
  return [...wardMap.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, label]) => label);
}

export function filterComplaintsForHotspots(
  complaints: readonly CitizenComplaint[],
  filters: HotspotFilterState,
  nowMs: number = Date.now(),
): HotspotFilteredResult {
  const availableWards = extractAvailableWards(complaints);

  const windowMs =
    filters.dateRange === '24h'
      ? 24 * 60 * 60 * 1000
      : filters.dateRange === '7d'
        ? 7 * 24 * 60 * 60 * 1000
        : filters.dateRange === '30d'
          ? 30 * 24 * 60 * 60 * 1000
          : null;

  const filteredComplaints: CitizenComplaint[] = [];
  const geolocatedComplaints: Array<
    CitizenComplaint & { latitude: number; longitude: number }
  > = [];
  let missingCoordinatesCount = 0;
  let missingTimestampCount = 0;

  for (const item of complaints) {
    if (filters.category !== 'all' && item.category !== filters.category) {
      continue;
    }
    if (filters.status !== 'all' && item.status !== filters.status) {
      continue;
    }
    if (filters.ward !== 'all') {
      const itemWard = extractWardLabel(item.location);
      if (itemWard !== filters.ward) {
        continue;
      }
    }
    if (windowMs !== null) {
      const tsMs = getComplaintTimestampMs(item);
      if (tsMs === null) {
        missingTimestampCount += 1;
        continue;
      }
      if (nowMs - tsMs > windowMs) {
        continue;
      }
    }

    filteredComplaints.push(item);
    if (hasValidComplaintCoordinates(item)) {
      geolocatedComplaints.push(item);
    } else {
      missingCoordinatesCount += 1;
    }
  }

  return {
    filteredComplaints,
    geolocatedComplaints,
    missingCoordinatesCount,
    availableWards,
    missingTimestampCount,
  };
}

function classifyClusterIntensity(
  activeCount: number,
  totalCount: number,
  maxTotal: number,
): { intensity: number; intensityLevel: HotspotIntensityLevel } {
  const normalized = maxTotal > 0 ? totalCount / maxTotal : 0;
  const intensity = Number(Math.min(1, Math.max(0.2, normalized)).toFixed(2));

  if (activeCount >= 5 || totalCount >= 7 || (totalCount >= 4 && activeCount >= 3)) {
    return { intensity, intensityLevel: 'critical' };
  }
  if (activeCount >= 3 || totalCount >= 4) {
    return { intensity, intensityLevel: 'high' };
  }
  if (totalCount >= 2 || activeCount >= 1) {
    return { intensity, intensityLevel: 'elevated' };
  }
  return { intensity, intensityLevel: 'low' };
}

export function buildComplaintHotspotClusters(
  geolocatedComplaints: ReadonlyArray<
    CitizenComplaint & { latitude: number; longitude: number }
  >,
  gridStepDeg: number = DEFAULT_GRID_STEP_DEG,
): ComplaintHotspotCluster[] {
  if (geolocatedComplaints.length === 0) {
    return [];
  }

  const safeStep =
    Number.isFinite(gridStepDeg) && gridStepDeg > 0
      ? gridStepDeg
      : DEFAULT_GRID_STEP_DEG;

  const cellBuckets = new Map<
    string,
    Array<CitizenComplaint & { latitude: number; longitude: number }>
  >();

  for (const item of geolocatedComplaints) {
    const latBucket = Math.round(item.latitude / safeStep);
    const lngBucket = Math.round(item.longitude / safeStep);
    const cellKey = `${latBucket}:${lngBucket}`;
    const existing = cellBuckets.get(cellKey);
    if (existing) {
      existing.push(item);
    } else {
      cellBuckets.set(cellKey, [item]);
    }
  }

  let maxTotal = 0;
  for (const items of cellBuckets.values()) {
    if (items.length > maxTotal) {
      maxTotal = items.length;
    }
  }

  const clusters: ComplaintHotspotCluster[] = [];

  for (const [cellKey, items] of cellBuckets.entries()) {
    const totalCount = items.length;
    let latSum = 0;
    let lngSum = 0;
    let activeCount = 0;
    let resolvedCount = 0;
    let rejectedCount = 0;
    let latestTimestampMs: number | null = null;

    const categoryMap = new Map<ComplaintCategory, number>();
    const localityCounts = new Map<string, number>();
    const wardSet = new Set<string>();

    for (const item of items) {
      latSum += item.latitude;
      lngSum += item.longitude;

      if (item.status === 'resolved') {
        resolvedCount += 1;
      } else if (item.status === 'rejected') {
        rejectedCount += 1;
      } else {
        activeCount += 1;
      }

      categoryMap.set(item.category, (categoryMap.get(item.category) ?? 0) + 1);

      const locality = extractLocalityLabel(item.location);
      localityCounts.set(locality, (localityCounts.get(locality) ?? 0) + 1);

      const ward = extractWardLabel(item.location);
      if (ward) {
        wardSet.add(ward);
      }

      const tsMs = getComplaintTimestampMs(item);
      if (tsMs !== null && (latestTimestampMs === null || tsMs > latestTimestampMs)) {
        latestTimestampMs = tsMs;
      }
    }

    const centroidLat = Number((latSum / totalCount).toFixed(5));
    const centroidLng = Number((lngSum / totalCount).toFixed(5));

    const categoryCounts = [...categoryMap.entries()]
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count || a.category.localeCompare(b.category));

    const dominantCategory = categoryCounts[0]?.category ?? 'Other';

    const topLocality = [...localityCounts.entries()].sort(
      (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
    )[0]?.[0];

    const { intensity, intensityLevel } = classifyClusterIntensity(
      activeCount,
      totalCount,
      maxTotal,
    );

    const radiusMeters = Math.min(750, 220 + totalCount * 70);

    clusters.push({
      clusterId: `hotspot-${cellKey}`,
      areaLabel: topLocality ?? 'Vijayawada Zone',
      wardLabels: [...wardSet].sort(),
      centroidLat,
      centroidLng,
      radiusMeters,
      totalCount,
      activeCount,
      resolvedCount,
      rejectedCount,
      dominantCategory,
      categoryCounts,
      intensity,
      intensityLevel,
      latestTimestampMs,
    });
  }

  return clusters.sort(
    (a, b) =>
      b.activeCount - a.activeCount ||
      b.totalCount - a.totalCount ||
      a.areaLabel.localeCompare(b.areaLabel),
  );
}

function formatIstDateBucketKey(ms: number): { dateKey: string; label: string } {
  const istOffsetMs = 5.5 * 60 * 60 * 1000;
  const shifted = new Date(ms + istOffsetMs);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const day = String(shifted.getUTCDate()).padStart(2, '0');
  const dateKey = `${year}-${month}-${day}`;

  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  const label = `${Number(day)} ${months[shifted.getUTCMonth()]}`;
  return { dateKey, label };
}

export function summarizeComplaintHotspots(
  filtered: HotspotFilteredResult,
  clusters: readonly ComplaintHotspotCluster[],
): ComplaintHotspotSummary {
  const { filteredComplaints, geolocatedComplaints, missingCoordinatesCount } =
    filtered;

  let activeCount = 0;
  let resolvedCount = 0;
  let rejectedCount = 0;

  const categoryTotals = new Map<
    ComplaintCategory,
    { total: number; active: number }
  >();
  for (const cat of COMPLAINT_CATEGORIES) {
    categoryTotals.set(cat, { total: 0, active: 0 });
  }

  const trendBuckets = new Map<
    string,
    { label: string; total: number; active: number; resolved: number }
  >();

  for (const item of filteredComplaints) {
    const isResolved = item.status === 'resolved';
    const isRejected = item.status === 'rejected';
    const isActive = !isResolved && !isRejected;

    if (isResolved) resolvedCount += 1;
    else if (isRejected) rejectedCount += 1;
    else activeCount += 1;

    const catEntry = categoryTotals.get(item.category);
    if (catEntry) {
      catEntry.total += 1;
      if (isActive) catEntry.active += 1;
    }

    const tsMs = getComplaintTimestampMs(item);
    if (tsMs !== null) {
      const { dateKey, label } = formatIstDateBucketKey(tsMs);
      const bucket = trendBuckets.get(dateKey);
      if (bucket) {
        bucket.total += 1;
        if (isActive) bucket.active += 1;
        if (isResolved) bucket.resolved += 1;
      } else {
        trendBuckets.set(dateKey, {
          label,
          total: 1,
          active: isActive ? 1 : 0,
          resolved: isResolved ? 1 : 0,
        });
      }
    }
  }

  const categoryBreakdown = [...categoryTotals.entries()]
    .map(([category, counts]) => ({
      category,
      total: counts.total,
      active: counts.active,
    }))
    .filter((row) => row.total > 0)
    .sort((a, b) => b.total - a.total || b.active - a.active);

  const dailyTrends: ComplaintTrendBucket[] = [...trendBuckets.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-10)
    .map(([dateKey, bucket]) => ({
      dateKey,
      label: bucket.label,
      total: bucket.total,
      active: bucket.active,
      resolved: bucket.resolved,
    }));

  return {
    totalMatching: filteredComplaints.length,
    geolocatedCount: geolocatedComplaints.length,
    missingCoordinatesCount,
    activeCount,
    resolvedCount,
    rejectedCount,
    clusterCount: clusters.length,
    topCluster: clusters[0] ?? null,
    categoryBreakdown,
    dailyTrends,
  };
}
