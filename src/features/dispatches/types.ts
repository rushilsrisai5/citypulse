import type { Timestamp } from 'firebase/firestore';

export const DISPATCH_STATUSES = [
  'pending',
  'dispatched',
  'en_route',
  'in_progress',
  'completed',
  'resolved',
  'cancelled',
] as const;

export type DispatchStatus = (typeof DISPATCH_STATUSES)[number];

export const DISPATCH_PRIORITIES = [
  'normal',
  'moderate',
  'high',
  'critical',
] as const;

export type DispatchPriority = (typeof DISPATCH_PRIORITIES)[number];

export const DISPATCH_VERIFICATION_STATUSES = [
  'pending',
  'verified',
  'rejected',
] as const;

export type DispatchVerificationStatus =
  (typeof DISPATCH_VERIFICATION_STATUSES)[number];

export type WorkerProgressStatus = 'en_route' | 'in_progress' | 'completed';

export interface OperationalDispatch {
  dispatchId: string;
  incidentId: string | null;
  title: string;
  departmentId: string;
  assignedWorkerUid: string | null;
  status: DispatchStatus;
  priority: DispatchPriority;
  location: string | null;
  ward: string | null;
  assignedUnit: string | null;
  notes: string | null;
  completionNotes: string | null;
  completedAt: Timestamp | null;
  verificationStatus: DispatchVerificationStatus | null;
  verifiedByUid: string | null;
  verifiedAt: Timestamp | null;
  createdByUid: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface DepartmentFieldWorker {
  uid: string;
  fullName: string;
  email: string;
  phone: string;
  departmentId: string;
  isActive: boolean;
}

export interface CreateDispatchInput {
  title: string;
  departmentId: string;
  priority: DispatchPriority;
  assignedWorkerUid?: string | null;
  incidentId?: string | null;
  ward?: string | null;
  location?: string | null;
  assignedUnit?: string | null;
  notes?: string | null;
}

export interface AssignDispatchWorkerInput {
  dispatchId: string;
  currentStatus: DispatchStatus;
  assignedWorkerUid: string;
  assignedUnit?: string | null;
}

export interface UpdateWorkerProgressInput {
  dispatchId: string;
  currentStatus: DispatchStatus;
  nextStatus?: 'en_route' | 'in_progress';
  notes?: string | null;
}

export interface SubmitDispatchCompletionInput {
  dispatchId: string;
  currentStatus: DispatchStatus;
  completionNotes: string;
  notes?: string | null;
}

export interface VerifyDispatchCompletionInput {
  dispatchId: string;
  currentStatus: DispatchStatus;
  decision: 'verified' | 'rejected';
  notes?: string | null;
}

export interface CancelDispatchInput {
  dispatchId: string;
  currentStatus: DispatchStatus;
  notes?: string | null;
}

export const WORKER_ALLOWED_TRANSITIONS: Record<
  DispatchStatus,
  readonly WorkerProgressStatus[]
> = {
  pending: [],
  dispatched: ['en_route'],
  en_route: ['in_progress'],
  in_progress: ['completed'],
  completed: [],
  resolved: [],
  cancelled: [],
};

export const DISPATCH_STATUS_META: Record<
  DispatchStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  pending: {
    label: 'Pending Assignment',
    badgeClass: 'border-slate-200 bg-slate-50 text-slate-700',
    dotClass: 'bg-slate-500',
  },
  dispatched: {
    label: 'Dispatched',
    badgeClass: 'border-indigo-200 bg-indigo-50 text-indigo-700',
    dotClass: 'bg-indigo-600',
  },
  en_route: {
    label: 'En Route',
    badgeClass: 'border-blue-200 bg-blue-50 text-blue-700',
    dotClass: 'bg-blue-600',
  },
  in_progress: {
    label: 'In Progress',
    badgeClass: 'border-amber-200 bg-amber-50 text-amber-800',
    dotClass: 'bg-amber-500',
  },
  completed: {
    label: 'Awaiting Verification',
    badgeClass: 'border-teal-200 bg-teal-50 text-teal-800',
    dotClass: 'bg-teal-600',
  },
  resolved: {
    label: 'Verified & Resolved',
    badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    dotClass: 'bg-emerald-600',
  },
  cancelled: {
    label: 'Cancelled',
    badgeClass: 'border-rose-200 bg-rose-50 text-rose-700',
    dotClass: 'bg-rose-600',
  },
};

export const DISPATCH_PRIORITY_META: Record<
  DispatchPriority,
  { label: string; badgeClass: string }
> = {
  normal: {
    label: 'Normal',
    badgeClass: 'border-slate-200 bg-slate-50 text-slate-700',
  },
  moderate: {
    label: 'Moderate',
    badgeClass: 'border-amber-200 bg-amber-50 text-amber-800',
  },
  high: {
    label: 'High',
    badgeClass: 'border-orange-200 bg-orange-50 text-orange-800',
  },
  critical: {
    label: 'Critical',
    badgeClass: 'border-rose-200 bg-rose-50 text-rose-800',
  },
};

export const DISPATCH_VERIFICATION_META: Record<
  DispatchVerificationStatus,
  { label: string; badgeClass: string }
> = {
  pending: {
    label: 'Pending Review',
    badgeClass: 'border-slate-200 bg-slate-50 text-slate-700',
  },
  verified: {
    label: 'Verified',
    badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  },
  rejected: {
    label: 'Rework Requested',
    badgeClass: 'border-rose-200 bg-rose-50 text-rose-700',
  },
};
