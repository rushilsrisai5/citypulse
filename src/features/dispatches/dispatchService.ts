import { FirebaseError } from 'firebase/app';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type DocumentData,
  type QuerySnapshot,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db } from '../../services/firebase';
import {
  buildCancelDispatchPayload,
  buildCreateDispatchPayload,
  buildDispatchCompletionPayload,
  buildVerifyDispatchPayload,
  buildWorkerProgressPayload,
  filterAndSortActiveDepartmentWorkers,
  mapRawDispatchData,
  sortDispatchesByMostRecent,
} from './dispatchUtils.ts';
import type {
  AssignDispatchWorkerInput,
  CancelDispatchInput,
  CreateDispatchInput,
  DepartmentFieldWorker,
  OperationalDispatch,
  SubmitDispatchCompletionInput,
  UpdateWorkerProgressInput,
  VerifyDispatchCompletionInput,
} from './types.ts';

const DISPATCHES_COLLECTION = 'operational_dispatches';
const USERS_COLLECTION = 'users';
const DEPARTMENTS_COLLECTION = 'departments';

export interface ActiveDepartmentSummary {
  departmentId: string;
  name: string;
  code: string;
}

export async function listActiveDepartments(): Promise<
  ActiveDepartmentSummary[]
> {
  const deptQuery = query(
    collection(db, DEPARTMENTS_COLLECTION),
    where('isActive', '==', true),
  );
  const snapshot = await getDocs(deptQuery);
  return snapshot.docs
    .map((docSnap) => {
      const data = docSnap.data();
      return {
        departmentId:
          typeof data.departmentId === 'string' ? data.departmentId : docSnap.id,
        name: typeof data.name === 'string' ? data.name : docSnap.id,
        code: typeof data.code === 'string' ? data.code : '',
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function getDispatchErrorMessage(error: unknown): string {
  if (error instanceof FirebaseError) {
    switch (error.code) {
      case 'permission-denied':
        return 'Firestore denied permission for this dispatch operation. Confirm your account is active, belongs to the matching department, and has the required signed role claim.';
      case 'unauthenticated':
        return 'Your authentication session is missing or expired. Sign in again to continue.';
      case 'not-found':
        return 'The requested dispatch or worker record could not be found in Firestore.';
      case 'failed-precondition':
        return 'This dispatch operation failed a Firestore precondition check.';
      case 'unavailable':
        return 'Firestore is temporarily unavailable. Check your network connection and retry.';
      default:
        return error.message || 'Unable to process dispatch request.';
    }
  }
  if (error instanceof Error) {
    return error.message;
  }
  return 'An unexpected error occurred while processing the dispatch operation.';
}

function mapDispatchSnapshot(
  snapshot: QuerySnapshot<DocumentData>,
): OperationalDispatch[] {
  const mapped = snapshot.docs.map((docSnap) =>
    mapRawDispatchData(docSnap.id, docSnap.data()),
  );
  return sortDispatchesByMostRecent(mapped);
}

async function assertValidActiveDepartmentWorker(
  workerUid: string,
  expectedDepartmentId: string,
): Promise<void> {
  const cleanWorkerUid = workerUid.trim();
  const cleanDeptId = expectedDepartmentId.trim();

  const workerSnap = await getDoc(doc(db, USERS_COLLECTION, cleanWorkerUid));
  if (!workerSnap.exists()) {
    throw new Error(
      `Assigned worker "${cleanWorkerUid}" does not have a Firestore user profile.`,
    );
  }

  const workerData = workerSnap.data();
  if (workerData.isActive !== true) {
    throw new Error('Assigned field worker account is inactive.');
  }
  if (workerData.role !== 'field_worker') {
    throw new Error('Selected user does not hold the field_worker role.');
  }
  if (workerData.departmentId !== cleanDeptId) {
    throw new Error(
      `Assigned worker belongs to department "${String(workerData.departmentId)}" rather than "${cleanDeptId}".`,
    );
  }
}

export async function listDepartmentFieldWorkers(
  departmentId: string,
): Promise<DepartmentFieldWorker[]> {
  const cleanDeptId = departmentId.trim();
  if (!cleanDeptId) {
    throw new Error('A valid departmentId is required to list field workers.');
  }

  // Single-field departmentId query complies with /users allow list without requiring composite indexes.
  const usersQuery = query(
    collection(db, USERS_COLLECTION),
    where('departmentId', '==', cleanDeptId),
  );
  const snapshot = await getDocs(usersQuery);

  return filterAndSortActiveDepartmentWorkers(
    snapshot.docs.map((docSnap) => ({
      docId: docSnap.id,
      data: docSnap.data(),
    })),
    cleanDeptId,
  );
}

export function subscribeToDepartmentFieldWorkers(
  departmentId: string,
  onData: (workers: DepartmentFieldWorker[], lastUpdatedIso: string) => void,
  onError: (message: string) => void,
): Unsubscribe {
  const cleanDeptId = departmentId.trim();
  if (!cleanDeptId) {
    onError('A valid departmentId is required to load department field workers.');
    return () => undefined;
  }

  const usersQuery = query(
    collection(db, USERS_COLLECTION),
    where('departmentId', '==', cleanDeptId),
  );

  return onSnapshot(
    usersQuery,
    (snapshot) => {
      const workers = filterAndSortActiveDepartmentWorkers(
        snapshot.docs.map((docSnap) => ({
          docId: docSnap.id,
          data: docSnap.data(),
        })),
        cleanDeptId,
      );
      onData(workers, new Date().toISOString());
    },
    (error) => {
      onError(getDispatchErrorMessage(error));
    },
  );
}

export function subscribeToDepartmentDispatches(
  departmentId: string,
  onData: (dispatches: OperationalDispatch[], lastUpdatedIso: string) => void,
  onError: (message: string) => void,
): Unsubscribe {
  const cleanDeptId = departmentId.trim();
  if (!cleanDeptId) {
    onError('A valid departmentId claim is required to view department dispatches.');
    return () => undefined;
  }

  const dispatchesQuery = query(
    collection(db, DISPATCHES_COLLECTION),
    where('departmentId', '==', cleanDeptId),
  );

  return onSnapshot(
    dispatchesQuery,
    (snapshot) => {
      onData(mapDispatchSnapshot(snapshot), new Date().toISOString());
    },
    (error) => {
      onError(getDispatchErrorMessage(error));
    },
  );
}

export function subscribeToAllDispatches(
  onData: (dispatches: OperationalDispatch[], lastUpdatedIso: string) => void,
  onError: (message: string) => void,
): Unsubscribe {
  const dispatchesQuery = query(collection(db, DISPATCHES_COLLECTION));

  return onSnapshot(
    dispatchesQuery,
    (snapshot) => {
      onData(mapDispatchSnapshot(snapshot), new Date().toISOString());
    },
    (error) => {
      onError(getDispatchErrorMessage(error));
    },
  );
}

export function subscribeToWorkerDispatches(
  departmentId: string,
  workerUid: string,
  onData: (dispatches: OperationalDispatch[], lastUpdatedIso: string) => void,
  onError: (message: string) => void,
): Unsubscribe {
  const cleanDeptId = departmentId.trim();
  const cleanWorkerUid = workerUid.trim();
  if (!cleanDeptId || !cleanWorkerUid) {
    onError(
      'Both a valid departmentId claim and authenticated worker UID are required.',
    );
    return () => undefined;
  }

  // Matches firestore.rules allow list requirement (departmentId + assignedWorkerUid equality without orderBy).
  const workerQuery = query(
    collection(db, DISPATCHES_COLLECTION),
    where('departmentId', '==', cleanDeptId),
    where('assignedWorkerUid', '==', cleanWorkerUid),
  );

  return onSnapshot(
    workerQuery,
    (snapshot) => {
      onData(mapDispatchSnapshot(snapshot), new Date().toISOString());
    },
    (error) => {
      onError(getDispatchErrorMessage(error));
    },
  );
}

export async function createOperationalDispatch(
  input: CreateDispatchInput,
): Promise<string> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('You must be signed in to create a dispatch.');
  }

  const dispatchRef = doc(collection(db, DISPATCHES_COLLECTION));
  const payload = buildCreateDispatchPayload(
    input,
    dispatchRef.id,
    currentUser.uid,
    serverTimestamp(),
  );

  if (payload.assignedWorkerUid) {
    await assertValidActiveDepartmentWorker(
      payload.assignedWorkerUid,
      payload.departmentId,
    );
  }

  await setDoc(dispatchRef, payload);
  return dispatchRef.id;
}

export async function assignDispatchWorker(
  input: AssignDispatchWorkerInput,
  departmentId: string,
): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('You must be signed in to assign a field worker.');
  }

  const cleanDispatchId = input.dispatchId.trim();
  const cleanWorkerUid = input.assignedWorkerUid.trim();
  if (!cleanDispatchId || !cleanWorkerUid) {
    throw new Error('Dispatch ID and assigned worker UID are required.');
  }

  if (
    input.currentStatus === 'completed' ||
    input.currentStatus === 'resolved' ||
    input.currentStatus === 'cancelled'
  ) {
    throw new Error(
      `Cannot reassign a dispatch with status "${input.currentStatus}".`,
    );
  }

  await assertValidActiveDepartmentWorker(cleanWorkerUid, departmentId);

  const cleanUnit =
    typeof input.assignedUnit === 'string' && input.assignedUnit.trim().length > 0
      ? input.assignedUnit.trim().slice(0, 80)
      : undefined;

  await updateDoc(doc(db, DISPATCHES_COLLECTION, cleanDispatchId), {
    assignedWorkerUid: cleanWorkerUid,
    ...(input.currentStatus === 'pending' ? { status: 'dispatched' } : {}),
    ...(cleanUnit !== undefined ? { assignedUnit: cleanUnit } : {}),
    updatedAt: serverTimestamp(),
  });
}

