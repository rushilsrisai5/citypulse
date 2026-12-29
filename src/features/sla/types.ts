import type { AccountStatus, UserRole } from '../authentication/types.ts';
import type {
  CitizenComplaint,
  ComplaintCategory,
  ComplaintStatus,
} from '../complaints/types.ts';
import type {
  DispatchPriority,
  OperationalDispatch,
} from '../dispatches/types.ts';

export type SlaClassification =
  | 'On Track'
  | 'Due Soon'
  | 'Overdue'
  | 'Resolved'
  | 'Closed (Rejected)'
  | 'Timestamp Pending';

export type SlaDateRange = 'all' | '24h' | '7d' | '30d';

export type SlaAgingBucketKey =
  | 'under_24h'
  | '24h_to_72h'
  | '3d_to_7d'
  | 'over_7d'
  | 'missing_timestamp';

export type EscalationLevel = 'none' | 'watch' | 'escalate';

export interface CategorySlaTarget {
  category: ComplaintCategory;
  responseTargetHours: number;
  resolutionTargetHours: number;
}

export interface SlaPolicyConfig {
  isDemoConfig: true;
  policyLabel: string;
  dueSoonRatio: number;
  targetsByCategory: Record<ComplaintCategory, CategorySlaTarget>;
}

export interface SlaFilterState {
  departmentId: 'all' | 'unassigned' | string;
  category: 'all' | ComplaintCategory;
  priority: 'all' | 'unassigned' | DispatchPriority;
  status: 'all' | ComplaintStatus;
  slaStatus: 'all' | SlaClassification;
  dateRange: SlaDateRange;
}

export interface EscalationRecommendation {
  level: EscalationLevel;
  reason: string;
  recommendedAction: string;
  breachHours: number | null;
}

export interface EvaluatedComplaintSla {
  complaint: CitizenComplaint;
  linkedDispatch: OperationalDispatch | null;
  departmentId: string | null;
  officialPriority: DispatchPriority | null;
  submittedAtMs: number | null;
  submittedAtIst: string | null;
  ageHours: number | null;
  ageFormatted: string;
  agingBucket: SlaAgingBucketKey;
  applicableTargetHours: number;
  targetKind: 'response' | 'resolution';
  slaStatus: SlaClassification;
  pctOfTarget: number | null;
  escalation: EscalationRecommendation;
}

export interface SlaCategoryRollup {
  category: ComplaintCategory;
  total: number;
  onTrack: number;
  dueSoon: number;
  overdue: number;
  resolved: number;
  avgAgeHours: number | null;
  responseTargetHours: number;
  resolutionTargetHours: number;
}

export interface SlaDepartmentRollup {
  departmentKey: string;
  departmentLabel: string;
  total: number;
  dueSoon: number;
  overdue: number;
  resolved: number;
}

export interface SlaAgingBucketSummary {
  bucket: SlaAgingBucketKey;
  label: string;
  count: number;
}

export interface SlaDashboardSummary {
  totalMonitored: number;
  onTrackCount: number;
  dueSoonCount: number;
  overdueCount: number;
  resolvedCount: number;
  closedRejectedCount: number;
  missingTimestampCount: number;
  avgActiveAgeHours: number | null;
  escalationCandidatesCount: number;
  agingBreakdown: SlaAgingBucketSummary[];
  categorySummaries: SlaCategoryRollup[];
  departmentSummaries: SlaDepartmentRollup[];
}

export interface EscalationAcknowledgment {
  complaintId: string;
  acknowledgedByUid: string;
  acknowledgedByEmail: string;
  acknowledgedAtIso: string;
  acknowledgedAtIst: string;
  reasonSnapshot: string;
  note: string;
}

export interface SlaActorContext {
  uid?: string | null;
  role: UserRole;
  accountStatus?: AccountStatus;
}
