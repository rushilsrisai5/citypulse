import {
  DISPATCH_PRIORITIES,
  DISPATCH_STATUSES,
  DISPATCH_VERIFICATION_STATUSES,
  WORKER_ALLOWED_TRANSITIONS,
  type CancelDispatchInput,
  type CreateDispatchInput,
  type DepartmentFieldWorker,
  type DispatchPriority,
  type DispatchStatus,
  type DispatchVerificationStatus,
  type OperationalDispatch,
  type SubmitDispatchCompletionInput,
  type UpdateWorkerProgressInput,
  type VerifyDispatchCompletionInput,
} from './types.ts';

export function normalizeDispatchStatus(value: unknown): DispatchStatus {
  if (
    typeof value === 'string' &&
    (DISPATCH_STATUSES as readonly string[]).includes(value)
  ) {
    return value as DispatchStatus;
  }
  return 'pending';
}

export function normalizeDispatchPriority(value: unknown): DispatchPriority {
  if (
    typeof value === 'string' &&
    (DISPATCH_PRIORITIES as readonly string[]).includes(value)
  ) {
    return value as DispatchPriority;
  }
  return 'normal';
}

export function normalizeVerificationStatus(
  value: unknown,
): DispatchVerificationStatus | null {
  if (
    typeof value === 'string' &&
    (DISPATCH_VERIFICATION_STATUSES as readonly string[]).includes(value)
  ) {
    return value as DispatchVerificationStatus;
  }
  return null;
}

