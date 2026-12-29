import { formatIstDateTime } from '../../utils/formatters.ts';
import type { UserRole } from '../authentication/types.ts';
import { COMPLAINT_CATEGORIES, type ComplaintCategory } from '../complaints/types.ts';
import { DISPATCH_PRIORITIES, type DispatchPriority } from '../dispatches/types.ts';
import {
  buildCitizenAssistantDeterministic,
  buildDepartmentPerformanceSummaryDeterministic,
  buildOfficerComplaintSummaryDeterministic,
  classifyComplaintDeterministic,
  recommendPriorityDeterministic,
} from './cityAiEngine.ts';
import type {
  AiActorContext,
  AiConfidence,
  AiErrorResult,
  AiInferenceResult,
  AiProviderId,
  AiProviderStatus,
  AiProxyGatewayOptions,
  AiTaskKind,
  CitizenAssistantInput,
  CitizenAssistantIntent,
  CitizenAssistantResponse,
  ComplaintClassificationInput,
  ComplaintClassificationResult,
  DepartmentPerformanceAiResult,
  DepartmentPerformanceInput,
  OfficerComplaintSummaryInput,
  OfficerComplaintSummaryResult,
  PriorityRecommendationInput,
  PriorityRecommendationResult,
} from './types.ts';

const DEFAULT_AI_TIMEOUT_MS = 10_000;
const OFFICER_AI_ROLES: readonly UserRole[] = ['department_officer', 'super_admin'];
const CATEGORY_SET = new Set<string>(COMPLAINT_CATEGORIES);
const PRIORITY_SET = new Set<string>(DISPATCH_PRIORITIES);

