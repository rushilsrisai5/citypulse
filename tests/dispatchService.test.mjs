import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildCancelDispatchPayload,
  buildCreateDispatchPayload,
  buildDispatchCompletionPayload,
  buildVerifyDispatchPayload,
  buildWorkerProgressPayload,
  filterAndSortActiveDepartmentWorkers,
  findActiveLinkedDispatch,
  getComplaintResolutionStepsOnVerify,
  isComplaintEligibleForDispatch,
  isWorkerTransitionPermitted,
  mapRawDispatchData,
  sortDispatchesByMostRecent,
} from '../src/features/dispatches/dispatchUtils.ts';

const SENTINEL_TIMESTAMP = { _methodName: 'serverTimestamp' };

describe('CityPulse dispatchUtils & service payload builders', () => {
  it('builds a valid dispatched payload with assigned worker and server timestamps', () => {
    const payload = buildCreateDispatchPayload(
      {
        title: '  Benz Circle Signal Outage  ',
        departmentId: 'traffic',
        priority: 'high',
        assignedWorkerUid: 'worker-1',
        incidentId: 'comp-123',
        ward: 'Ward 24',
        location: 'Benz Circle, Vijayawada',
        assignedUnit: 'VMC-TRF-04',
        notes: 'Check junction controller cabinet.',
      },
      'disp-001',
      'officer-traffic',
      SENTINEL_TIMESTAMP,
    );

    assert.equal(payload.dispatchId, 'disp-001');
    assert.equal(payload.title, 'Benz Circle Signal Outage');
    assert.equal(payload.departmentId, 'traffic');
    assert.equal(payload.assignedWorkerUid, 'worker-1');
    assert.equal(payload.status, 'dispatched');
    assert.equal(payload.createdByUid, 'officer-traffic');
    assert.equal(payload.createdAt, SENTINEL_TIMESTAMP);
    assert.equal(payload.updatedAt, SENTINEL_TIMESTAMP);
    assert.equal('completionNotes' in payload, false);
    assert.equal('verifiedByUid' in payload, false);
  });

  it('builds a pending dispatch when no worker is assigned yet and rejects invalid create inputs', () => {
    const pendingPayload = buildCreateDispatchPayload(
      {
        title: 'Inspect valve pressure',
        departmentId: 'water',
        priority: 'moderate',
      },
      'disp-002',
      'officer-water',
      SENTINEL_TIMESTAMP,
    );

    assert.equal(pendingPayload.assignedWorkerUid, null);
    assert.equal(pendingPayload.status, 'pending');

    assert.throws(
      () =>
        buildCreateDispatchPayload(
          {
            title: 'A',
            departmentId: 'water',
            priority: 'normal',
          },
          'disp-bad',
          'officer-water',
          SENTINEL_TIMESTAMP,
        ),
      /Title must be between 2 and 160/,
    );
  });

  it('enforces strict ordered worker status transitions and forbids skips or reversals', () => {
    assert.equal(isWorkerTransitionPermitted('dispatched', 'en_route'), true);
    assert.equal(isWorkerTransitionPermitted('en_route', 'in_progress'), true);
    assert.equal(isWorkerTransitionPermitted('in_progress', 'completed'), true);

    assert.equal(isWorkerTransitionPermitted('pending', 'en_route'), false);
    assert.equal(isWorkerTransitionPermitted('dispatched', 'in_progress'), false);
    assert.equal(isWorkerTransitionPermitted('dispatched', 'completed'), false);
    assert.equal(isWorkerTransitionPermitted('en_route', 'completed'), false);
    assert.equal(isWorkerTransitionPermitted('in_progress', 'en_route'), false);
    assert.equal(isWorkerTransitionPermitted('completed', 'resolved'), false);

    const step1 = buildWorkerProgressPayload(
      {
        dispatchId: 'disp-1',
        currentStatus: 'dispatched',
        nextStatus: 'en_route',
        notes: 'Leaving depot now.',
      },
      SENTINEL_TIMESTAMP,
    );
    assert.deepEqual(step1, {
      status: 'en_route',
      notes: 'Leaving depot now.',
      updatedAt: SENTINEL_TIMESTAMP,
    });

    const notesOnly = buildWorkerProgressPayload(
      {
        dispatchId: 'disp-1',
        currentStatus: 'in_progress',
        notes: 'Replacing faulty timer board.',
      },
      SENTINEL_TIMESTAMP,
    );
    assert.deepEqual(notesOnly, {
      notes: 'Replacing faulty timer board.',
      updatedAt: SENTINEL_TIMESTAMP,
    });

    assert.throws(
      () =>
        buildWorkerProgressPayload(
          {
            dispatchId: 'disp-1',
            currentStatus: 'dispatched',
            nextStatus: 'in_progress',
          },
          SENTINEL_TIMESTAMP,
        ),
      /Invalid field worker transition/,
    );

    assert.throws(
      () =>
        buildWorkerProgressPayload(
          {
            dispatchId: 'disp-1',
            currentStatus: 'dispatched',
            notes: 'Too early for notes-only',
          },
          SENTINEL_TIMESTAMP,
        ),
      /only be submitted while en route or in progress/,
    );
  });

  it('validates worker completion submission without verification fields', () => {
    const completion = buildDispatchCompletionPayload(
      {
        dispatchId: 'disp-1',
        currentStatus: 'in_progress',
        completionNotes: 'Controller reset and signal timing verified.',
      },
      SENTINEL_TIMESTAMP,
    );

    assert.deepEqual(completion, {
      status: 'completed',
      completionNotes: 'Controller reset and signal timing verified.',
      completedAt: SENTINEL_TIMESTAMP,
      updatedAt: SENTINEL_TIMESTAMP,
    });
    assert.equal('verificationStatus' in completion, false);
    assert.equal('verifiedByUid' in completion, false);
    assert.equal('verifiedAt' in completion, false);

    assert.throws(
      () =>
        buildDispatchCompletionPayload(
          {
            dispatchId: 'disp-1',
            currentStatus: 'en_route',
            completionNotes: 'Valid completion notes text',
          },
          SENTINEL_TIMESTAMP,
        ),
      /must be "in_progress"/,
    );

    assert.throws(
      () =>
        buildDispatchCompletionPayload(
          {
            dispatchId: 'disp-1',
            currentStatus: 'in_progress',
            completionNotes: 'Done',
          },
          SENTINEL_TIMESTAMP,
        ),
      /Completion notes must be between 5 and 2000/,
    );
  });

  it('builds officer verification/rejection and cancel payloads matching rules transitions', () => {
    const verified = buildVerifyDispatchPayload(
      {
        dispatchId: 'disp-1',
        currentStatus: 'completed',
        decision: 'verified',
        notes: 'Approved after junction check.',
      },
      'officer-traffic',
      SENTINEL_TIMESTAMP,
    );
    assert.deepEqual(verified, {
      status: 'resolved',
      verificationStatus: 'verified',
      verifiedByUid: 'officer-traffic',
      verifiedAt: SENTINEL_TIMESTAMP,
      notes: 'Approved after junction check.',
      updatedAt: SENTINEL_TIMESTAMP,
    });

    const rejected = buildVerifyDispatchPayload(
      {
        dispatchId: 'disp-1',
        currentStatus: 'completed',
        decision: 'rejected',
      },
      'officer-traffic',
      SENTINEL_TIMESTAMP,
    );
    assert.deepEqual(rejected, {
      status: 'in_progress',
      verificationStatus: 'rejected',
      verifiedByUid: 'officer-traffic',
      verifiedAt: SENTINEL_TIMESTAMP,
      updatedAt: SENTINEL_TIMESTAMP,
    });

    assert.throws(
      () =>
        buildVerifyDispatchPayload(
          {
            dispatchId: 'disp-1',
            currentStatus: 'in_progress',
            decision: 'verified',
          },
          'officer-traffic',
          SENTINEL_TIMESTAMP,
        ),
      /Only completed dispatches/,
    );

    const cancelled = buildCancelDispatchPayload(
      {
        dispatchId: 'disp-2',
        currentStatus: 'pending',
        notes: 'Duplicate dispatch.',
      },
      SENTINEL_TIMESTAMP,
    );
    assert.deepEqual(cancelled, {
      status: 'cancelled',
      notes: 'Duplicate dispatch.',
      updatedAt: SENTINEL_TIMESTAMP,
    });
  });

  it('maps, filters active department workers, and sorts dispatches client-side', () => {
    const activeWorkers = filterAndSortActiveDepartmentWorkers(
      [
        {
          docId: 'w-2',
          data: {
            uid: 'w-2',
            fullName: 'Zeba Khan',
            email: 'zeba@vijayawada.gov.in',
            phone: '+91 9000000002',
            role: 'field_worker',
            departmentId: 'traffic',
            isActive: true,
          },
        },
        {
          docId: 'w-1',
          data: {
            uid: 'w-1',
            fullName: 'Arjun Rao',
            email: 'arjun@vijayawada.gov.in',
            phone: '+91 9000000001',
            role: 'field_worker',
            departmentId: 'traffic',
            isActive: true,
          },
        },
        {
          docId: 'w-inactive',
          data: {
            uid: 'w-inactive',
            fullName: 'Inactive Worker',
            role: 'field_worker',
            departmentId: 'traffic',
            isActive: false,
          },
        },
        {
          docId: 'o-1',
          data: {
            uid: 'o-1',
            fullName: 'Traffic Officer',
            role: 'department_officer',
            departmentId: 'traffic',
            isActive: true,
          },
        },
        {
          docId: 'w-water',
          data: {
            uid: 'w-water',
            fullName: 'Water Worker',
            role: 'field_worker',
            departmentId: 'water',
            isActive: true,
          },
        },
      ],
      'traffic',
    );

    assert.deepEqual(
      activeWorkers.map((w) => w.uid),
      ['w-1', 'w-2'],
    );

    const older = mapRawDispatchData('d-old', {
      title: 'Older task',
      departmentId: 'traffic',
      status: 'dispatched',
      priority: 'normal',
      createdByUid: 'o-1',
      updatedAt: { toMillis: () => 1000 },
    });
    const newer = mapRawDispatchData('d-new', {
      title: 'Newer task',
      departmentId: 'traffic',
      status: 'completed',
      priority: 'high',
      createdByUid: 'o-1',
      completionNotes: 'Completed repairs.',
      verificationStatus: 'pending',
      updatedAt: { toMillis: () => 2000 },
    });

    const sorted = sortDispatchesByMostRecent([older, newer]);
    assert.deepEqual(
      sorted.map((d) => d.dispatchId),
      ['d-new', 'd-old'],
    );
    assert.equal(newer.completionNotes, 'Completed repairs.');
    assert.equal(newer.verificationStatus, 'pending');
  });

  it('finds active linked dispatches while ignoring cancelled dispatches', () => {
    const cancelled = mapRawDispatchData('d-cancelled', {
      title: 'Cancelled dispatch',
      departmentId: 'traffic',
      incidentId: 'comp-1',
      status: 'cancelled',
      priority: 'normal',
      createdByUid: 'o-1',
    });
    const active = mapRawDispatchData('d-active', {
      title: 'Active dispatch',
      departmentId: 'traffic',
      incidentId: 'comp-1',
      status: 'dispatched',
      priority: 'high',
      createdByUid: 'o-1',
    });
    const other = mapRawDispatchData('d-other', {
      title: 'Other complaint',
      departmentId: 'traffic',
      incidentId: 'comp-2',
      status: 'in_progress',
      priority: 'moderate',
      createdByUid: 'o-1',
    });

    assert.equal(
      findActiveLinkedDispatch([cancelled, other], 'comp-1'),
      null,
    );
    assert.equal(
      findActiveLinkedDispatch([cancelled, active, other], ' comp-1 ')?.dispatchId,
      'd-active',
    );
    assert.equal(findActiveLinkedDispatch([active], '   '), null);
  });

  it('validates complaint eligibility for dispatch creation and verification resolution steps', () => {
    assert.equal(isComplaintEligibleForDispatch('submitted'), false);
    assert.equal(isComplaintEligibleForDispatch('in_review'), true);
    assert.equal(isComplaintEligibleForDispatch('assigned'), true);
    assert.equal(isComplaintEligibleForDispatch('in_progress'), true);
    assert.equal(isComplaintEligibleForDispatch('resolved'), false);
    assert.equal(isComplaintEligibleForDispatch('rejected'), false);

    assert.deepEqual(getComplaintResolutionStepsOnVerify('assigned'), [
      'in_progress',
      'resolved',
    ]);
    assert.deepEqual(getComplaintResolutionStepsOnVerify('in_progress'), [
      'resolved',
    ]);
    assert.deepEqual(getComplaintResolutionStepsOnVerify('resolved'), []);
    assert.equal(getComplaintResolutionStepsOnVerify('submitted'), null);
    assert.equal(getComplaintResolutionStepsOnVerify('in_review'), null);
    assert.equal(getComplaintResolutionStepsOnVerify('rejected'), null);
  });

  it('blocks worker edits on completed/resolved/cancelled tasks and supports rejected rework resubmission', () => {
    for (const lockedStatus of ['pending', 'completed', 'resolved', 'cancelled']) {
      assert.equal(isWorkerTransitionPermitted(lockedStatus, 'en_route'), false);
      assert.equal(
        isWorkerTransitionPermitted(lockedStatus, 'in_progress'),
        false,
      );
      assert.equal(isWorkerTransitionPermitted(lockedStatus, 'completed'), false);

      assert.throws(
        () =>
          buildWorkerProgressPayload(
            {
              dispatchId: 'disp-locked',
              currentStatus: lockedStatus,
              notes: 'Attempted edit after lock.',
            },
            SENTINEL_TIMESTAMP,
          ),
        /only be submitted while en route or in progress/,
      );
    }

    assert.throws(
      () =>
        buildWorkerProgressPayload(
          {
            dispatchId: 'disp-1',
            currentStatus: 'in_progress',
            nextStatus: 'en_route',
          },
          SENTINEL_TIMESTAMP,
        ),
      /Invalid field worker transition/,
    );

    assert.throws(
      () =>
        buildDispatchCompletionPayload(
          {
            dispatchId: 'disp-1',
            currentStatus: 'in_progress',
            completionNotes: '     ',
          },
          SENTINEL_TIMESTAMP,
        ),
      /Completion notes must be between 5 and 2000/,
    );

    // Rejected dispatch returned by officer to 'in_progress' allows rework notes and resubmission
    const reworkNote = buildWorkerProgressPayload(
      {
        dispatchId: 'disp-rework',
        currentStatus: 'in_progress',
        notes: 'Re-inspected feeder line per officer review.',
      },
      SENTINEL_TIMESTAMP,
    );
    assert.deepEqual(reworkNote, {
      notes: 'Re-inspected feeder line per officer review.',
      updatedAt: SENTINEL_TIMESTAMP,
    });

    const resubmission = buildDispatchCompletionPayload(
      {
        dispatchId: 'disp-rework',
        currentStatus: 'in_progress',
        completionNotes: 'Confirmed 231V balanced load across all phases.',
        notes: 'Inspection checklist attached in text log.',
      },
      SENTINEL_TIMESTAMP,
    );
    assert.deepEqual(resubmission, {
      status: 'completed',
      completionNotes: 'Confirmed 231V balanced load across all phases.',
      completedAt: SENTINEL_TIMESTAMP,
      notes: 'Inspection checklist attached in text log.',
      updatedAt: SENTINEL_TIMESTAMP,
    });
    assert.equal('verificationStatus' in resubmission, false);
    assert.equal('verifiedByUid' in resubmission, false);
    assert.equal('verifiedAt' in resubmission, false);
  });
});
