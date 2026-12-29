import { formatIstDateTime } from '../../utils/formatters.ts';
import type { UserRole } from '../authentication/types.ts';
import {
  COMPLAINT_CATEGORIES,
  type CitizenComplaint,
  type ComplaintCategory,
} from '../complaints/types.ts';
import type { ActiveDepartmentSummary } from '../dispatches/dispatchService.ts';
import type { OperationalDispatch } from '../dispatches/types.ts';
import type {
  CategorySlaTarget,
  EscalationAcknowledgment,
  EscalationRecommendation,
  EvaluatedComplaintSla,
  SlaActorContext,
  SlaAgingBucketKey,
  SlaAgingBucketSummary,
  SlaCategoryRollup,
  SlaClassification,
  SlaDashboardSummary,
  SlaDepartmentRollup,
  SlaFilterState,
  SlaPolicyConfig,
} from './types.ts';

const MS_PER_HOUR = 60 * 60 * 1000;
const OFFICER_SLA_ROLES: readonly UserRole[] = ['department_officer', 'super_admin'];

export const DEFAULT_SLA_FILTERS: SlaFilterState = {
  departmentId: 'all',
  category: 'all',
  priority: 'all',
  status: 'all',
  slaStatus: 'all',
  dateRange: 'all',
};

export const DEFAULT_DEMO_SLA_POLICY: SlaPolicyConfig = {
  isDemoConfig: true,
  policyLabel: 'Configurable Demo SLA Targets (Not Official Municipal Policy)',
  dueSoonRatio: 0.75,
  targetsByCategory: {
    'Public Safety': { category: 'Public Safety', responseTargetHours: 2, resolutionTargetHours: 12 },
    'Water Supply': { category: 'Water Supply', responseTargetHours: 4, resolutionTargetHours: 24 },
    Drainage: { category: 'Drainage', responseTargetHours: 4, resolutionTargetHours: 24 },
    Traffic: { category: 'Traffic', responseTargetHours: 4, resolutionTargetHours: 24 },
    Streetlights: { category: 'Streetlights', responseTargetHours: 8, resolutionTargetHours: 36 },
    'Waste Management': { category: 'Waste Management', responseTargetHours: 8, resolutionTargetHours: 24 },
    Roads: { category: 'Roads', responseTargetHours: 12, resolutionTargetHours: 72 },
    Other: { category: 'Other', responseTargetHours: 12, resolutionTargetHours: 72 },
  },
};

export function isOfficerSlaAuthorized(actor?: SlaActorContext | null): boolean {
  if (!actor) return false;
  if (actor.accountStatus && actor.accountStatus !== 'active') return false;
  return OFFICER_SLA_ROLES.includes(actor.role);
}

export function createDemoSlaPolicy(
  overrides?: Partial<Record<ComplaintCategory, Partial<Omit<CategorySlaTarget, 'category'>>>>,
  dueSoonRatio: number = DEFAULT_DEMO_SLA_POLICY.dueSoonRatio,
): SlaPolicyConfig {
  const safeRatio =
    Number.isFinite(dueSoonRatio) && dueSoonRatio > 0 && dueSoonRatio < 1
      ? dueSoonRatio
      : DEFAULT_DEMO_SLA_POLICY.dueSoonRatio;

  const targetsByCategory = {} as Record<ComplaintCategory, CategorySlaTarget>;
  for (const cat of COMPLAINT_CATEGORIES) {
    const base = DEFAULT_DEMO_SLA_POLICY.targetsByCategory[cat];
    const patch = overrides?.[cat];
    const rawResp = patch?.responseTargetHours ?? base.responseTargetHours;
    const rawRes = patch?.resolutionTargetHours ?? base.resolutionTargetHours;
    const responseTargetHours =
      typeof rawResp === 'number' && Number.isFinite(rawResp) && rawResp >= 1
        ? Math.min(720, Math.round(rawResp))
        : base.responseTargetHours;
    const resolutionTargetHours =
      typeof rawRes === 'number' && Number.isFinite(rawRes) && rawRes >= responseTargetHours
        ? Math.min(2160, Math.round(rawRes))
        : Math.max(responseTargetHours, base.resolutionTargetHours);

    targetsByCategory[cat] = {
      category: cat,
      responseTargetHours,
      resolutionTargetHours,
    };
  }

  return {
    isDemoConfig: true,
    policyLabel: DEFAULT_DEMO_SLA_POLICY.policyLabel,
    dueSoonRatio: safeRatio,
    targetsByCategory,
  };
}