function readOptionalPublicProxyUrl(): string | null {
  try {
    const metaEnv = (import.meta as { env?: Record<string, unknown> }).env;
    const raw = metaEnv?.VITE_AI_PROXY_URL;
    if (typeof raw !== 'string') {
      return null;
    }
    const trimmed = raw.trim();
    if (!trimmed) {
      return null;
    }
    if (!/^https?:\/\//i.test(trimmed)) {
      return null;
    }
    return trimmed.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

function resolveFetchImpl(fetchImpl?: typeof fetch): typeof fetch {
  if (fetchImpl) {
    return fetchImpl;
  }
  return (...args) => globalThis.fetch(...args);
}

export function getAiProviderStatus(
  options: Pick<
    AiProxyGatewayOptions,
    'proxyUrl' | 'preferredProvider' | 'claudeEnabled' | 'geminiEnabled'
  > = {},
): AiProviderStatus {
  const proxyUrl =
    options.proxyUrl !== undefined ? options.proxyUrl : readOptionalPublicProxyUrl();
  const proxyConfigured = Boolean(proxyUrl && /^https?:\/\//i.test(proxyUrl));
  const claudeConfigured = proxyConfigured && (options.claudeEnabled ?? true);
  const geminiConfigured = proxyConfigured && (options.geminiEnabled ?? true);

  let activeProvider: AiProviderId = 'fallback';
  if (proxyConfigured) {
    if (options.preferredProvider === 'claude' && claudeConfigured) {
      activeProvider = 'claude';
    } else if (options.preferredProvider === 'gemini' && geminiConfigured) {
      activeProvider = 'gemini';
    } else if (claudeConfigured) {
      activeProvider = 'claude';
    } else if (geminiConfigured) {
      activeProvider = 'gemini';
    }
  }

  if (activeProvider === 'fallback') {
    return {
      claudeConfigured: false,
      geminiConfigured: false,
      proxyConfigured: false,
      activeProvider: 'fallback',
      mode: 'local_fallback',
      statusMessage:
        'Claude and Gemini backend endpoints are not configured (no client-side API keys permitted). Using deterministic local AI fallback.',
    };
  }

  const enabledNames = [
    claudeConfigured ? 'Claude' : null,
    geminiConfigured ? 'Gemini' : null,
  ]
    .filter(Boolean)
    .join(' & ');

  return {
    claudeConfigured,
    geminiConfigured,
    proxyConfigured: true,
    activeProvider,
    mode: 'external_ai',
    statusMessage: `Authenticated backend AI gateway configured (${enabledNames}; active preference: ${activeProvider === 'claude' ? 'Claude' : 'Gemini'}).`,
  };
}

export function isOfficerAiAuthorized(actor?: AiActorContext | null): boolean {
  if (!actor) return false;
  if (actor.accountStatus && actor.accountStatus !== 'active') return false;
  return OFFICER_AI_ROLES.includes(actor.role);
}

export function isCitizenAiAuthorized(actor?: AiActorContext | null): boolean {
  if (!actor) return false;
  if (actor.accountStatus && actor.accountStatus !== 'active') return false;
  return (
    actor.role === 'citizen' ||
    actor.role === 'department_officer' ||
    actor.role === 'super_admin'
  );
}

function getProviderDisplayLabel(provider: AiProviderId): string {
  if (provider === 'claude') return 'Claude (Authenticated Gateway)';
  if (provider === 'gemini') return 'Gemini (Authenticated Gateway)';
  return 'CityPulse Deterministic AI Fallback';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

async function tryInvokeGateway<TResult>(
  task: AiTaskKind,
  payload: unknown,
  validator: (raw: unknown) => TResult | null,
  options: AiProxyGatewayOptions,
): Promise<{
  provider: AiProviderId;
  data: TResult | null;
  fallbackReason: string | null;
}> {
  const status = getAiProviderStatus(options);
  const proxyUrl =
    options.proxyUrl !== undefined ? options.proxyUrl : readOptionalPublicProxyUrl();

  if (!status.proxyConfigured || !proxyUrl || status.activeProvider === 'fallback') {
    return {
      provider: 'fallback',
      data: null,
      fallbackReason:
        'External Claude/Gemini proxy URL not configured; using safe deterministic fallback.',
    };
  }

  const candidateOrder: Array<'claude' | 'gemini'> = [];
  if (options.preferredProvider === 'gemini') {
    if (status.geminiConfigured) candidateOrder.push('gemini');
    if (status.claudeConfigured) candidateOrder.push('claude');
  } else {
    if (status.claudeConfigured) candidateOrder.push('claude');
    if (status.geminiConfigured) candidateOrder.push('gemini');
  }

  const timeoutMs =
    typeof options.timeoutMs === 'number' &&
    Number.isFinite(options.timeoutMs) &&
    options.timeoutMs > 0
      ? options.timeoutMs
      : DEFAULT_AI_TIMEOUT_MS;
  const fetchImpl = resolveFetchImpl(options.fetchImpl);

  let idToken: string | null = null;
  if (options.getIdToken) {
    idToken = await options.getIdToken().catch(() => null);
  }

  const failureReasons: string[] = [];

  for (const candidate of candidateOrder) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      };
      if (idToken) {
        headers.Authorization = `Bearer ${idToken}`;
      }

      const response = await fetchImpl(`${proxyUrl}/ai/${task}`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ provider: candidate, task, payload }),
        signal: controller.signal,
      });

      if (!response.ok) {
        failureReasons.push(`${candidate} HTTP ${response.status}`);
        continue;
      }

      const rawJson = (await response.json()) as unknown;
      const bodyPayload =
        isRecord(rawJson) && 'result' in rawJson ? rawJson.result : rawJson;
      const validated = validator(bodyPayload);
      if (!validated) {
        failureReasons.push(`${candidate} invalid schema`);
        continue;
      }

      return {
        provider: candidate,
        data: validated,
        fallbackReason: null,
      };
    } catch (err) {
      const message =
        err instanceof Error && err.name === 'AbortError'
          ? `${candidate} timeout`
          : `${candidate} network error`;
      failureReasons.push(message);
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    provider: 'fallback',
    data: null,
    fallbackReason: `External AI unavailable (${failureReasons.join('; ')}); switched safely to deterministic fallback.`,
  };
}