export async function updateWorkerDispatchProgress(
  input: UpdateWorkerProgressInput,
): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('You must be signed in to update dispatch progress.');
  }

  const payload = buildWorkerProgressPayload(input, serverTimestamp());
  await updateDoc(
    doc(db, DISPATCHES_COLLECTION, input.dispatchId.trim()),
    payload,
  );
}

export async function submitDispatchCompletion(
  input: SubmitDispatchCompletionInput,
): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('You must be signed in to submit task completion.');
  }

  const payload = buildDispatchCompletionPayload(input, serverTimestamp());
  await updateDoc(
    doc(db, DISPATCHES_COLLECTION, input.dispatchId.trim()),
    payload,
  );
}

export async function verifyDispatchCompletion(
  input: VerifyDispatchCompletionInput,
): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('You must be signed in to verify dispatch completion.');
  }

  const payload = buildVerifyDispatchPayload(
    input,
    currentUser.uid,
    serverTimestamp(),
  );
  await updateDoc(
    doc(db, DISPATCHES_COLLECTION, input.dispatchId.trim()),
    payload,
  );
}

export async function cancelOperationalDispatch(
  input: CancelDispatchInput,
): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('You must be signed in to cancel a dispatch.');
  }

  const payload = buildCancelDispatchPayload(input, serverTimestamp());
  await updateDoc(
    doc(db, DISPATCHES_COLLECTION, input.dispatchId.trim()),
    payload,
  );
}