function normalizeOptionalString(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function validateNonBlankLength(
  value: string,
  fieldLabel: string,
  minLen: number,
  maxLen: number,
): string {
  const trimmed = value.trim();
  if (trimmed.length < minLen || trimmed.length > maxLen) {
    throw new Error(
      `${fieldLabel} must be between ${minLen} and ${maxLen} non-blank characters.`,
    );
  }
  return trimmed;
}

function validateOptionalFieldLength(
  value: string | null | undefined,
  fieldLabel: string,
  maxLen: number,
): string | null {
  if (value === undefined || value === null) {
    return null;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }
  if (trimmed.length > maxLen) {
    throw new Error(`${fieldLabel} must not exceed ${maxLen} characters.`);
  }
  return trimmed;
}

export function isWorkerTransitionPermitted(
  currentStatus: DispatchStatus,
  nextStatus: DispatchStatus,
): boolean {
  const allowed = WORKER_ALLOWED_TRANSITIONS[currentStatus];
  return (allowed as readonly string[]).includes(nextStatus);
}

export function buildCreateDispatchPayload<TTimestamp>(
  input: CreateDispatchInput,
  dispatchId: string,
  createdByUid: string,
  timestampSentinel: TTimestamp,
) {
  const cleanDispatchId = validateNonBlankLength(
    dispatchId,
    'Dispatch ID',
    1,
    64,
  );
  const cleanCreatorUid = validateNonBlankLength(
    createdByUid,
    'Creator UID',
    1,
    128,
  );
  const cleanTitle = validateNonBlankLength(input.title, 'Title', 2, 160);
  const cleanDepartmentId = validateNonBlankLength(
    input.departmentId,
    'Department ID',
    1,
    64,
  );

  if (!(DISPATCH_PRIORITIES as readonly string[]).includes(input.priority)) {
    throw new Error('Invalid dispatch priority.');
  }

  const assignedWorkerUid = validateOptionalFieldLength(
    input.assignedWorkerUid,
    'Assigned worker UID',
    128,
  );
  const incidentId = validateOptionalFieldLength(
    input.incidentId,
    'Incident ID',
    64,
  );
  const ward = validateOptionalFieldLength(input.ward, 'Ward', 80);
  const location = validateOptionalFieldLength(
    input.location,
    'Location',
    200,
  );
  const assignedUnit = validateOptionalFieldLength(
    input.assignedUnit,
    'Assigned unit',
    80,
  );
  const notes = validateOptionalFieldLength(input.notes, 'Notes', 2000);

  return {
    dispatchId: cleanDispatchId,
    incidentId,
    title: cleanTitle,
    departmentId: cleanDepartmentId,
    assignedWorkerUid,
    status: (assignedWorkerUid ? 'dispatched' : 'pending') as
      | 'pending'
      | 'dispatched',
    priority: input.priority,
    location,
    ward,
    assignedUnit,
    notes,
    createdByUid: cleanCreatorUid,
    createdAt: timestampSentinel,
    updatedAt: timestampSentinel,
  };
}

export function buildWorkerProgressPayload<TTimestamp>(
  input: UpdateWorkerProgressInput,
  timestampSentinel: TTimestamp,
) {
  validateNonBlankLength(input.dispatchId, 'Dispatch ID', 1, 64);

  const cleanNotes = validateOptionalFieldLength(input.notes, 'Notes', 2000);

  if (!input.nextStatus) {
    if (
      input.currentStatus !== 'en_route' &&
      input.currentStatus !== 'in_progress'
    ) {
      throw new Error(
        'Progress notes without a status change can only be submitted while en route or in progress.',
      );
    }
    if (!cleanNotes) {
      throw new Error('Enter progress notes before submitting an update.');
    }
    return {
      notes: cleanNotes,
      updatedAt: timestampSentinel,
    };
  }

  if (
    input.nextStatus !== 'en_route' &&
    input.nextStatus !== 'in_progress'
  ) {
    throw new Error(
      'Worker progress updates may only transition to en_route or in_progress; use completion submission for completed.',
    );
  }

  if (!isWorkerTransitionPermitted(input.currentStatus, input.nextStatus)) {
    throw new Error(
      `Invalid field worker transition from "${input.currentStatus}" to "${input.nextStatus}".`,
    );
  }

  return {
    status: input.nextStatus,
    ...(cleanNotes !== null ? { notes: cleanNotes } : {}),
    updatedAt: timestampSentinel,
  };
}

export function buildDispatchCompletionPayload<TTimestamp>(
  input: SubmitDispatchCompletionInput,
  timestampSentinel: TTimestamp,
) {
  validateNonBlankLength(input.dispatchId, 'Dispatch ID', 1, 64);

  if (!isWorkerTransitionPermitted(input.currentStatus, 'completed')) {
    throw new Error(
      `Task must be "in_progress" before submitting completion (current status: "${input.currentStatus}").`,
    );
  }

  const cleanCompletionNotes = validateNonBlankLength(
    input.completionNotes,
    'Completion notes',
    5,
    2000,
  );
  const cleanNotes = validateOptionalFieldLength(input.notes, 'Notes', 2000);

  return {
    status: 'completed' as const,
    completionNotes: cleanCompletionNotes,
    completedAt: timestampSentinel,
    ...(cleanNotes !== null ? { notes: cleanNotes } : {}),
    updatedAt: timestampSentinel,
  };
}

export function buildVerifyDispatchPayload<TTimestamp>(
  input: VerifyDispatchCompletionInput,
  verifierUid: string,
  timestampSentinel: TTimestamp,
) {
  validateNonBlankLength(input.dispatchId, 'Dispatch ID', 1, 64);
  const cleanVerifierUid = validateNonBlankLength(
    verifierUid,
    'Verifier UID',
    1,
    128,
  );

  if (input.currentStatus !== 'completed') {
    throw new Error(
      `Only completed dispatches awaiting verification can be verified or rejected (current status: "${input.currentStatus}").`,
    );
  }

  if (input.decision !== 'verified' && input.decision !== 'rejected') {
    throw new Error('Verification decision must be "verified" or "rejected".');
  }

  const cleanNotes = validateOptionalFieldLength(input.notes, 'Notes', 2000);

  return {
    status: (input.decision === 'verified' ? 'resolved' : 'in_progress') as
      | 'resolved'
      | 'in_progress',
    verificationStatus: input.decision,
    verifiedByUid: cleanVerifierUid,
    verifiedAt: timestampSentinel,
    ...(cleanNotes !== null ? { notes: cleanNotes } : {}),
    updatedAt: timestampSentinel,
  };
}

export function buildCancelDispatchPayload<TTimestamp>(
  input: CancelDispatchInput,
  timestampSentinel: TTimestamp,
) {
  validateNonBlankLength(input.dispatchId, 'Dispatch ID', 1, 64);

  if (
    input.currentStatus === 'cancelled' ||
    input.currentStatus === 'resolved'
  ) {
    throw new Error(
      `Cannot cancel a dispatch that is already "${input.currentStatus}".`,
    );
  }

  const cleanNotes = validateOptionalFieldLength(input.notes, 'Notes', 2000);

  return {
    status: 'cancelled' as const,
    ...(cleanNotes !== null ? { notes: cleanNotes } : {}),
    updatedAt: timestampSentinel,
  };
}

export function mapRawDispatchData(
  docId: string,
  data: Record<string, unknown>,
): OperationalDispatch {
  return {
    dispatchId:
      typeof data.dispatchId === 'string' && data.dispatchId.trim().length > 0
        ? data.dispatchId
        : docId,
    incidentId: normalizeOptionalString(data.incidentId),
    title: typeof data.title === 'string' ? data.title : '',
    departmentId: typeof data.departmentId === 'string' ? data.departmentId : '',
    assignedWorkerUid: normalizeOptionalString(data.assignedWorkerUid),
    status: normalizeDispatchStatus(data.status),
    priority: normalizeDispatchPriority(data.priority),
    location: normalizeOptionalString(data.location),
    ward: normalizeOptionalString(data.ward),
    assignedUnit: normalizeOptionalString(data.assignedUnit),
    notes: normalizeOptionalString(data.notes),
    completionNotes: normalizeOptionalString(data.completionNotes),
    completedAt: (data.completedAt as OperationalDispatch['completedAt']) ?? null,
    verificationStatus: normalizeVerificationStatus(data.verificationStatus),
    verifiedByUid: normalizeOptionalString(data.verifiedByUid),
    verifiedAt: (data.verifiedAt as OperationalDispatch['verifiedAt']) ?? null,
    createdByUid:
      typeof data.createdByUid === 'string' ? data.createdByUid : '',
    createdAt: (data.createdAt as OperationalDispatch['createdAt']) ?? null,
    updatedAt: (data.updatedAt as OperationalDispatch['updatedAt']) ?? null,
  };
}

function toTimestampMillis(
  ts: { toMillis?: () => number } | null | undefined,
): number {
  if (ts && typeof ts.toMillis === 'function') {
    return ts.toMillis();
  }
  return 0;
}

export function sortDispatchesByMostRecent(
  items: readonly OperationalDispatch[],
): OperationalDispatch[] {
  return [...items].sort((a, b) => {
    const aTime =
      toTimestampMillis(a.updatedAt) || toTimestampMillis(a.createdAt);
    const bTime =
      toTimestampMillis(b.updatedAt) || toTimestampMillis(b.createdAt);
    if (bTime !== aTime) {
      return bTime - aTime;
    }
    return a.dispatchId.localeCompare(b.dispatchId);
  });
}

export function filterAndSortActiveDepartmentWorkers(
  records: ReadonlyArray<{ docId: string; data: Record<string, unknown> }>,
  expectedDepartmentId: string,
): DepartmentFieldWorker[] {
  const cleanDeptId = expectedDepartmentId.trim();
  return records
    .filter(({ data }) => {
      return (
        data.isActive === true &&
        data.role === 'field_worker' &&
        typeof data.departmentId === 'string' &&
        data.departmentId === cleanDeptId
      );
    })
    .map(({ docId, data }) => ({
      uid: typeof data.uid === 'string' ? data.uid : docId,
      fullName: typeof data.fullName === 'string' ? data.fullName : '',
      email: typeof data.email === 'string' ? data.email : '',
      phone: typeof data.phone === 'string' ? data.phone : '',
      departmentId: cleanDeptId,
      isActive: true,
    }))
    .sort((a, b) => a.fullName.localeCompare(b.fullName));
}

export function findActiveLinkedDispatch(
  dispatches: readonly OperationalDispatch[],
  complaintId: string,
): OperationalDispatch | null {
  const cleanId = complaintId.trim();
  if (!cleanId) return null;
  return (
    dispatches.find(
      (item) => item.incidentId === cleanId && item.status !== 'cancelled',
    ) ?? null
  );
}

export function isComplaintEligibleForDispatch(status: string): boolean {
  return (
    status === 'in_review' ||
    status === 'assigned' ||
    status === 'in_progress'
  );
}

export function getComplaintResolutionStepsOnVerify(
  currentStatus: string,
): readonly ('in_progress' | 'resolved')[] | null {
  switch (currentStatus) {
    case 'assigned':
      return ['in_progress', 'resolved'];
    case 'in_progress':
      return ['resolved'];
    case 'resolved':
      return [];
    default:
      return null;
  }
}