function buildSuccessResult<T>(
  task: AiTaskKind,
  data: T,
  provider: AiProviderId,
  fallbackReason: string | null,
  nowFn: () => Date,
): AiInferenceResult<T> {
  const now = nowFn();
  return {
    ok: true,
    task,
    data,
    provenance: {
      provider,
      providerLabel: getProviderDisplayLabel(provider),
      mode: provider === 'fallback' ? 'local_fallback' : 'external_ai',
      advisoryOnly: true,
      humanApprovalRequired: true,
      generatedAtIso: now.toISOString(),
      generatedAtIst: formatIstDateTime(now),
      fallbackReason,
    },
  };
}

function validateClassificationResponse(
  raw: unknown,
  declaredCategory?: ComplaintCategory,
): ComplaintClassificationResult | null {
  if (!isRecord(raw)) return null;
  if (
    typeof raw.suggestedCategory !== 'string' ||
    !CATEGORY_SET.has(raw.suggestedCategory) ||
    typeof raw.issueType !== 'string' ||
    !raw.issueType.trim() ||
    typeof raw.departmentCode !== 'string' ||
    typeof raw.departmentName !== 'string' ||
    typeof raw.rationale !== 'string'
  ) {
    return null;
  }
  const suggestedCategory = raw.suggestedCategory as ComplaintCategory;
  const confidence =
    raw.confidence === 'high' || raw.confidence === 'medium' || raw.confidence === 'low'
      ? raw.confidence
      : 'medium';
  const matchedSignals = Array.isArray(raw.matchedSignals)
    ? raw.matchedSignals.filter((item): item is string => typeof item === 'string')
    : [];

  return {
    suggestedCategory,
    issueType: raw.issueType.trim(),
    departmentCode: raw.departmentCode.trim() || 'municipal_general',
    departmentName: raw.departmentName.trim() || 'Municipal Department',
    confidence,
    matchedSignals,
    matchesDeclaredCategory: declaredCategory
      ? declaredCategory === suggestedCategory
      : null,
    rationale: raw.rationale.trim(),
  };
}

function validatePriorityResponse(raw: unknown): PriorityRecommendationResult | null {
  if (!isRecord(raw)) return null;
  if (
    typeof raw.recommendedPriority !== 'string' ||
    !PRIORITY_SET.has(raw.recommendedPriority) ||
    typeof raw.urgencyScore !== 'number' ||
    !Number.isFinite(raw.urgencyScore) ||
    typeof raw.rationale !== 'string'
  ) {
    return null;
  }
  return {
    recommendedPriority: raw.recommendedPriority as DispatchPriority,
    urgencyScore: Math.max(0, Math.min(100, Math.round(raw.urgencyScore))),
    safetyFlags: Array.isArray(raw.safetyFlags)
      ? raw.safetyFlags.filter((item): item is string => typeof item === 'string')
      : [],
    urgencyFactors: Array.isArray(raw.urgencyFactors)
      ? raw.urgencyFactors.filter((item): item is string => typeof item === 'string')
      : [],
    rationale: raw.rationale.trim(),
  };
}

const CITIZEN_INTENT_SET = new Set<string>([
  'status_tracking',
  'categorization',
  'submission_guidance',
  'general_help',
]);

