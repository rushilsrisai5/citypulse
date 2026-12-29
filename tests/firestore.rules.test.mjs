import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, beforeEach, describe, it } from 'node:test';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';

const PROJECT_ID = 'citypulse-vijayawada';
const RULES_PATH = path.resolve(process.cwd(), 'firestore.rules');

let testEnv;

function validUserPayload(uid, email, overrides = {}) {
  return {
    uid,
    fullName: 'Srinivas Rao',
    email,
    phone: '+91 9876543210',
    role: 'citizen',
    departmentId: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    isActive: true,
    ...overrides,
  };
}

async function seedUser(uid, email, role, departmentId = null, isActive = true) {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const adminDb = context.firestore();
    await setDoc(doc(adminDb, 'users', uid), {
      uid,
      fullName: `Test ${uid}`,
      email,
      phone: '+91 9876543210',
      role,
      departmentId,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
      isActive,
    });
  });
}

describe('CityPulse firestore.rules security suite', () => {
  before(async () => {
    const rules = fs.readFileSync(RULES_PATH, 'utf8');
    testEnv = await initializeTestEnvironment({
      projectId: PROJECT_ID,
      firestore: {
        rules,
        host: '127.0.0.1',
        port: 8080,
      },
    });
  });

  beforeEach(async () => {
    await testEnv.clearFirestore();
  });

  after(async () => {
    if (testEnv) {
      await testEnv.cleanup();
    }
  });

  describe('1. Citizen self-registration', () => {
    it('allows a citizen to create their own 9-field profile matching auth token', async () => {
      const ctx = testEnv.authenticatedContext('citizen-1', {
        email: 'citizen1@example.com',
      });
      const db = ctx.firestore();

      await assertSucceeds(
        setDoc(
          doc(db, 'users', 'citizen-1'),
          validUserPayload('citizen-1', 'citizen1@example.com'),
        ),
      );
    });

    it('rejects citizen registration when Firebase Auth token email does not match profile email', async () => {
      const ctx = testEnv.authenticatedContext('citizen-mismatch', {
        email: 'real-user@example.com',
      });
      const db = ctx.firestore();

      await assertFails(
        setDoc(
          doc(db, 'users', 'citizen-mismatch'),
          validUserPayload('citizen-mismatch', 'spoofed@example.com'),
        ),
      );
    });

    it('rejects citizen registration when Firebase Auth token has no email claim or has a null or empty email claim', async () => {
      const noEmailDb = testEnv
        .authenticatedContext('citizen-no-email', {})
        .firestore();

      await assertFails(
        setDoc(
          doc(noEmailDb, 'users', 'citizen-no-email'),
          validUserPayload('citizen-no-email', 'noemail@example.com'),
        ),
      );

      const emptyEmailDb = testEnv
        .authenticatedContext('citizen-empty-email', { email: '' })
        .firestore();

      await assertFails(
        setDoc(
          doc(emptyEmailDb, 'users', 'citizen-empty-email'),
          validUserPayload('citizen-empty-email', 'emptyemail@example.com'),
        ),
      );

      const nullEmailDb = testEnv
        .authenticatedContext('citizen-null-email', { email: null })
        .firestore();

      await assertFails(
        setDoc(
          doc(nullEmailDb, 'users', 'citizen-null-email'),
          validUserPayload('citizen-null-email', 'nullemail@example.com'),
        ),
      );
    });

    it('rejects citizen profile creation with missing or extra fields', async () => {
      const ctx = testEnv.authenticatedContext('citizen-2', {
        email: 'citizen2@example.com',
      });
      const db = ctx.firestore();

      await assertFails(
        setDoc(
          doc(db, 'users', 'citizen-2'),
          validUserPayload('citizen-2', 'citizen2@example.com', {
            extraField: 'not-allowed',
          }),
        ),
      );
    });

    it('rejects creating a user document for another UID', async () => {
      const ctx = testEnv.authenticatedContext('citizen-1', {
        email: 'citizen1@example.com',
      });
      const db = ctx.firestore();

      await assertFails(
        setDoc(
          doc(db, 'users', 'citizen-99'),
          validUserPayload('citizen-99', 'citizen1@example.com'),
        ),
      );
    });
  });

  describe('2. Citizen role escalation & immutable self-update protections', () => {
    it('blocks self-registration with privileged role, departmentId, or isActive=false', async () => {
      const ctx = testEnv.authenticatedContext('attacker-1', {
        email: 'attacker@example.com',
      });
      const db = ctx.firestore();

      for (const badRole of ['field_worker', 'department_officer', 'super_admin']) {
        await assertFails(
          setDoc(
            doc(db, 'users', 'attacker-1'),
            validUserPayload('attacker-1', 'attacker@example.com', {
              role: badRole,
            }),
          ),
        );
      }

      await assertFails(
        setDoc(
          doc(db, 'users', 'attacker-1'),
          validUserPayload('attacker-1', 'attacker@example.com', {
            departmentId: 'traffic',
          }),
        ),
      );

      await assertFails(
        setDoc(
          doc(db, 'users', 'attacker-1'),
          validUserPayload('attacker-1', 'attacker@example.com', {
            isActive: false,
          }),
        ),
      );
    });

    it('blocks a user from updating their own role, departmentId, or isActive, while allowing active users to update fullName/phone', async () => {
      await seedUser('citizen-1', 'citizen1@example.com', 'citizen', null, true);

      const ctx = testEnv.authenticatedContext('citizen-1', {
        email: 'citizen1@example.com',
      });
      const db = ctx.firestore();
      const ref = doc(db, 'users', 'citizen-1');

      await assertFails(
        updateDoc(ref, { role: 'super_admin', updatedAt: serverTimestamp() }),
      );
      await assertFails(
        updateDoc(ref, { departmentId: 'water', updatedAt: serverTimestamp() }),
      );
      await assertFails(
        updateDoc(ref, { isActive: false, updatedAt: serverTimestamp() }),
      );
      await assertFails(deleteDoc(ref));

      await assertSucceeds(
        updateDoc(ref, {
          fullName: 'Updated Citizen Name',
          phone: '+91 9123456789',
          updatedAt: serverTimestamp(),
        }),
      );
    });
  });

  describe('3. Unauthorized & deactivated user access', () => {
    it('blocks unauthenticated reads and writes across all collections', async () => {
      const db = testEnv.unauthenticatedContext().firestore();

      await assertFails(getDoc(doc(db, 'users', 'citizen-1')));
      await assertFails(getDocs(collection(db, 'users')));
      await assertFails(getDoc(doc(db, 'departments', 'traffic')));
      await assertFails(getDoc(doc(db, 'operational_dispatches', 'disp-1')));
      await assertFails(getDoc(doc(db, 'officer_reports', 'rep-1')));
      await assertFails(getDoc(doc(db, 'admin_audit', 'audit-1')));
      await assertFails(getDoc(doc(db, 'unknown_collection', 'doc-1')));
    });

    it('blocks active citizens from reading other profiles, listing users, or reading staff collections', async () => {
      await seedUser('citizen-1', 'citizen1@example.com', 'citizen', null, true);
      await seedUser('citizen-2', 'other@example.com', 'citizen', null, true);

      const db = testEnv
        .authenticatedContext('citizen-1', { email: 'citizen1@example.com' })
        .firestore();

      await assertFails(getDoc(doc(db, 'users', 'citizen-2')));
      await assertFails(getDocs(collection(db, 'users')));
      await assertFails(getDoc(doc(db, 'operational_dispatches', 'disp-1')));
      await assertFails(getDoc(doc(db, 'officer_reports', 'rep-1')));
      await assertFails(getDoc(doc(db, 'admin_audit', 'audit-1')));
    });

    it('blocks deactivated accounts (including super_admin claims) from direct Firestore reads and writes', async () => {
      await seedUser(
        'deactivated-admin',
        'inactive.admin@vijayawada.gov.in',
        'super_admin',
        null,
        false,
      );
      await seedUser(
        'deactivated-worker',
        'inactive.worker@vijayawada.gov.in',
        'field_worker',
        'traffic',
        false,
      );

      await testEnv.withSecurityRulesDisabled(async (context) => {
        const adminDb = context.firestore();
        await setDoc(doc(adminDb, 'departments', 'traffic'), {
          departmentId: 'traffic',
          name: 'Traffic & Mobility',
          code: 'TRF',
          isActive: true,
          createdAt: Timestamp.now(),
          updatedAt: Timestamp.now(),
        });
        await setDoc(doc(adminDb, 'operational_dispatches', 'disp-deact'), {
          dispatchId: 'disp-deact',
          title: 'Inactive worker task',
          departmentId: 'traffic',
          status: 'dispatched',
          priority: 'normal',
          createdByUid: 'officer-traffic',
          createdAt: Timestamp.now(),
          updatedAt: Timestamp.now(),
          assignedWorkerUid: 'deactivated-worker',
        });
      });

      const adminDb = testEnv
        .authenticatedContext('deactivated-admin', {
          email: 'inactive.admin@vijayawada.gov.in',
          role: 'super_admin',
        })
        .firestore();

      await assertFails(getDoc(doc(adminDb, 'departments', 'traffic')));
      await assertFails(getDoc(doc(adminDb, 'users', 'deactivated-worker')));
      await assertFails(getDocs(collection(adminDb, 'users')));
      await assertFails(getDoc(doc(adminDb, 'admin_audit', 'audit-1')));
      await assertFails(
        updateDoc(doc(adminDb, 'users', 'deactivated-admin'), {
          fullName: 'Attempted Self Edit',
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(
        setDoc(doc(adminDb, 'departments', 'water'), {
          departmentId: 'water',
          name: 'Water Works',
          code: 'WTR',
          isActive: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );

      const workerDb = testEnv
        .authenticatedContext('deactivated-worker', {
          email: 'inactive.worker@vijayawada.gov.in',
          role: 'field_worker',
          departmentId: 'traffic',
        })
        .firestore();

      await assertFails(
        getDoc(doc(workerDb, 'operational_dispatches', 'disp-deact')),
      );
      await assertFails(
        updateDoc(doc(workerDb, 'operational_dispatches', 'disp-deact'), {
          status: 'in_progress',
          updatedAt: serverTimestamp(),
        }),
      );
    });
  });

  describe('4. Field worker department & assigned-task isolation', () => {
    it('enforces strict forward-only field_worker progress transitions, completion submission without verification forgery, and task/department isolation', async () => {
      await seedUser(
        'worker-1',
        'worker1@vijayawada.gov.in',
        'field_worker',
        'traffic',
        true,
      );

      await testEnv.withSecurityRulesDisabled(async (context) => {
        const adminDb = context.firestore();
        await setDoc(doc(adminDb, 'operational_dispatches', 'disp-assigned'), {
          dispatchId: 'disp-assigned',
          title: 'Benz Circle signal controller check',
          departmentId: 'traffic',
          status: 'dispatched',
          priority: 'high',
          createdByUid: 'officer-traffic',
          createdAt: Timestamp.now(),
          updatedAt: Timestamp.now(),
          ward: 'Ward 24',
          assignedWorkerUid: 'worker-1',
        });
        await setDoc(doc(adminDb, 'operational_dispatches', 'disp-other-worker'), {
          dispatchId: 'disp-other-worker',
          title: 'MG Road junction check',
          departmentId: 'traffic',
          status: 'dispatched',
          priority: 'moderate',
          createdByUid: 'officer-traffic',
          createdAt: Timestamp.now(),
          updatedAt: Timestamp.now(),
          assignedWorkerUid: 'worker-2',
        });
        await setDoc(doc(adminDb, 'operational_dispatches', 'disp-water'), {
          dispatchId: 'disp-water',
          title: 'Prakasam Barrage valve check',
          departmentId: 'water',
          status: 'dispatched',
          priority: 'high',
          createdByUid: 'officer-water',
          createdAt: Timestamp.now(),
          updatedAt: Timestamp.now(),
          assignedWorkerUid: 'worker-1',
        });
        await setDoc(doc(adminDb, 'operational_dispatches', 'disp-cancelled'), {
          dispatchId: 'disp-cancelled',
          title: 'Cancelled task',
          departmentId: 'traffic',
          status: 'cancelled',
          priority: 'normal',
          createdByUid: 'officer-traffic',
          createdAt: Timestamp.now(),
          updatedAt: Timestamp.now(),
          assignedWorkerUid: 'worker-1',
        });
        await setDoc(doc(adminDb, 'operational_dispatches', 'disp-resolved'), {
          dispatchId: 'disp-resolved',
          title: 'Already resolved task',
          departmentId: 'traffic',
          status: 'resolved',
          priority: 'normal',
          createdByUid: 'officer-traffic',
          createdAt: Timestamp.now(),
          updatedAt: Timestamp.now(),
          assignedWorkerUid: 'worker-1',
        });
      });

      const db = testEnv
        .authenticatedContext('worker-1', {
          email: 'worker1@vijayawada.gov.in',
          role: 'field_worker',
          departmentId: 'traffic',
        })
        .firestore();

      const assignedRef = doc(db, 'operational_dispatches', 'disp-assigned');
      const snap = await assertSucceeds(getDoc(assignedRef));
      assert.equal(snap.exists(), true);

      const workerListSnap = await assertSucceeds(
        getDocs(
          query(
            collection(db, 'operational_dispatches'),
            where('departmentId', '==', 'traffic'),
            where('assignedWorkerUid', '==', 'worker-1'),
          ),
        ),
      );
      assert.deepEqual(
        workerListSnap.docs.map((d) => d.id).sort(),
        ['disp-assigned', 'disp-cancelled', 'disp-resolved'],
      );

      // Blocked: worker listing another worker's dispatches or unfiltered dispatches
      await assertFails(
        getDocs(
          query(
            collection(db, 'operational_dispatches'),
            where('departmentId', '==', 'traffic'),
            where('assignedWorkerUid', '==', 'worker-2'),
          ),
        ),
      );
      await assertFails(getDocs(collection(db, 'operational_dispatches')));

      // Blocked from 'dispatched': skipping straight to in_progress, completed, resolved, or notes-only before en_route
      await assertFails(
        updateDoc(assignedRef, {
          status: 'in_progress',
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(
        updateDoc(assignedRef, {
          status: 'completed',
          completionNotes: 'Skipped ahead to completion.',
          completedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(
        updateDoc(assignedRef, {
          status: 'resolved',
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(
        updateDoc(assignedRef, {
          departmentId: 'water',
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(
        updateDoc(assignedRef, {
          assignedWorkerUid: 'worker-2',
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(
        updateDoc(assignedRef, {
          priority: 'critical',
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(
        updateDoc(assignedRef, {
          status: 'cancelled',
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(
        updateDoc(assignedRef, {
          notes: 'Notes before starting route.',
          updatedAt: serverTimestamp(),
        }),
      );

      // Allowed Stage 1: dispatched -> en_route
      await assertSucceeds(
        updateDoc(assignedRef, {
          status: 'en_route',
          notes: 'Departed depot toward Benz Circle.',
          updatedAt: serverTimestamp(),
        }),
      );

      // Blocked from 'en_route': reversing to dispatched or skipping to completed
      await assertFails(
        updateDoc(assignedRef, {
          status: 'dispatched',
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(
        updateDoc(assignedRef, {
          status: 'completed',
          completionNotes: 'Attempted skip from en_route.',
          completedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );

      // Allowed Stage 2: en_route -> in_progress
      await assertSucceeds(
        updateDoc(assignedRef, {
          status: 'in_progress',
          notes: 'Signal cabinet reset underway.',
          updatedAt: serverTimestamp(),
        }),
      );

      // Allowed: notes-only update while active in_progress
      await assertSucceeds(
        updateDoc(assignedRef, {
          notes: 'Replaced faulty relay module.',
          updatedAt: serverTimestamp(),
        }),
      );

      // Blocked from 'in_progress': reversing to en_route, skipping to resolved, short/missing completionNotes, missing/invalid completedAt, or setting officer verification fields
      await assertFails(
        updateDoc(assignedRef, {
          status: 'en_route',
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(
        updateDoc(assignedRef, {
          status: 'resolved',
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(
        updateDoc(assignedRef, {
          departmentId: 'water',
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(
        updateDoc(assignedRef, {
          assignedWorkerUid: 'worker-2',
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(
        updateDoc(assignedRef, {
          priority: 'critical',
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(
        updateDoc(assignedRef, {
          status: 'cancelled',
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(
        updateDoc(assignedRef, {
          status: 'completed',
          completedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(
        updateDoc(assignedRef, {
          status: 'completed',
          completionNotes: 'ok',
          completedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(
        updateDoc(assignedRef, {
          status: 'completed',
          completionNotes: 'Signal controller tested and restored.',
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(
        updateDoc(assignedRef, {
          status: 'completed',
          completionNotes: 'Signal controller tested and restored.',
          completedAt: Timestamp.now(),
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(
        updateDoc(assignedRef, {
          status: 'completed',
          completionNotes: 'Signal controller tested and restored.',
          completedAt: serverTimestamp(),
          verificationStatus: 'verified',
          verifiedByUid: 'worker-1',
          verifiedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );

      // Allowed Stage 3: in_progress -> completed with completionNotes + server timestamp
      await assertSucceeds(
        updateDoc(assignedRef, {
          status: 'completed',
          completionNotes: 'Signal controller reset and all 4 approaches verified stable.',
          completedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );

      // Blocked once 'completed': modifying notes, completionNotes, or reversing status
      await assertFails(
        updateDoc(assignedRef, {
          notes: 'Post-completion tamper attempt.',
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(
        updateDoc(assignedRef, {
          status: 'in_progress',
          updatedAt: serverTimestamp(),
        }),
      );

      // Blocked: updating another worker's dispatch or another department's dispatch
      await assertFails(
        updateDoc(doc(db, 'operational_dispatches', 'disp-other-worker'), {
          status: 'en_route',
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(
        updateDoc(doc(db, 'operational_dispatches', 'disp-water'), {
          status: 'en_route',
          updatedAt: serverTimestamp(),
        }),
      );

      // Blocked: updating cancelled or already resolved dispatches
      await assertFails(
        updateDoc(doc(db, 'operational_dispatches', 'disp-cancelled'), {
          status: 'en_route',
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(
        updateDoc(doc(db, 'operational_dispatches', 'disp-resolved'), {
          status: 'in_progress',
          updatedAt: serverTimestamp(),
        }),
      );

      // Blocked: changing departmentId, reassigning worker, changing priority, cancelling, or deleting
      await assertFails(
        updateDoc(doc(db, 'operational_dispatches', 'disp-other-worker'), {
          departmentId: 'water',
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(deleteDoc(assignedRef));

      // Blocked: creating/assigning a new dispatch
      await assertFails(
        setDoc(doc(db, 'operational_dispatches', 'disp-new-worker'), {
          dispatchId: 'disp-new-worker',
          title: 'Self-assigned dispatch',
          departmentId: 'traffic',
          status: 'dispatched',
          priority: 'normal',
          createdByUid: 'worker-1',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          assignedWorkerUid: 'worker-1',
        }),
      );

      // Blocked: reading other worker's or other department's dispatch
      await assertFails(
        getDoc(doc(db, 'operational_dispatches', 'disp-other-worker')),
      );
      await assertFails(
        getDoc(doc(db, 'operational_dispatches', 'disp-water')),
      );

      // Allowed: reading departments; Blocked: users list, officer_reports, admin_audit
      await assertSucceeds(getDoc(doc(db, 'departments', 'traffic')));
      await assertFails(getDocs(collection(db, 'users')));
      await assertFails(getDoc(doc(db, 'officer_reports', 'rep-1')));
      await assertFails(getDoc(doc(db, 'admin_audit', 'audit-1')));
    });

    it('validates assigned field_worker profile on officer assignment and restricts completion verification to same-department officers or super_admin', async () => {
      await seedUser('citizen-1', 'citizen1@example.com', 'citizen', null, true);
      await seedUser(
        'officer-traffic',
        'officer.traffic@vijayawada.gov.in',
        'department_officer',
        'traffic',
        true,
      );
      await seedUser(
        'officer-water',
        'officer.water@vijayawada.gov.in',
        'department_officer',
        'water',
        true,
      );
      await seedUser(
        'worker-traffic',
        'worker.traffic@vijayawada.gov.in',
        'field_worker',
        'traffic',
        true,
      );
      await seedUser(
        'worker-water',
        'worker.water@vijayawada.gov.in',
        'field_worker',
        'water',
        true,
      );
      await seedUser(
        'worker-inactive',
        'worker.inactive@vijayawada.gov.in',
        'field_worker',
        'traffic',
        false,
      );
      await seedUser(
        'admin-1',
        'superadmin@vijayawada.gov.in',
        'super_admin',
        null,
        true,
      );

      const trafficOfficerDb = testEnv
        .authenticatedContext('officer-traffic', {
          email: 'officer.traffic@vijayawada.gov.in',
          role: 'department_officer',
          departmentId: 'traffic',
        })
        .firestore();
      const waterOfficerDb = testEnv
        .authenticatedContext('officer-water', {
          email: 'officer.water@vijayawada.gov.in',
          role: 'department_officer',
          departmentId: 'water',
        })
        .firestore();
      const trafficWorkerDb = testEnv
        .authenticatedContext('worker-traffic', {
          email: 'worker.traffic@vijayawada.gov.in',
          role: 'field_worker',
          departmentId: 'traffic',
        })
        .firestore();
      const adminDb = testEnv
        .authenticatedContext('admin-1', {
          email: 'superadmin@vijayawada.gov.in',
          role: 'super_admin',
        })
        .firestore();

      const baseDispatch = (id, overrides = {}) => ({
        dispatchId: id,
        title: `Dispatch ${id}`,
        departmentId: 'traffic',
        status: 'dispatched',
        priority: 'high',
        createdByUid: 'officer-traffic',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        assignedWorkerUid: 'worker-traffic',
        ...overrides,
      });

      // Blocked assignments: non-existent worker, inactive worker, citizen, officer, cross-department worker, or pre-verified at create
      for (const badWorkerUid of [
        'non-existent-uid',
        'worker-inactive',
        'citizen-1',
        'officer-traffic',
        'worker-water',
      ]) {
        await assertFails(
          setDoc(
            doc(trafficOfficerDb, 'operational_dispatches', `disp-bad-${badWorkerUid}`),
            baseDispatch(`disp-bad-${badWorkerUid}`, {
              assignedWorkerUid: badWorkerUid,
            }),
          ),
        );
      }

      await assertFails(
        setDoc(
          doc(trafficOfficerDb, 'operational_dispatches', 'disp-preverified'),
          baseDispatch('disp-preverified', {
            verificationStatus: 'verified',
            verifiedByUid: 'officer-traffic',
            verifiedAt: serverTimestamp(),
          }),
        ),
      );
      await assertFails(
        setDoc(
          doc(trafficOfficerDb, 'operational_dispatches', 'disp-preresolved'),
          baseDispatch('disp-preresolved', {
            status: 'resolved',
          }),
        ),
      );

      // Allowed assignment to active in-department field_worker
      const dispRef = doc(trafficOfficerDb, 'operational_dispatches', 'disp-verify-1');
      await assertSucceeds(setDoc(dispRef, baseDispatch('disp-verify-1')));

      // Officer cannot verify before worker submits completion
      await assertFails(
        updateDoc(dispRef, {
          status: 'resolved',
          verificationStatus: 'verified',
          verifiedByUid: 'officer-traffic',
          verifiedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );

      // Worker progresses dispatched -> en_route -> in_progress -> completed
      const workerRef = doc(trafficWorkerDb, 'operational_dispatches', 'disp-verify-1');
      await assertSucceeds(
        updateDoc(workerRef, { status: 'en_route', updatedAt: serverTimestamp() }),
      );
      await assertSucceeds(
        updateDoc(workerRef, { status: 'in_progress', updatedAt: serverTimestamp() }),
      );
      await assertSucceeds(
        updateDoc(workerRef, {
          status: 'completed',
          completionNotes: 'Junction controller firmware restarted and verified.',
          completedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );

      // Cross-department officer cannot verify traffic dispatch
      await assertFails(
        updateDoc(doc(waterOfficerDb, 'operational_dispatches', 'disp-verify-1'), {
          status: 'resolved',
          verificationStatus: 'verified',
          verifiedByUid: 'officer-water',
          verifiedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );

      // Traffic officer cannot spoof verifiedByUid, alter completionNotes, or use non-server verifiedAt
      await assertFails(
        updateDoc(dispRef, {
          status: 'resolved',
          verificationStatus: 'verified',
          verifiedByUid: 'other-officer',
          verifiedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(
        updateDoc(dispRef, {
          status: 'resolved',
          verificationStatus: 'verified',
          verifiedByUid: 'officer-traffic',
          verifiedAt: Timestamp.now(),
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(
        updateDoc(dispRef, {
          status: 'resolved',
          verificationStatus: 'verified',
          verifiedByUid: 'officer-traffic',
          verifiedAt: serverTimestamp(),
          completionNotes: 'Officer overwrote worker notes.',
          updatedAt: serverTimestamp(),
        }),
      );

      // Traffic officer rejects completion for rework (completed -> in_progress)
      await assertSucceeds(
        updateDoc(dispRef, {
          status: 'in_progress',
          verificationStatus: 'rejected',
          verifiedByUid: 'officer-traffic',
          verifiedAt: serverTimestamp(),
          notes: 'Please upload phase voltage reading in completion notes.',
          updatedAt: serverTimestamp(),
        }),
      );

      // Worker can log rework progress notes while returned to in_progress, cannot forge verification on resubmit
      await assertSucceeds(
        updateDoc(workerRef, {
          notes: 'Rechecking cabinet phase voltage after rejection.',
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(
        updateDoc(workerRef, {
          status: 'completed',
          completionNotes: 'Phase voltage 231V verified across all signal cabinets.',
          completedAt: serverTimestamp(),
          verificationStatus: 'verified',
          updatedAt: serverTimestamp(),
        }),
      );

      // Worker completes rework again (in_progress -> completed)
      await assertSucceeds(
        updateDoc(workerRef, {
          status: 'completed',
          completionNotes: 'Phase voltage 231V verified across all signal cabinets.',
          completedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );

      // Traffic officer verifies completion (completed -> resolved)
      await assertSucceeds(
        updateDoc(dispRef, {
          status: 'resolved',
          verificationStatus: 'verified',
          verifiedByUid: 'officer-traffic',
          verifiedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );

      // Super admin can also verify completed dispatches (with immutable completion & caller verifiedByUid checks)
      const dispAdminRef = doc(adminDb, 'operational_dispatches', 'disp-verify-admin');
      await assertSucceeds(
        setDoc(dispAdminRef, {
          ...baseDispatch('disp-verify-admin'),
          createdByUid: 'admin-1',
        }),
      );
      const adminWorkerRef = doc(trafficWorkerDb, 'operational_dispatches', 'disp-verify-admin');
      await assertSucceeds(
        updateDoc(adminWorkerRef, { status: 'en_route', updatedAt: serverTimestamp() }),
      );
      await assertSucceeds(
        updateDoc(adminWorkerRef, { status: 'in_progress', updatedAt: serverTimestamp() }),
      );
      await assertSucceeds(
        updateDoc(adminWorkerRef, {
          status: 'completed',
          completionNotes: 'Emergency beacon aligned and active.',
          completedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(
        updateDoc(dispAdminRef, {
          status: 'resolved',
          verificationStatus: 'verified',
          verifiedByUid: 'officer-traffic',
          verifiedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
      await assertSucceeds(
        updateDoc(dispAdminRef, {
          status: 'resolved',
          verificationStatus: 'verified',
          verifiedByUid: 'admin-1',
          verifiedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
    });
  });

  describe('5. Department officer department-level isolation', () => {
    it('allows active department_officer to manage users, dispatches, and reports only within their own department', async () => {
      await seedUser(
        'officer-water',
        'officer.water@vijayawada.gov.in',
        'department_officer',
        'water',
        true,
      );
      await seedUser(
        'worker-water',
        'waterworker@vijayawada.gov.in',
        'field_worker',
        'water',
        true,
      );
      await seedUser(
        'worker-traffic',
        'trafficworker@vijayawada.gov.in',
        'field_worker',
        'traffic',
        true,
      );
      await seedUser('citizen-1', 'citizen1@example.com', 'citizen', null, true);

      await testEnv.withSecurityRulesDisabled(async (context) => {
        const adminDb = context.firestore();
        await setDoc(doc(adminDb, 'operational_dispatches', 'disp-water-1'), {
          dispatchId: 'disp-water-1',
          title: 'Autonagar drainage check',
          departmentId: 'water',
          status: 'pending',
          priority: 'moderate',
          createdByUid: 'officer-water',
          createdAt: Timestamp.now(),
          updatedAt: Timestamp.now(),
        });
        await setDoc(doc(adminDb, 'operational_dispatches', 'disp-traffic-1'), {
          dispatchId: 'disp-traffic-1',
          title: 'Benz Circle signal audit',
          departmentId: 'traffic',
          status: 'pending',
          priority: 'high',
          createdByUid: 'officer-traffic',
          createdAt: Timestamp.now(),
          updatedAt: Timestamp.now(),
        });
        await setDoc(doc(adminDb, 'officer_reports', 'rep-traffic-1'), {
          reportId: 'rep-traffic-1',
          title: 'Traffic Corridor Report',
          departmentId: 'traffic',
          status: 'submitted',
          summary: 'Traffic summary.',
          authorUid: 'officer-traffic',
          createdAt: Timestamp.now(),
          updatedAt: Timestamp.now(),
        });
      });

      const db = testEnv
        .authenticatedContext('officer-water', {
          email: 'officer.water@vijayawada.gov.in',
          role: 'department_officer',
          departmentId: 'water',
        })
        .firestore();

      // Allowed: own department user profile + department-scoped list query
      await assertSucceeds(getDoc(doc(db, 'users', 'worker-water')));
      await assertSucceeds(
        getDocs(query(collection(db, 'users'), where('departmentId', '==', 'water'))),
      );

      // Blocked: other department user, citizen profile, unscoped user listing, or changing another user's role
      await assertFails(getDoc(doc(db, 'users', 'worker-traffic')));
      await assertFails(getDoc(doc(db, 'users', 'citizen-1')));
      await assertFails(getDocs(collection(db, 'users')));
      await assertFails(
        updateDoc(doc(db, 'users', 'worker-water'), {
          role: 'super_admin',
          updatedAt: serverTimestamp(),
        }),
      );

      // Allowed: own department dispatches & officer_reports
      await assertSucceeds(
        setDoc(doc(db, 'operational_dispatches', 'disp-water-2'), {
          dispatchId: 'disp-water-2',
          title: 'Patamata booster inspection',
          departmentId: 'water',
          status: 'dispatched',
          priority: 'normal',
          createdByUid: 'officer-water',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          assignedWorkerUid: 'worker-water',
        }),
      );
      await assertSucceeds(
        deleteDoc(doc(db, 'operational_dispatches', 'disp-water-1')),
      );
      await assertSucceeds(
        setDoc(doc(db, 'officer_reports', 'rep-water-1'), {
          reportId: 'rep-water-1',
          title: 'Weekly Ward 11 Summary',
          departmentId: 'water',
          status: 'submitted',
          summary: 'Pressure restored across Autonagar Phase II feeder.',
          authorUid: 'officer-water',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );

      // Blocked: accessing, updating, or deleting another department's dispatch or report
      await assertFails(
        getDoc(doc(db, 'operational_dispatches', 'disp-traffic-1')),
      );
      await assertFails(
        updateDoc(doc(db, 'operational_dispatches', 'disp-traffic-1'), {
          status: 'resolved',
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(
        deleteDoc(doc(db, 'operational_dispatches', 'disp-traffic-1')),
      );
      await assertFails(getDoc(doc(db, 'officer_reports', 'rep-traffic-1')));
      await assertFails(
        updateDoc(doc(db, 'officer_reports', 'rep-traffic-1'), {
          status: 'reviewed',
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(
        setDoc(doc(db, 'officer_reports', 'rep-traffic-spoof'), {
          reportId: 'rep-traffic-spoof',
          title: 'Cross-dept spoof',
          departmentId: 'traffic',
          status: 'draft',
          summary: 'Should fail.',
          authorUid: 'officer-water',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(
        setDoc(
          doc(db, 'users', 'worker-new'),
          validUserPayload('worker-new', 'workernew@vijayawada.gov.in', {
            role: 'field_worker',
            departmentId: 'water',
          }),
        ),
      );
      await assertFails(
        setDoc(doc(db, 'departments', 'water'), {
          departmentId: 'water',
          name: 'Water Works',
          code: 'WTR',
          isActive: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(getDoc(doc(db, 'admin_audit', 'audit-1')));
    });
  });

  describe('6. Super admin cross-department access', () => {
    it('allows active super_admin to manage users across all departments, manage departments, access all dispatches/reports, and read admin_audit while blocking client user deletion and audit writes', async () => {
      await seedUser(
        'admin-1',
        'superadmin@vijayawada.gov.in',
        'super_admin',
        null,
        true,
      );

      const db = testEnv
        .authenticatedContext('admin-1', {
          email: 'superadmin@vijayawada.gov.in',
          role: 'super_admin',
        })
        .firestore();

      const workerRef = doc(db, 'users', 'worker-2');
      await assertSucceeds(
        setDoc(
          workerRef,
          validUserPayload('worker-2', 'worker2@vijayawada.gov.in', {
            role: 'field_worker',
            departmentId: 'traffic',
          }),
        ),
      );

      await assertSucceeds(
        updateDoc(workerRef, {
          role: 'department_officer',
          departmentId: 'water',
          updatedAt: serverTimestamp(),
        }),
      );

      await assertSucceeds(getDocs(collection(db, 'users')));

      await assertSucceeds(
        setDoc(doc(db, 'departments', 'traffic'), {
          departmentId: 'traffic',
          name: 'Traffic & Mobility',
          code: 'TRF',
          isActive: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );

      await assertSucceeds(
        setDoc(doc(db, 'operational_dispatches', 'disp-admin-1'), {
          dispatchId: 'disp-admin-1',
          title: 'Cross-department coordination dispatch',
          departmentId: 'water',
          status: 'dispatched',
          priority: 'high',
          createdByUid: 'admin-1',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );

      await assertSucceeds(getDoc(doc(db, 'admin_audit', 'audit-1')));
      await assertFails(deleteDoc(workerRef));
      await assertFails(
        setDoc(doc(db, 'admin_audit', 'audit-2'), { event: 'spoofed' }),
      );
    });
  });

  describe('7. Citizen complaints collection', () => {
    function validComplaintPayload(complaintId, citizenUid, overrides = {}) {
      return {
        complaintId,
        citizenUid,
        citizenName: `Test ${citizenUid}`,
        title: 'Broken streetlight near Benz Circle',
        category: 'Streetlights',
        description: 'Streetlight pole #14 near Benz Circle flyover has been off for 3 nights.',
        location: 'Benz Circle, MG Road, Vijayawada',
        latitude: 16.4971,
        longitude: 80.6549,
        status: 'submitted',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        ...overrides,
      };
    }

    it('allows active citizens to create valid complaints matching their profile name and read only their own, while blocking updates, deletes, and spoofed/inactive/unauthenticated writes', async () => {
      await seedUser('citizen-1', 'citizen1@example.com', 'citizen', null, true);
      await seedUser('citizen-2', 'citizen2@example.com', 'citizen', null, true);
      await seedUser('citizen-inactive', 'inactive@example.com', 'citizen', null, false);
      await seedUser(
        'officer-roads',
        'officer.roads@vijayawada.gov.in',
        'department_officer',
        'roads',
        true,
      );

      await testEnv.withSecurityRulesDisabled(async (context) => {
        const adminDb = context.firestore();
        await setDoc(doc(adminDb, 'complaints', 'comp-other'), {
          complaintId: 'comp-other',
          citizenUid: 'citizen-2',
          citizenName: 'Test citizen-2',
          title: 'Water pipeline leakage in Patamata',
          category: 'Water Supply',
          description: 'Minor pipe leak near Patamata main road.',
          location: 'Patamata, Vijayawada',
          latitude: null,
          longitude: null,
          status: 'submitted',
          createdAt: Timestamp.now(),
          updatedAt: Timestamp.now(),
        });
      });

      const citizen1Db = testEnv
        .authenticatedContext('citizen-1', { email: 'citizen1@example.com' })
        .firestore();
      const citizen1ExplicitClaimDb = testEnv
        .authenticatedContext('citizen-1', {
          email: 'citizen1@example.com',
          role: 'citizen',
        })
        .firestore();

      // Allowed: active citizen (default or explicit 'citizen' claim) creates valid complaints
      const comp1Ref = doc(citizen1Db, 'complaints', 'comp-1');
      await assertSucceeds(
        setDoc(comp1Ref, validComplaintPayload('comp-1', 'citizen-1')),
      );
      await assertSucceeds(
        setDoc(
          doc(citizen1ExplicitClaimDb, 'complaints', 'comp-2'),
          validComplaintPayload('comp-2', 'citizen-1', {
            latitude: null,
            longitude: null,
          }),
        ),
      );

      // Allowed: read own complaint and list own complaints
      const ownSnap = await assertSucceeds(getDoc(comp1Ref));
      assert.equal(ownSnap.exists(), true);
      await assertSucceeds(
        getDocs(
          query(
            collection(citizen1Db, 'complaints'),
            where('citizenUid', '==', 'citizen-1'),
          ),
        ),
      );

      // Denied: spoofed citizenName (does not match /users/citizen-1.fullName)
      await assertFails(
        setDoc(
          doc(citizen1Db, 'complaints', 'comp-spoof-name'),
          validComplaintPayload('comp-spoof-name', 'citizen-1', {
            citizenName: 'Spoofed Municipal Commissioner',
          }),
        ),
      );

      // Denied: spoofed citizenUid, non-submitted status, mismatched complaintId, invalid coordinates, or client timestamp
      await assertFails(
        setDoc(
          doc(citizen1Db, 'complaints', 'comp-spoof-uid'),
          validComplaintPayload('comp-spoof-uid', 'citizen-2', {
            citizenName: 'Test citizen-1',
          }),
        ),
      );
      await assertFails(
        setDoc(
          doc(citizen1Db, 'complaints', 'comp-spoof-status'),
          validComplaintPayload('comp-spoof-status', 'citizen-1', {
            status: 'resolved',
          }),
        ),
      );
      await assertFails(
        setDoc(
          doc(citizen1Db, 'complaints', 'comp-id-mismatch'),
          validComplaintPayload('different-id', 'citizen-1'),
        ),
      );
      await assertFails(
        setDoc(
          doc(citizen1Db, 'complaints', 'comp-bad-lat'),
          validComplaintPayload('comp-bad-lat', 'citizen-1', {
            latitude: 95,
          }),
        ),
      );
      await assertFails(
        setDoc(
          doc(citizen1Db, 'complaints', 'comp-bad-lng'),
          validComplaintPayload('comp-bad-lng', 'citizen-1', {
            longitude: -185,
          }),
        ),
      );
      await assertFails(
        setDoc(
          doc(citizen1Db, 'complaints', 'comp-bad-time'),
          validComplaintPayload('comp-bad-time', 'citizen-1', {
            createdAt: Timestamp.fromMillis(Date.now() - 60000),
          }),
        ),
      );

      // Denied: non-citizen (e.g., department_officer) creating a complaint
      const officerDb = testEnv
        .authenticatedContext('officer-roads', {
          email: 'officer.roads@vijayawada.gov.in',
          role: 'department_officer',
          departmentId: 'roads',
        })
        .firestore();
      await assertFails(
        setDoc(
          doc(officerDb, 'complaints', 'comp-officer-create'),
          validComplaintPayload('comp-officer-create', 'officer-roads'),
        ),
      );

      // Denied: reading another citizen's complaint or listing all complaints
      await assertFails(getDoc(doc(citizen1Db, 'complaints', 'comp-other')));
      await assertFails(getDocs(collection(citizen1Db, 'complaints')));

      // Denied: citizen updating any field or deleting own complaint
      await assertFails(
        updateDoc(comp1Ref, {
          status: 'resolved',
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(
        updateDoc(comp1Ref, {
          citizenUid: 'citizen-2',
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(
        updateDoc(comp1Ref, {
          title: 'Edited title',
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(
        updateDoc(comp1Ref, {
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(deleteDoc(comp1Ref));

      // Denied: deactivated user and unauthenticated user
      const inactiveDb = testEnv
        .authenticatedContext('citizen-inactive', {
          email: 'inactive@example.com',
        })
        .firestore();
      await assertFails(getDoc(doc(inactiveDb, 'complaints', 'comp-other')));
      await assertFails(
        setDoc(
          doc(inactiveDb, 'complaints', 'comp-inactive'),
          validComplaintPayload('comp-inactive', 'citizen-inactive'),
        ),
      );

      const unauthDb = testEnv.unauthenticatedContext().firestore();
      await assertFails(getDoc(doc(unauthDb, 'complaints', 'comp-1')));
      await assertFails(getDocs(collection(unauthDb, 'complaints')));
      await assertFails(
        setDoc(
          doc(unauthDb, 'complaints', 'comp-unauth'),
          validComplaintPayload('comp-unauth', 'anon'),
        ),
      );
    });

    it('allows active department officers across departments to read/list all complaints and perform only valid status transitions without altering content, identity, or deleting', async () => {
      await seedUser('citizen-1', 'citizen1@example.com', 'citizen', null, true);
      await seedUser(
        'officer-water',
        'officer.water@vijayawada.gov.in',
        'department_officer',
        'water',
        true,
      );
      await seedUser(
        'officer-traffic',
        'officer.traffic@vijayawada.gov.in',
        'department_officer',
        'traffic',
        true,
      );
      await seedUser(
        'officer-citywide',
        'officer.city@vijayawada.gov.in',
        'department_officer',
        null,
        true,
      );
      await seedUser(
        'officer-inactive',
        'officer.inactive@vijayawada.gov.in',
        'department_officer',
        'roads',
        false,
      );

      const seedComplaint = async (id, category, status = 'submitted') => {
        await testEnv.withSecurityRulesDisabled(async (context) => {
          const adminDb = context.firestore();
          await setDoc(doc(adminDb, 'complaints', id), {
            complaintId: id,
            citizenUid: 'citizen-1',
            citizenName: 'Test citizen-1',
            title: `Complaint ${id}`,
            category,
            description: `Detailed civic complaint description for ${id}.`,
            location: 'Kanaka Durga Varadhi, Vijayawada',
            latitude: 16.5008,
            longitude: 80.6143,
            status,
            createdAt: Timestamp.now(),
            updatedAt: Timestamp.now(),
          });
        });
      };

      await seedComplaint('comp-flow-1', 'Roads', 'submitted');
      await seedComplaint('comp-reject-1', 'Water Supply', 'submitted');
      await seedComplaint('comp-reject-2', 'Streetlights', 'in_review');

      const waterOfficerDb = testEnv
        .authenticatedContext('officer-water', {
          email: 'officer.water@vijayawada.gov.in',
          role: 'department_officer',
          departmentId: 'water',
        })
        .firestore();
      const trafficOfficerDb = testEnv
        .authenticatedContext('officer-traffic', {
          email: 'officer.traffic@vijayawada.gov.in',
          role: 'department_officer',
          departmentId: 'traffic',
        })
        .firestore();
      const noDeptOfficerDb = testEnv
        .authenticatedContext('officer-citywide', {
          email: 'officer.city@vijayawada.gov.in',
          role: 'department_officer',
        })
        .firestore();

      // Allowed: officers from any department (or without departmentId claim) read/list ALL complaints regardless of category
      await assertSucceeds(getDoc(doc(waterOfficerDb, 'complaints', 'comp-flow-1')));
      await assertSucceeds(getDoc(doc(trafficOfficerDb, 'complaints', 'comp-reject-1')));
      const allSnap = await assertSucceeds(
        getDocs(collection(noDeptOfficerDb, 'complaints')),
      );
      assert.equal(allSnap.size, 3);

      // Rejected invalid transitions from 'submitted'
      const flowRef = doc(waterOfficerDb, 'complaints', 'comp-flow-1');
      for (const badStatus of ['submitted', 'assigned', 'in_progress', 'resolved']) {
        await assertFails(
          updateDoc(flowRef, {
            status: badStatus,
            updatedAt: serverTimestamp(),
          }),
        );
      }

      // Allowed transition 1: submitted -> in_review
      await assertSucceeds(
        updateDoc(flowRef, {
          status: 'in_review',
          updatedAt: serverTimestamp(),
        }),
      );

      // Rejected invalid transitions from 'in_review'
      for (const badStatus of ['submitted', 'in_review', 'in_progress', 'resolved']) {
        await assertFails(
          updateDoc(flowRef, {
            status: badStatus,
            updatedAt: serverTimestamp(),
          }),
        );
      }

      // Allowed transition 2: in_review -> assigned
      await assertSucceeds(
        updateDoc(doc(trafficOfficerDb, 'complaints', 'comp-flow-1'), {
          status: 'assigned',
          updatedAt: serverTimestamp(),
        }),
      );

      // Rejected invalid transitions from 'assigned'
      for (const badStatus of ['submitted', 'in_review', 'assigned', 'resolved', 'rejected']) {
        await assertFails(
          updateDoc(flowRef, {
            status: badStatus,
            updatedAt: serverTimestamp(),
          }),
        );
      }

      // Allowed transition 3: assigned -> in_progress
      await assertSucceeds(
        updateDoc(flowRef, {
          status: 'in_progress',
          updatedAt: serverTimestamp(),
        }),
      );

      // Rejected invalid transitions from 'in_progress'
      for (const badStatus of ['submitted', 'in_review', 'assigned', 'in_progress', 'rejected']) {
        await assertFails(
          updateDoc(flowRef, {
            status: badStatus,
            updatedAt: serverTimestamp(),
          }),
        );
      }

      // Allowed transition 4: in_progress -> resolved
      await assertSucceeds(
        updateDoc(flowRef, {
          status: 'resolved',
          updatedAt: serverTimestamp(),
        }),
      );

      // Rejected transitions from terminal 'resolved'
      for (const badStatus of ['submitted', 'in_review', 'assigned', 'in_progress', 'rejected']) {
        await assertFails(
          updateDoc(flowRef, {
            status: badStatus,
            updatedAt: serverTimestamp(),
          }),
        );
      }

      // Allowed transitions 5 & 6: submitted -> rejected and in_review -> rejected, then locked
      const reject1Ref = doc(waterOfficerDb, 'complaints', 'comp-reject-1');
      await assertSucceeds(
        updateDoc(reject1Ref, {
          status: 'rejected',
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(
        updateDoc(reject1Ref, {
          status: 'in_review',
          updatedAt: serverTimestamp(),
        }),
      );

      const reject2Ref = doc(trafficOfficerDb, 'complaints', 'comp-reject-2');
      // Denied: editing citizen-submitted content or identity fields alongside valid status transition
      await assertFails(
        updateDoc(reject2Ref, {
          status: 'rejected',
          title: 'Altered Title',
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(
        updateDoc(reject2Ref, {
          status: 'rejected',
          category: 'Other',
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(
        updateDoc(reject2Ref, {
          status: 'rejected',
          description: 'Altered complaint description by officer.',
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(
        updateDoc(reject2Ref, {
          status: 'rejected',
          location: 'Altered location, Vijayawada',
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(
        updateDoc(reject2Ref, {
          status: 'rejected',
          latitude: 16.5,
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(
        updateDoc(reject2Ref, {
          status: 'rejected',
          longitude: 80.6,
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(
        updateDoc(reject2Ref, {
          status: 'rejected',
          citizenUid: 'other-uid',
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(
        updateDoc(reject2Ref, {
          status: 'rejected',
          citizenName: 'Altered Citizen',
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(
        updateDoc(reject2Ref, {
          status: 'rejected',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(
        updateDoc(reject2Ref, {
          status: 'rejected',
          updatedAt: Timestamp.now(),
        }),
      );

      // Valid reject after immutable checks fail
      await assertSucceeds(
        updateDoc(reject2Ref, {
          status: 'rejected',
          updatedAt: serverTimestamp(),
        }),
      );

      // Denied: officer deleting complaints
      await assertFails(deleteDoc(reject2Ref));

      // Denied: deactivated officer reading or updating
      const inactiveOfficerDb = testEnv
        .authenticatedContext('officer-inactive', {
          email: 'officer.inactive@vijayawada.gov.in',
          role: 'department_officer',
          departmentId: 'roads',
        })
        .firestore();
      await assertFails(getDoc(doc(inactiveOfficerDb, 'complaints', 'comp-flow-1')));
      await assertFails(getDocs(collection(inactiveOfficerDb, 'complaints')));
      await assertFails(
        updateDoc(doc(inactiveOfficerDb, 'complaints', 'comp-flow-1'), {
          status: 'in_review',
          updatedAt: serverTimestamp(),
        }),
      );
    });

    it('denies field_worker direct complaint access while allowing active super_admin to read, administratively update, and delete complaints within immutability restrictions', async () => {
      await seedUser('citizen-1', 'citizen1@example.com', 'citizen', null, true);
      await seedUser(
        'worker-1',
        'worker1@vijayawada.gov.in',
        'field_worker',
        'traffic',
        true,
      );
      await seedUser(
        'admin-1',
        'superadmin@vijayawada.gov.in',
        'super_admin',
        null,
        true,
      );
      await seedUser(
        'admin-inactive',
        'inactive.admin@vijayawada.gov.in',
        'super_admin',
        null,
        false,
      );

      await testEnv.withSecurityRulesDisabled(async (context) => {
        const adminDb = context.firestore();
        await setDoc(doc(adminDb, 'complaints', 'comp-admin-1'), {
          complaintId: 'comp-admin-1',
          citizenUid: 'citizen-1',
          citizenName: 'Test citizen-1',
          title: 'Traffic signal outage near Autonagar',
          category: 'Traffic',
          description: 'Signal controller blank at Autonagar junction.',
          location: 'Autonagar Gate, Vijayawada',
          latitude: 16.5062,
          longitude: 80.668,
          status: 'submitted',
          createdAt: Timestamp.now(),
          updatedAt: Timestamp.now(),
        });
        await setDoc(doc(adminDb, 'complaints', 'comp-worker-own'), {
          complaintId: 'comp-worker-own',
          citizenUid: 'worker-1',
          citizenName: 'Test worker-1',
          title: 'Seeded doc matching worker UID',
          category: 'Other',
          description: 'Used to prove field_worker has zero complaint access.',
          location: 'Vijayawada',
          latitude: null,
          longitude: null,
          status: 'submitted',
          createdAt: Timestamp.now(),
          updatedAt: Timestamp.now(),
        });
      });

      // Field worker has zero direct access (even to matching UID or own scoped query)
      const workerDb = testEnv
        .authenticatedContext('worker-1', {
          email: 'worker1@vijayawada.gov.in',
          role: 'field_worker',
          departmentId: 'traffic',
        })
        .firestore();

      await assertFails(getDoc(doc(workerDb, 'complaints', 'comp-admin-1')));
      await assertFails(getDoc(doc(workerDb, 'complaints', 'comp-worker-own')));
      await assertFails(getDocs(collection(workerDb, 'complaints')));
      await assertFails(
        getDocs(
          query(
            collection(workerDb, 'complaints'),
            where('citizenUid', '==', 'worker-1'),
          ),
        ),
      );
      await assertFails(
        setDoc(
          doc(workerDb, 'complaints', 'comp-worker-create'),
          validComplaintPayload('comp-worker-create', 'worker-1'),
        ),
      );
      await assertFails(
        updateDoc(doc(workerDb, 'complaints', 'comp-worker-own'), {
          status: 'in_review',
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(
        deleteDoc(doc(workerDb, 'complaints', 'comp-worker-own')),
      );

      // Super admin access and restrictions
      const adminDb = testEnv
        .authenticatedContext('admin-1', {
          email: 'superadmin@vijayawada.gov.in',
          role: 'super_admin',
        })
        .firestore();
      const adminCompRef = doc(adminDb, 'complaints', 'comp-admin-1');

      await assertSucceeds(getDoc(adminCompRef));
      await assertSucceeds(getDocs(collection(adminDb, 'complaints')));

      // Broader admin updates allowed when immutable fields are preserved
      await assertSucceeds(
        updateDoc(adminCompRef, {
          title: 'Traffic signal outage near Autonagar Junction',
          category: 'Public Safety',
          status: 'resolved',
          updatedAt: serverTimestamp(),
        }),
      );

      // Denied: super_admin cannot create citizen complaints directly or mutate immutable fields
      await assertFails(
        setDoc(
          doc(adminDb, 'complaints', 'comp-admin-create'),
          validComplaintPayload('comp-admin-create', 'admin-1'),
        ),
      );
      await assertFails(
        updateDoc(adminCompRef, {
          citizenUid: 'citizen-2',
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(
        updateDoc(adminCompRef, {
          citizenName: 'Changed Name',
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(
        updateDoc(adminCompRef, {
          complaintId: 'comp-renamed',
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(
        updateDoc(adminCompRef, {
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(
        updateDoc(adminCompRef, {
          status: 'submitted',
          updatedAt: Timestamp.now(),
        }),
      );

      // Allowed: active super_admin delete
      await assertSucceeds(deleteDoc(adminCompRef));

      // Denied: deactivated super_admin
      const inactiveAdminDb = testEnv
        .authenticatedContext('admin-inactive', {
          email: 'inactive.admin@vijayawada.gov.in',
          role: 'super_admin',
        })
        .firestore();
      await assertFails(
        getDoc(doc(inactiveAdminDb, 'complaints', 'comp-worker-own')),
      );
      await assertFails(
        deleteDoc(doc(inactiveAdminDb, 'complaints', 'comp-worker-own')),
      );
    });
  });
});