export function extractSubmissionTimestampMs(
  complaint: Pick<CitizenComplaint, 'createdAt'>,
): number | null {
  const ts = complaint.createdAt;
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

export function formatComplaintAge(ageHours: number | null): string {
  if (ageHours === null || !Number.isFinite(ageHours) || ageHours < 0) {
    return 'Timestamp pending';
  }
  if (ageHours < 1) {
    const mins = Math.max(1, Math.round(ageHours * 60));
    return `${mins}m`;
  }
  if (ageHours < 24) {
    return `${ageHours.toFixed(1)}h`;
  }
  const days = Math.floor(ageHours / 24);
  const remHours = Math.round(ageHours - days * 24);
  return remHours > 0 ? `${days}d ${remHours}h` : `${days}d`;
}

export function classifyAgingBucket(ageHours: number | null): SlaAgingBucketKey {
  if (ageHours === null || !Number.isFinite(ageHours) || ageHours < 0) {
    return 'missing_timestamp';
  }
  if (ageHours < 24) return 'under_24h';
  if (ageHours < 72) return '24h_to_72h';
  if (ageHours < 168) return '3d_to_7d';
  return 'over_7d';
}

function buildEscalationRecommendation(
  complaint: CitizenComplaint,
  slaStatus: SlaClassification,
  ageHours: number | null,
  ageFormatted: string,
  targetHours: number,
  targetKind: 'response' | 'resolution',
  linkedDispatch: OperationalDispatch | null,
): EscalationRecommendation {
  if (slaStatus === 'Overdue' && ageHours !== null) {
    const breachHours = Number((ageHours - targetHours).toFixed(1));
    const targetDesc =
      targetKind === 'response'
        ? `${targetHours}h demo triage response target`
        : `${targetHours}h demo resolution target`;
    const contextHint =
      complaint.status === 'submitted'
        ? 'Complaint remains untriaged in Submitted stage.'
        : linkedDispatch
          ? `Linked dispatch ${linkedDispatch.dispatchId} is currently "${linkedDispatch.status}".`
          : 'No operational dispatch is linked yet.';

    return {
      level: 'escalate',
      breachHours,
      reason: `Age ${ageFormatted} exceeded ${targetDesc} by ${breachHours}h. ${contextHint}`,
      recommendedAction:
        complaint.status === 'submitted'
          ? 'Officer review recommended on Incidents & Complaints (manual human decision required).'
          : linkedDispatch?.status === 'completed'
            ? 'Field completion submitted — officer verification review recommended on Field Dispatch.'
            : 'Follow up with assigned municipal department manually before any escalation or priority adjustment.',
    };
  }

  if (slaStatus === 'Due Soon' && ageHours !== null) {
    const remainingHours = Number(Math.max(0, targetHours - ageHours).toFixed(1));
    const targetDesc =
      targetKind === 'response'
        ? `${targetHours}h demo response target`
        : `${targetHours}h demo resolution target`;

    return {
      level: 'watch',
      breachHours: 0,
      reason: `Age ${ageFormatted} has reached >=75% of ${targetDesc} (${remainingHours}h remaining before breach).`,
      recommendedAction:
        'Monitor queue progress and consider manual review on Incidents & Complaints before target expiry.',
    };
  }

  return {
    level: 'none',
    breachHours: null,
    reason:
      slaStatus === 'Timestamp Pending'
        ? 'Submission timestamp missing or pending server synchronization; SLA breach cannot be computed.'
        : 'No escalation threshold triggered.',
    recommendedAction: 'No escalation action required.',
  };
}

export function evaluateComplaintSla(
  complaint: CitizenComplaint,
  linkedDispatch: OperationalDispatch | null,
  policy: SlaPolicyConfig,
  nowMs: number,
): EvaluatedComplaintSla {
  const categoryTarget =
    policy.targetsByCategory[complaint.category] ??
    DEFAULT_DEMO_SLA_POLICY.targetsByCategory.Other;

  const targetKind: 'response' | 'resolution' =
    complaint.status === 'submitted' ? 'response' : 'resolution';
  const applicableTargetHours =
    targetKind === 'response'
      ? categoryTarget.responseTargetHours
      : categoryTarget.resolutionTargetHours;

  const submittedAtMs = extractSubmissionTimestampMs(complaint);
  const submittedAtIst =
    submittedAtMs !== null ? formatIstDateTime(new Date(submittedAtMs)) : null;

  const rawAgeHours =
    submittedAtMs !== null
      ? Math.max(0, (nowMs - submittedAtMs) / MS_PER_HOUR)
      : null;
  const ageHours =
    rawAgeHours !== null && Number.isFinite(rawAgeHours)
      ? Number(rawAgeHours.toFixed(2))
      : null;
  const ageFormatted = formatComplaintAge(ageHours);
  const agingBucket = classifyAgingBucket(ageHours);

  let slaStatus: SlaClassification;
  let pctOfTarget: number | null = null;

  if (complaint.status === 'resolved') {
    slaStatus = 'Resolved';
  } else if (complaint.status === 'rejected') {
    slaStatus = 'Closed (Rejected)';
  } else if (ageHours === null) {
    slaStatus = 'Timestamp Pending';
  } else {
    pctOfTarget = Math.round((ageHours / applicableTargetHours) * 100);
    if (ageHours > applicableTargetHours) {
      slaStatus = 'Overdue';
    } else if (ageHours >= applicableTargetHours * policy.dueSoonRatio) {
      slaStatus = 'Due Soon';
    } else {
      slaStatus = 'On Track';
    }
  }

  const escalation = buildEscalationRecommendation(
    complaint,
    slaStatus,
    ageHours,
    ageFormatted,
    applicableTargetHours,
    targetKind,
    linkedDispatch,
  );

  return {
    complaint,
    linkedDispatch,
    departmentId: linkedDispatch?.departmentId ?? null,
    officialPriority: linkedDispatch?.priority ?? null,
    submittedAtMs,
    submittedAtIst,
    ageHours,
    ageFormatted,
    agingBucket,
    applicableTargetHours,
    targetKind,
    slaStatus,
    pctOfTarget,
    escalation,
  };
}

export function evaluateAllComplaintsSla(
  complaints: readonly CitizenComplaint[],
  dispatches: readonly OperationalDispatch[],
  policy: SlaPolicyConfig,
  nowMs: number,
): EvaluatedComplaintSla[] {
  const activeDispatchByIncident = new Map<string, OperationalDispatch>();
  for (const d of dispatches) {
    if (d.incidentId && d.status !== 'cancelled' && !activeDispatchByIncident.has(d.incidentId)) {
      activeDispatchByIncident.set(d.incidentId, d);
    }
  }

  const slaRank: Record<SlaClassification, number> = {
    Overdue: 0,
    'Due Soon': 1,
    'On Track': 2,
    'Timestamp Pending': 3,
    Resolved: 4,
    'Closed (Rejected)': 5,
  };

  return complaints
    .map((c) =>
      evaluateComplaintSla(
        c,
        activeDispatchByIncident.get(c.complaintId) ?? null,
        policy,
        nowMs,
      ),
    )
    .sort((a, b) => {
      const rankDiff = slaRank[a.slaStatus] - slaRank[b.slaStatus];
      if (rankDiff !== 0) return rankDiff;
      return (b.ageHours ?? -1) - (a.ageHours ?? -1);
    });
}

export function filterEvaluatedSlaRecords(
  records: readonly EvaluatedComplaintSla[],
  filters: SlaFilterState,
  nowMs: number,
): EvaluatedComplaintSla[] {
  const windowMs =
    filters.dateRange === '24h'
      ? 24 * MS_PER_HOUR
      : filters.dateRange === '7d'
        ? 7 * 24 * MS_PER_HOUR
        : filters.dateRange === '30d'
          ? 30 * 24 * MS_PER_HOUR
          : null;

  return records.filter((item) => {
    if (filters.departmentId === 'unassigned' && item.departmentId !== null) {
      return false;
    }
    if (
      filters.departmentId !== 'all' &&
      filters.departmentId !== 'unassigned' &&
      item.departmentId !== filters.departmentId
    ) {
      return false;
    }
    if (filters.category !== 'all' && item.complaint.category !== filters.category) {
      return false;
    }
    if (filters.priority === 'unassigned' && item.officialPriority !== null) {
      return false;
    }
    if (
      filters.priority !== 'all' &&
      filters.priority !== 'unassigned' &&
      item.officialPriority !== filters.priority
    ) {
      return false;
    }
    if (filters.status !== 'all' && item.complaint.status !== filters.status) {
      return false;
    }
    if (filters.slaStatus !== 'all' && item.slaStatus !== filters.slaStatus) {
      return false;
    }
    if (windowMs !== null) {
      if (item.submittedAtMs === null) return false;
      if (nowMs - item.submittedAtMs > windowMs) return false;
    }
    return true;
  });
}

export function summarizeSlaDashboard(
  filteredRecords: readonly EvaluatedComplaintSla[],
  policy: SlaPolicyConfig,
  departments: readonly ActiveDepartmentSummary[] = [],
): SlaDashboardSummary {
  let onTrackCount = 0;
  let dueSoonCount = 0;
  let overdueCount = 0;
  let resolvedCount = 0;
  let closedRejectedCount = 0;
  let missingTimestampCount = 0;
  let escalationCandidatesCount = 0;

  let activeAgeSum = 0;
  let activeAgeCount = 0;

  const bucketCounts: Record<SlaAgingBucketKey, number> = {
    under_24h: 0,
    '24h_to_72h': 0,
    '3d_to_7d': 0,
    over_7d: 0,
    missing_timestamp: 0,
  };

  const categoryAccumulator = new Map<
    ComplaintCategory,
    {
      total: number;
      onTrack: number;
      dueSoon: number;
      overdue: number;
      resolved: number;
      ageSum: number;
      ageCount: number;
    }
  >();
  for (const cat of COMPLAINT_CATEGORIES) {
    categoryAccumulator.set(cat, {
      total: 0,
      onTrack: 0,
      dueSoon: 0,
      overdue: 0,
      resolved: 0,
      ageSum: 0,
      ageCount: 0,
    });
  }

  const deptNameById = new Map<string, string>();
  for (const d of departments) {
    deptNameById.set(d.departmentId, d.name);
  }

  const deptAccumulator = new Map<
    string,
    { departmentLabel: string; total: number; dueSoon: number; overdue: number; resolved: number }
  >();

  for (const item of filteredRecords) {
    bucketCounts[item.agingBucket] += 1;

    if (item.slaStatus === 'On Track') onTrackCount += 1;
    else if (item.slaStatus === 'Due Soon') dueSoonCount += 1;
    else if (item.slaStatus === 'Overdue') overdueCount += 1;
    else if (item.slaStatus === 'Resolved') resolvedCount += 1;
    else if (item.slaStatus === 'Closed (Rejected)') closedRejectedCount += 1;
    else if (item.slaStatus === 'Timestamp Pending') missingTimestampCount += 1;

    if (item.escalation.level === 'escalate' || item.escalation.level === 'watch') {
      escalationCandidatesCount += 1;
    }

    const isActive =
      item.complaint.status !== 'resolved' && item.complaint.status !== 'rejected';
    if (isActive && item.ageHours !== null) {
      activeAgeSum += item.ageHours;
      activeAgeCount += 1;
    }

    const catRow = categoryAccumulator.get(item.complaint.category);
    if (catRow) {
      catRow.total += 1;
      if (item.slaStatus === 'On Track') catRow.onTrack += 1;
      else if (item.slaStatus === 'Due Soon') catRow.dueSoon += 1;
      else if (item.slaStatus === 'Overdue') catRow.overdue += 1;
      else if (item.slaStatus === 'Resolved') catRow.resolved += 1;
      if (isActive && item.ageHours !== null) {
        catRow.ageSum += item.ageHours;
        catRow.ageCount += 1;
      }
    }

    const deptKey = item.departmentId ?? 'unassigned';
    const deptLabel =
      item.departmentId === null
        ? 'Unassigned / No Dispatch Yet'
        : deptNameById.get(item.departmentId) ?? item.departmentId;
    const deptRow = deptAccumulator.get(deptKey) ?? {
      departmentLabel: deptLabel,
      total: 0,
      dueSoon: 0,
      overdue: 0,
      resolved: 0,
    };
    deptRow.total += 1;
    if (item.slaStatus === 'Due Soon') deptRow.dueSoon += 1;
    if (item.slaStatus === 'Overdue') deptRow.overdue += 1;
    if (item.slaStatus === 'Resolved') deptRow.resolved += 1;
    deptAccumulator.set(deptKey, deptRow);
  }

  const agingBreakdown: SlaAgingBucketSummary[] = [
    { bucket: 'under_24h', label: '< 24h', count: bucketCounts.under_24h },
    { bucket: '24h_to_72h', label: '24h – 72h', count: bucketCounts['24h_to_72h'] },
    { bucket: '3d_to_7d', label: '3d – 7d', count: bucketCounts['3d_to_7d'] },
    { bucket: 'over_7d', label: '> 7d', count: bucketCounts.over_7d },
    {
      bucket: 'missing_timestamp',
      label: 'Missing Timestamp',
      count: bucketCounts.missing_timestamp,
    },
  ];

  const categorySummaries: SlaCategoryRollup[] = COMPLAINT_CATEGORIES.map((cat) => {
    const row = categoryAccumulator.get(cat)!;
    const target = policy.targetsByCategory[cat];
    return {
      category: cat,
      total: row.total,
      onTrack: row.onTrack,
      dueSoon: row.dueSoon,
      overdue: row.overdue,
      resolved: row.resolved,
      avgAgeHours:
        row.ageCount > 0 ? Number((row.ageSum / row.ageCount).toFixed(1)) : null,
      responseTargetHours: target.responseTargetHours,
      resolutionTargetHours: target.resolutionTargetHours,
    };
  });

  const departmentSummaries: SlaDepartmentRollup[] = [...deptAccumulator.entries()]
    .map(([departmentKey, row]) => ({
      departmentKey,
      departmentLabel: row.departmentLabel,
      total: row.total,
      dueSoon: row.dueSoon,
      overdue: row.overdue,
      resolved: row.resolved,
    }))
    .sort((a, b) => b.overdue - a.overdue || b.total - a.total);

  return {
    totalMonitored: filteredRecords.length,
    onTrackCount,
    dueSoonCount,
    overdueCount,
    resolvedCount,
    closedRejectedCount,
    missingTimestampCount,
    avgActiveAgeHours:
      activeAgeCount > 0
        ? Number((activeAgeSum / activeAgeCount).toFixed(1))
        : null,
    escalationCandidatesCount,
    agingBreakdown,
    categorySummaries,
    departmentSummaries,
  };
}

export function buildEscalationAcknowledgment(
  actor: SlaActorContext & { email?: string | null },
  evaluated: EvaluatedComplaintSla,
  note: string,
  nowFn: () => Date = () => new Date(),
): EscalationAcknowledgment {
  if (!isOfficerSlaAuthorized(actor)) {
    throw new Error(
      'Escalation acknowledgments are restricted to active Department Officers and Super Admins.',
    );
  }
  if (
    evaluated.escalation.level !== 'escalate' &&
    evaluated.escalation.level !== 'watch'
  ) {
    throw new Error(
      'Only Due Soon or Overdue complaints with an escalation advisory can be acknowledged.',
    );
  }

  const now = nowFn();
  return {
    complaintId: evaluated.complaint.complaintId,
    acknowledgedByUid: actor.uid ?? 'unknown-officer',
    acknowledgedByEmail: actor.email ?? 'authorized-officer',
    acknowledgedAtIso: now.toISOString(),
    acknowledgedAtIst: formatIstDateTime(now),
    reasonSnapshot: evaluated.escalation.reason,
    note: note.trim() || 'Reviewed and acknowledged by officer (no auto-dispatch performed).',
  };
}
