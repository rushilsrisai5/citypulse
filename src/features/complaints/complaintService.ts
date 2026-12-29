import { FirebaseError } from 'firebase/app';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type QuerySnapshot,
  type DocumentData,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db } from '../../services/firebase';
import {
  COMPLAINT_CATEGORIES,
  type CitizenComplaint,
  type ComplaintCategory,
  type ComplaintStatus,
  type CreateComplaintInput,
} from './types';

const COMPLAINTS_COLLECTION = 'complaints';

const VALID_STATUSES: readonly ComplaintStatus[] = [
  'submitted',
  'in_review',
  'assigned',
  'in_progress',
  'resolved',
  'rejected',
];

function normalizeCategory(value: unknown): ComplaintCategory {
  if (
    typeof value === 'string' &&
    (COMPLAINT_CATEGORIES as readonly string[]).includes(value)
  ) {
    return value as ComplaintCategory;
  }
  return 'Other';
}

function normalizeStatus(value: unknown): ComplaintStatus {
  if (
    typeof value === 'string' &&
    (VALID_STATUSES as readonly string[]).includes(value)
  ) {
    return value as ComplaintStatus;
  }
  return 'submitted';
}

function resolveCitizenDisplayName(
  preferredName: string,
  fallbackEmail: string | null,
): string {
  // Preserve verified profile fullName verbatim so it matches Firestore rules
  // anti-spoofing check (`citizenName == /users/{uid}.fullName`).
  if (preferredName.trim().length >= 2 && preferredName.length <= 120) {
    return preferredName;
  }
  const cleaned = preferredName.trim();
  if (cleaned.length >= 2) {
    return cleaned.slice(0, 120);
  }
  const emailPrefix = (fallbackEmail?.split('@')[0] ?? '').trim();
  if (emailPrefix.length >= 2) {
    return emailPrefix.slice(0, 120);
  }
  return 'CityPulse Citizen';
}

export function getComplaintErrorMessage(error: unknown): string {
  if (error instanceof FirebaseError) {
    switch (error.code) {
      case 'permission-denied':
        return 'Firestore denied permission for this complaint operation. Ensure your account is active and the latest Firestore security rules are published.';
      case 'unavailable':
        return 'Firestore service is temporarily unavailable. Check your connection and retry.';
      default:
        return error.message || 'Unable to process complaint request.';
    }
  }
  if (error instanceof Error) {
    return error.message;
  }
  return 'An unexpected error occurred while processing your complaint.';
}

export async function submitCitizenComplaint(
  input: CreateComplaintInput,
): Promise<string> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('You must be signed in to submit a complaint.');
  }

  const complaintRef = doc(collection(db, COMPLAINTS_COLLECTION));
  const safeName = resolveCitizenDisplayName(
    input.citizenName || currentUser.displayName || '',
    currentUser.email,
  );

  await setDoc(complaintRef, {
    complaintId: complaintRef.id,
    citizenUid: currentUser.uid,
    citizenName: safeName,
    title: input.title.trim(),
    category: input.category,
    description: input.description.trim(),
    location: input.location.trim(),
    latitude: input.latitude,
    longitude: input.longitude,
    status: 'submitted',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  return complaintRef.id;
}

function mapComplaintSnapshot(
  snapshot: QuerySnapshot<DocumentData>,
  fallbackUid = '',
): CitizenComplaint[] {
  const items: CitizenComplaint[] = snapshot.docs.map((docSnap) => {
    const data = docSnap.data();
    return {
      complaintId:
        typeof data.complaintId === 'string' ? data.complaintId : docSnap.id,
      citizenUid:
        typeof data.citizenUid === 'string' ? data.citizenUid : fallbackUid,
      citizenName: typeof data.citizenName === 'string' ? data.citizenName : '',
      title: typeof data.title === 'string' ? data.title : '',
      category: normalizeCategory(data.category),
      description: typeof data.description === 'string' ? data.description : '',
      location: typeof data.location === 'string' ? data.location : '',
      latitude:
        typeof data.latitude === 'number' && Number.isFinite(data.latitude)
          ? data.latitude
          : null,
      longitude:
        typeof data.longitude === 'number' && Number.isFinite(data.longitude)
          ? data.longitude
          : null,
      status: normalizeStatus(data.status),
      createdAt: data.createdAt ?? null,
      updatedAt: data.updatedAt ?? null,
    };
  });

  items.sort((a, b) => {
    const aTime = a.createdAt ? a.createdAt.toMillis() : Date.now();
    const bTime = b.createdAt ? b.createdAt.toMillis() : Date.now();
    return bTime - aTime;
  });

  return items;
}

export function subscribeToCitizenComplaints(
  citizenUid: string,
  onData: (complaints: CitizenComplaint[], lastUpdatedIso: string) => void,
  onError: (message: string) => void,
): Unsubscribe {
  const complaintsQuery = query(
    collection(db, COMPLAINTS_COLLECTION),
    where('citizenUid', '==', citizenUid),
  );

  return onSnapshot(
    complaintsQuery,
    (snapshot) => {
      onData(
        mapComplaintSnapshot(snapshot, citizenUid),
        new Date().toISOString(),
      );
    },
    (error) => {
      onError(getComplaintErrorMessage(error));
    },
  );
}

export function subscribeToAllComplaints(
  onData: (complaints: CitizenComplaint[], lastUpdatedIso: string) => void,
  onError: (message: string) => void,
): Unsubscribe {
  const complaintsQuery = query(collection(db, COMPLAINTS_COLLECTION));

  return onSnapshot(
    complaintsQuery,
    (snapshot) => {
      onData(mapComplaintSnapshot(snapshot), new Date().toISOString());
    },
    (error) => {
      onError(getComplaintErrorMessage(error));
    },
  );
}

export async function updateComplaintStatus(
  complaintId: string,
  nextStatus: ComplaintStatus,
): Promise<void> {
  await updateDoc(doc(db, COMPLAINTS_COLLECTION, complaintId), {
    status: nextStatus,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteCitizenComplaint(
  complaintId: string,
): Promise<void> {
  await deleteDoc(doc(db, COMPLAINTS_COLLECTION, complaintId));
}
