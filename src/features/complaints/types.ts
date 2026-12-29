import type { Timestamp } from 'firebase/firestore';

export const COMPLAINT_CATEGORIES = [
  'Roads',
  'Traffic',
  'Water Supply',
  'Waste Management',
  'Streetlights',
  'Drainage',
  'Public Safety',
  'Other',
] as const;

export type ComplaintCategory = (typeof COMPLAINT_CATEGORIES)[number];

export type ComplaintStatus =
  | 'submitted'
  | 'in_review'
  | 'assigned'
  | 'in_progress'
  | 'resolved'
  | 'rejected';

export interface CitizenComplaint {
  complaintId: string;
  citizenUid: string;
  citizenName: string;
  title: string;
  category: ComplaintCategory;
  description: string;
  location: string;
  latitude: number | null;
  longitude: number | null;
  status: ComplaintStatus;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface CreateComplaintInput {
  citizenName: string;
  title: string;
  category: ComplaintCategory;
  description: string;
  location: string;
  latitude: number | null;
  longitude: number | null;
}

export const COMPLAINT_STATUS_META: Record<
  ComplaintStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  submitted: {
    label: 'Submitted',
    badgeClass: 'border-indigo-200 bg-indigo-50 text-indigo-700',
    dotClass: 'bg-indigo-600',
  },
  in_review: {
    label: 'In Review',
    badgeClass: 'border-blue-200 bg-blue-50 text-blue-700',
    dotClass: 'bg-blue-600',
  },
  assigned: {
    label: 'Assigned',
    badgeClass: 'border-amber-200 bg-amber-50 text-amber-700',
    dotClass: 'bg-amber-500',
  },
  in_progress: {
    label: 'In Progress',
    badgeClass: 'border-orange-200 bg-orange-50 text-orange-700',
    dotClass: 'bg-orange-500',
  },
  resolved: {
    label: 'Resolved',
    badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    dotClass: 'bg-emerald-500',
  },
  rejected: {
    label: 'Rejected',
    badgeClass: 'border-rose-200 bg-rose-50 text-rose-700',
    dotClass: 'bg-rose-600',
  },
};

export const OFFICER_ALLOWED_TRANSITIONS: Record<
  ComplaintStatus,
  readonly ComplaintStatus[]
> = {
  submitted: ['in_review', 'rejected'],
  in_review: ['assigned', 'rejected'],
  assigned: ['in_progress'],
  in_progress: ['resolved'],
  resolved: [],
  rejected: [],
};

export const ALL_COMPLAINT_STATUSES: readonly ComplaintStatus[] = [
  'submitted',
  'in_review',
  'assigned',
  'in_progress',
  'resolved',
  'rejected',
];