function validateCitizenResponse(raw: unknown): CitizenAssistantResponse | null {
  if (!isRecord(raw) || typeof raw.answer !== 'string' || !raw.answer.trim()) {
    return null;
  }

  const intent: CitizenAssistantIntent =
    typeof raw.intent === 'string' && CITIZEN_INTENT_SET.has(raw.intent)
      ? (raw.intent as CitizenAssistantIntent)
      : typeof raw.recommendedCategory === 'string' &&
          CATEGORY_SET.has(raw.recommendedCategory)
        ? 'categorization'
        : Array.isArray(raw.checklist) && raw.checklist.length > 0
          ? 'submission_guidance'
          : 'general_help';

  const isCategorization = intent === 'categorization';
  const isGuidance = intent === 'submission_guidance';

  const recommendedCategory =
    isCategorization &&
    typeof raw.recommendedCategory === 'string' &&
    CATEGORY_SET.has(raw.recommendedCategory)
      ? (raw.recommendedCategory as ComplaintCategory)
      : null;

  const confidence: AiConfidence | null =
    isCategorization &&
    (raw.recommendationConfidence === 'high' ||
      raw.recommendationConfidence === 'medium' ||
      raw.recommendationConfidence === 'low')
      ? raw.recommendationConfidence
      : recommendedCategory
        ? 'medium'
        : null;

  return {
    intent,
    answer: raw.answer.trim(),
    recommendedCategory,
    recommendedIssueType:
      isCategorization &&
      typeof raw.recommendedIssueType === 'string' &&
      raw.recommendedIssueType.trim()
        ? raw.recommendedIssueType.trim()
        : null,
    recommendedDepartment:
      isCategorization &&
      typeof raw.recommendedDepartment === 'string' &&
      raw.recommendedDepartment.trim()
        ? raw.recommendedDepartment.trim()
        : null,
    recommendationConfidence: confidence,
    checklist:
      isGuidance && Array.isArray(raw.checklist)
        ? raw.checklist.filter((item): item is string => typeof item === 'string')
        : [],
    scopeNotice:
      typeof raw.scopeNotice === 'string' && raw.scopeNotice.trim()
        ? raw.scopeNotice.trim()
        : 'Citizen-scoped advisory guidance only.',
  };
}

export async function runComplaintClassification(
  input: ComplaintClassificationInput,
  options: AiProxyGatewayOptions = {},
): Promise<AiInferenceResult<ComplaintClassificationResult> | AiErrorResult> {
  const nowFn = options.now ?? (() => new Date());
  if (!input.title.trim() && !input.description.trim()) {
    return {
      ok: false,
      task: 'classification',
      code: 'invalid_input',
      error: 'Provide a complaint title or description to classify.',
    };
  }

  const gateway = await tryInvokeGateway(
    'classification',
    input,
    (raw) => validateClassificationResponse(raw, input.declaredCategory),
    options,
  );

  const resultData =
    gateway.data ?? classifyComplaintDeterministic(input);
  return buildSuccessResult(
    'classification',
    resultData,
    gateway.provider,
    gateway.fallbackReason,
    nowFn,
  );
}

export async function runPriorityRecommendation(
  actor: AiActorContext | null,
  input: PriorityRecommendationInput,
  options: AiProxyGatewayOptions = {},
): Promise<AiInferenceResult<PriorityRecommendationResult> | AiErrorResult> {
  if (!isOfficerAiAuthorized(actor)) {
    return {
      ok: false,
      task: 'priority',
      code: 'unauthorized',
      error:
        'Official dispatch priority recommendations are restricted to active Department Officers and Super Admins.',
    };
  }

  const nowFn = options.now ?? (() => new Date());
  if (!input.title.trim() && !input.description.trim()) {
    return {
      ok: false,
      task: 'priority',
      code: 'invalid_input',
      error: 'Complaint title or description is required for priority scoring.',
    };
  }

  const gateway = await tryInvokeGateway(
    'priority',
    input,
    validatePriorityResponse,
    options,
  );

  const resultData =
    gateway.data ?? recommendPriorityDeterministic(input);
  return buildSuccessResult(
    'priority',
    resultData,
    gateway.provider,
    gateway.fallbackReason,
    nowFn,
  );
}

export async function runOfficerComplaintSummary(
  actor: AiActorContext | null,
  input: OfficerComplaintSummaryInput,
  options: AiProxyGatewayOptions = {},
): Promise<AiInferenceResult<OfficerComplaintSummaryResult> | AiErrorResult> {
  if (!isOfficerAiAuthorized(actor)) {
    return {
      ok: false,
      task: 'officer_summary',
      code: 'unauthorized',
      error:
        'Officer complaint summarization is restricted to active Department Officers and Super Admins.',
    };
  }

  const nowFn = options.now ?? (() => new Date());
  const baseline = buildOfficerComplaintSummaryDeterministic(input);

  const gateway = await tryInvokeGateway(
    'officer_summary',
    {
      complaintId: input.complaint.complaintId,
      title: input.complaint.title,
      category: input.complaint.category,
      description: input.complaint.description,
      location: input.complaint.location,
      status: input.complaint.status,
      linkedDispatchStatus: input.linkedDispatch?.status ?? null,
    },
    (raw) => {
      if (
        !isRecord(raw) ||
        typeof raw.headline !== 'string' ||
        typeof raw.factualSummary !== 'string' ||
        typeof raw.advisoryNote !== 'string'
      ) {
        return null;
      }
      return {
        ...baseline,
        headline: raw.headline.trim() || baseline.headline,
        factualSummary: raw.factualSummary.trim() || baseline.factualSummary,
        advisoryNote: raw.advisoryNote.trim() || baseline.advisoryNote,
      };
    },
    options,
  );

  return buildSuccessResult(
    'officer_summary',
    gateway.data ?? baseline,
    gateway.provider,
    gateway.fallbackReason,
    nowFn,
  );
}

