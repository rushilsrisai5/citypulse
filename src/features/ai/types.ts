import type { AccountStatus, UserRole } from '../authentication/types.ts';
import type {
  CitizenComplaint,
  ComplaintCategory,
  ComplaintStatus,
} from '../complaints/types.ts';
import type { ActiveDepartmentSummary } from '../dispatches/dispatchService.ts';
import type {
  DispatchPriority,
  DispatchStatus,
  OperationalDispatch,
} from '../dispatches/types.ts';

export type AiProviderId = 'claude' | 'gemini' | 'fallback';

export type PreferredAiProvider = 'auto' | 'claude' | 'gemini';

export type AiTaskKind =
  | 'classification'
  | 'priority'
  | 'officer_summary'
  | 'citizen_assistant'
  | 'department_performance';

export type AiConfidence = 'high' | 'medium' | 'low';

export type AiExecutionMode = 'external_ai' | 'local_fallback';

export interface AiProviderStatus {
  claudeConfigured: boolean;
  geminiConfigured: boolean;
  proxyConfigured: boolean;
  activeProvider: AiProviderId;
  mode: AiExecutionMode;
  statusMessage: string;
}

export interface AiProvenanceMeta {
  provider: AiProviderId;
  providerLabel: string;
  mode: AiExecutionMode;
  advisoryOnly: true;
  humanApprovalRequired: true;
  generatedAtIso: string;
  generatedAtIst: string;
  fallbackReason: string | null;
}

export interface ComplaintClassificationInput {
  title: string;
  description: string;
  location?: string;
  declaredCategory?: ComplaintCategory;
}

export interface ComplaintClassificationResult {
  suggestedCategory: ComplaintCategory;
  issueType: string;
  departmentCode: string;
  departmentName: string;
  confidence: AiConfidence;
  matchedSignals: string[];
  matchesDeclaredCategory: boolean | null;
  rationale: string;
}

export interface PriorityRecommendationInput {
  title: string;
  description: string;
  location?: string;
  category?: ComplaintCategory;
}

export interface PriorityRecommendationResult {
  recommendedPriority: DispatchPriority;
  urgencyScore: number;
  safetyFlags: string[];
  urgencyFactors: string[];
  rationale: string;
}

export interface OfficerComplaintSummaryInput {
  complaint: Pick<
    CitizenComplaint,
    | 'complaintId'
    | 'title'
    | 'category'
    | 'description'
    | 'location'
    | 'latitude'
    | 'longitude'
    | 'status'
    | 'citizenName'
  >;
  linkedDispatch?: Pick<
    OperationalDispatch,
    'dispatchId' | 'status' | 'priority' | 'departmentId' | 'assignedWorkerUid'
  > | null;
}

export interface OfficerComplaintSummaryResult {
  complaintId: string;
  headline: string;
  factualSummary: string;
  locationCoverage: string;
  classification: ComplaintClassificationResult;
  priorityRecommendation: PriorityRecommendationResult;
  suggestedNextActions: readonly ComplaintStatus[];
  advisoryNote: string;
}

export interface CitizenAssistantInput {
  question: string;
  draftTitle?: string;
  draftDescription?: string;
  draftLocation?: string;
  declaredCategory?: ComplaintCategory;
  ownSelectedComplaint?: Pick<
    CitizenComplaint,
    'complaintId' | 'title' | 'category' | 'status' | 'location'
  > | null;
}

export type CitizenAssistantIntent =
  | 'status_tracking'
  | 'categorization'
  | 'submission_guidance'
  | 'general_help';

export interface CitizenAssistantResponse {
  intent: CitizenAssistantIntent;
  answer: string;
  recommendedCategory: ComplaintCategory | null;
  recommendedIssueType: string | null;
  recommendedDepartment: string | null;
  recommendationConfidence: AiConfidence | null;
  checklist: string[];
  scopeNotice: string;
}

export interface DepartmentPerformanceInput {
  role: UserRole;
  departmentId: string | null;
  complaints: readonly CitizenComplaint[];
  dispatches: readonly OperationalDispatch[];
  departments?: readonly ActiveDepartmentSummary[];
  dispatchScope: 'super_admin' | 'department_officer' | 'field_worker' | 'restricted';
}

export interface DepartmentPerformanceAiResult {
  scopeLabel: string;
  complaintTotals: {
    total: number;
    active: number;
    submitted: number;
    inReview: number;
    assigned: number;
    inProgress: number;
    resolved: number;
    rejected: number;
    resolutionRatePct: number | null;
  };
  dispatchTotals: {
    total: number;
    pending: number;
    activeField: number;
    awaitingVerification: number;
    verifiedResolved: number;
    cancelled: number;
  };
  topComplaintCategories: Array<{
    category: ComplaintCategory;
    total: number;
    active: number;
  }>;
  backlogPrioritySignals: Array<{
    complaintId: string;
    title: string;
    status: ComplaintStatus;
    recommendedPriority: DispatchPriority;
  }>;
  executiveSummary: string;
  keyFindings: string[];
  recommendedOfficerActions: string[];
  dataLimitations: string[];
  emptyDataset: boolean;
}

export interface AiInferenceResult<T> {
  ok: true;
  task: AiTaskKind;
  data: T;
  provenance: AiProvenanceMeta;
}

export interface AiErrorResult {
  ok: false;
  task: AiTaskKind;
  code: 'unauthorized' | 'invalid_input' | 'unavailable';
  error: string;
}

export interface AiActorContext {
  uid?: string | null;
  role: UserRole;
  accountStatus?: AccountStatus;
  departmentId?: string | null;
}

export interface AiProxyGatewayOptions {
  proxyUrl?: string | null;
  preferredProvider?: PreferredAiProvider;
  claudeEnabled?: boolean;
  geminiEnabled?: boolean;
  getIdToken?: () => Promise<string | null>;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  now?: () => Date;
}

export type LinkedDispatchSummarySlice = {
  dispatchId: string;
  status: DispatchStatus;
  priority: DispatchPriority;
};