export async function runCitizenAssistant(
  actor: AiActorContext | null,
  input: CitizenAssistantInput,
  options: AiProxyGatewayOptions = {},
): Promise<AiInferenceResult<CitizenAssistantResponse> | AiErrorResult> {
  if (!isCitizenAiAuthorized(actor)) {
    return {
      ok: false,
      task: 'citizen_assistant',
      code: 'unauthorized',
      error: 'Citizen AI assistance requires an active Citizen or authorized municipal session.',
    };
  }

  const nowFn = options.now ?? (() => new Date());
  const gateway = await tryInvokeGateway(
    'citizen_assistant',
    {
      question: input.question,
      draftTitle: input.draftTitle ?? '',
      draftDescription: input.draftDescription ?? '',
      draftLocation: input.draftLocation ?? '',
      declaredCategory: input.declaredCategory ?? null,
      ownSelectedComplaint: input.ownSelectedComplaint ?? null,
    },
    validateCitizenResponse,
    options,
  );

  const resultData = gateway.data ?? buildCitizenAssistantDeterministic(input);
  return buildSuccessResult(
    'citizen_assistant',
    resultData,
    gateway.provider,
    gateway.fallbackReason,
    nowFn,
  );
}

export async function runDepartmentPerformanceSummary(
  actor: AiActorContext | null,
  input: DepartmentPerformanceInput,
  options: AiProxyGatewayOptions = {},
): Promise<AiInferenceResult<DepartmentPerformanceAiResult> | AiErrorResult> {
  if (!isOfficerAiAuthorized(actor)) {
    return {
      ok: false,
      task: 'department_performance',
      code: 'unauthorized',
      error:
        'AI department performance summaries are restricted to active Department Officers and Super Admins.',
    };
  }

  if (
    actor?.role === 'department_officer' &&
    actor.departmentId &&
    input.departmentId !== actor.departmentId
  ) {
    return {
      ok: false,
      task: 'department_performance',
      code: 'unauthorized',
      error:
        'Department Officers can only generate performance summaries for their assigned department scope.',
    };
  }

  const nowFn = options.now ?? (() => new Date());
  const baseline = buildDepartmentPerformanceSummaryDeterministic(input);

  const gateway = await tryInvokeGateway(
    'department_performance',
    {
      scopeLabel: baseline.scopeLabel,
      complaintTotals: baseline.complaintTotals,
      dispatchTotals: baseline.dispatchTotals,
      topComplaintCategories: baseline.topComplaintCategories,
    },
    (raw) => {
      if (
        !isRecord(raw) ||
        typeof raw.executiveSummary !== 'string' ||
        !raw.executiveSummary.trim()
      ) {
        return null;
      }
      return {
        ...baseline,
        executiveSummary: raw.executiveSummary.trim(),
        keyFindings: Array.isArray(raw.keyFindings)
          ? raw.keyFindings.filter((item): item is string => typeof item === 'string')
          : baseline.keyFindings,
        recommendedOfficerActions: Array.isArray(raw.recommendedOfficerActions)
          ? raw.recommendedOfficerActions.filter(
              (item): item is string => typeof item === 'string',
            )
          : baseline.recommendedOfficerActions,
      };
    },
    options,
  );

  return buildSuccessResult(
    'department_performance',
    gateway.data ?? baseline,
    gateway.provider,
    gateway.fallbackReason,
    nowFn,
  );
}
