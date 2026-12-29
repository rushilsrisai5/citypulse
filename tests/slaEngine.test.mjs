import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { describe, it } from 'node:test';
import {
  buildEscalationAcknowledgment,
  classifyAgingBucket,
  createDemoSlaPolicy,
  DEFAULT_DEMO_SLA_POLICY,
  DEFAULT_SLA_FILTERS,
  evaluateAllComplaintsSla,
  evaluateComplaintSla,
  filterEvaluatedSlaRecords,
  formatComplaintAge,
  isOfficerSlaAuthorized,
  summarizeSlaDashboard,
} from '../src/features/sla/slaEngine.ts';

const NOW_ISO = '2026-12-29T07:00:00.000Z';
const NOW_MS = Date.parse(NOW_ISO);

function fakeTs(iso) {
  const ms = Date.parse(iso);
  return {
    toMillis: () => ms,
    toDate: () => new Date(ms),
  };
}

function hoursAgoTs(hours) {
  return fakeTs(new Date(NOW_MS - hours * 3600 * 1000).toISOString());
}

function makeComplaint(overrides = {}) {
  return {
    complaintId: 'cmp-sla-1',
    citizenUid: 'citizen-1',
    citizenName: 'Test Resident',
    title: 'Pipeline leak on MG Road',
    category: 'Water Supply',
    description: 'Continuous water main leakage.',
    location: 'MG Road, Vijayawada',
    latitude: 16.5062,
    longitude: 80.648,
    status: 'in_review',
    createdAt: hoursAgoTs(10),
    updatedAt: hoursAgoTs(2),
    ...overrides,
  };
}

function makeDispatch(overrides = {}) {
  return {
    dispatchId: 'dsp-sla-1',
    incidentId: 'cmp-sla-1',
    title: 'Repair main',
    departmentId: 'water_supply',
    assignedWorkerUid: 'worker-1',
    status: 'in_progress',
    priority: 'high',
    location: 'MG Road',
    ward: null,
    assignedUnit: null,
    notes: null,
    completionNotes: null,
    completedAt: null,
    verificationStatus: null,
    verifiedByUid: null,
    verifiedAt: null,
    createdByUid: 'officer-1',
    createdAt: hoursAgoTs(5),
    updatedAt: hoursAgoTs(2),
    ...overrides,
  };
}

describe('CityPulse Complaint SLA & Escalation Engine', () => {
  it('classifies exact SLA boundaries for response (Submitted) and resolution targets cleanly', () => {
    // Default Water Supply targets: response 4h, resolution 24h, dueSoonRatio 0.75
    const policy = DEFAULT_DEMO_SLA_POLICY;
    assert.equal(policy.isDemoConfig, true);

    // 1. On Track (< 75% of 24h resolution target = 17.9h)
    const onTrack = evaluateComplaintSla(
      makeComplaint({ status: 'in_review', createdAt: hoursAgoTs(17.9) }),
      null,
      policy,
      NOW_MS,
    );
    assert.equal(onTrack.slaStatus, 'On Track');
    assert.equal(onTrack.targetKind, 'resolution');
    assert.equal(onTrack.escalation.level, 'none');

    // 2. Boundary: exactly 75% (18h of 24h) -> Due Soon
    const dueSoonAt75 = evaluateComplaintSla(
      makeComplaint({ status: 'in_review', createdAt: hoursAgoTs(18) }),
      null,
      policy,
      NOW_MS,
    );
    assert.equal(dueSoonAt75.slaStatus, 'Due Soon');
    assert.equal(dueSoonAt75.escalation.level, 'watch');

    // 3. Boundary: exactly 100% (24h of 24h) -> still Due Soon (breaches above 100%)
    const dueSoonAt100 = evaluateComplaintSla(
      makeComplaint({ status: 'in_progress', createdAt: hoursAgoTs(24) }),
      null,
      policy,
      NOW_MS,
    );
    assert.equal(dueSoonAt100.slaStatus, 'Due Soon');

    // 4. Overdue (> 100%: 24.5h of 24h)
    const overdueRes = evaluateComplaintSla(
      makeComplaint({ status: 'assigned', createdAt: hoursAgoTs(24.5) }),
      null,
      policy,
      NOW_MS,
    );
    assert.equal(overdueRes.slaStatus, 'Overdue');
    assert.equal(overdueRes.escalation.level, 'escalate');
    assert.equal(overdueRes.escalation.breachHours, 0.5);
    assert.match(overdueRes.escalation.reason, /exceeded 24h demo resolution target/i);

    // 5. Submitted status uses 4h response target: 5h old -> Overdue
    const overdueResp = evaluateComplaintSla(
      makeComplaint({ status: 'submitted', createdAt: hoursAgoTs(5) }),
      null,
      policy,
      NOW_MS,
    );
    assert.equal(overdueResp.targetKind, 'response');
    assert.equal(overdueResp.applicableTargetHours, 4);
    assert.equal(overdueResp.slaStatus, 'Overdue');

    // 6. Resolved complaint -> Resolved regardless of age
    const resolved = evaluateComplaintSla(
      makeComplaint({ status: 'resolved', createdAt: hoursAgoTs(200) }),
      null,
      policy,
      NOW_MS,
    );
    assert.equal(resolved.slaStatus, 'Resolved');
    assert.equal(resolved.escalation.level, 'none');
  });

  it('supports configurable category target overrides and clamps invalid inputs', () => {
    const custom = createDemoSlaPolicy({
      Roads: { responseTargetHours: 6, resolutionTargetHours: 48 },
      Traffic: { responseTargetHours: -5, resolutionTargetHours: 2 },
    });
    assert.equal(custom.targetsByCategory.Roads.responseTargetHours, 6);
    assert.equal(custom.targetsByCategory.Roads.resolutionTargetHours, 48);
    // Invalid negative response falls back cleanly, preserving resolution >= response
    assert.equal(custom.targetsByCategory.Traffic.responseTargetHours, 4);
    assert.ok(
      custom.targetsByCategory.Traffic.resolutionTargetHours >=
        custom.targetsByCategory.Traffic.responseTargetHours,
    );
  });

  it('handles missing timestamps, clock-skew timestamps, and IST timezone formatting safely', () => {
    // UTC 2026-12-28T20:00:00Z = Dec 29 01:30:00 am IST
    const istCrossDay = evaluateComplaintSla(
      makeComplaint({ createdAt: fakeTs('2026-12-28T20:00:00.000Z') }),
      null,
      DEFAULT_DEMO_SLA_POLICY,
      NOW_MS,
    );
    assert.match(istCrossDay.submittedAtIst ?? '', /29 Dec, 2026.*IST/);

    // Missing / pending timestamp
    const pending = evaluateComplaintSla(
      makeComplaint({ createdAt: null }),
      null,
      DEFAULT_DEMO_SLA_POLICY,
      NOW_MS,
    );
    assert.equal(pending.ageHours, null);
    assert.equal(pending.ageFormatted, 'Timestamp pending');
    assert.equal(pending.slaStatus, 'Timestamp Pending');
    assert.equal(pending.agingBucket, 'missing_timestamp');

    // Future clock skew clamped to 0h (On Track, never negative)
    const future = evaluateComplaintSla(
      makeComplaint({ createdAt: hoursAgoTs(-2) }),
      null,
      DEFAULT_DEMO_SLA_POLICY,
      NOW_MS,
    );
    assert.equal(future.ageHours, 0);
    assert.equal(future.slaStatus, 'On Track');

    assert.equal(formatComplaintAge(0.5), '30m');
    assert.equal(formatComplaintAge(30), '1d 6h');
    assert.equal(classifyAgingBucket(12), 'under_24h');
    assert.equal(classifyAgingBucket(48), '24h_to_72h');
    assert.equal(classifyAgingBucket(96), '3d_to_7d');
    assert.equal(classifyAgingBucket(200), 'over_7d');
  });

  it('filters by department, category, official priority, status, SLA status, date range, and computes dashboard rollups', () => {
    const complaints = [
      makeComplaint({ complaintId: 'c1', category: 'Water Supply', status: 'assigned', createdAt: hoursAgoTs(30) }),
      makeComplaint({ complaintId: 'c2', category: 'Roads', status: 'submitted', createdAt: hoursAgoTs(10) }),
      makeComplaint({ complaintId: 'c3', category: 'Roads', status: 'resolved', createdAt: hoursAgoTs(100) }),
      makeComplaint({ complaintId: 'c4', category: 'Traffic', status: 'in_review', createdAt: null }),
    ];
    const dispatches = [
      makeDispatch({ dispatchId: 'd1', incidentId: 'c1', departmentId: 'water_supply', priority: 'critical' }),
    ];

    const evaluated = evaluateAllComplaintsSla(
      complaints,
      dispatches,
      DEFAULT_DEMO_SLA_POLICY,
      NOW_MS,
    );
    // Overdue comes first in default sort order
    assert.equal(evaluated[0].complaint.complaintId, 'c1');

    const byDept = filterEvaluatedSlaRecords(
      evaluated,
      { ...DEFAULT_SLA_FILTERS, departmentId: 'water_supply', priority: 'critical' },
      NOW_MS,
    );
    assert.deepEqual(byDept.map((r) => r.complaint.complaintId), ['c1']);

    const unassignedLast24 = filterEvaluatedSlaRecords(
      evaluated,
      { ...DEFAULT_SLA_FILTERS, departmentId: 'unassigned', priority: 'unassigned', dateRange: '24h' },
      NOW_MS,
    );
    assert.deepEqual(unassignedLast24.map((r) => r.complaint.complaintId), ['c2']);

    const summary = summarizeSlaDashboard(evaluated, DEFAULT_DEMO_SLA_POLICY, [
      { departmentId: 'water_supply', name: 'Municipal Water Supply', code: 'WTR' },
    ]);
    assert.equal(summary.totalMonitored, 4);
    assert.equal(summary.overdueCount, 1);
    assert.equal(summary.dueSoonCount, 1);
    assert.equal(summary.resolvedCount, 1);
    assert.equal(summary.missingTimestampCount, 1);
    // Active timestamps = 30h (c1) & 10h (c2) => avg = 20h (c3 resolved, c4 missing excluded cleanly)
    assert.equal(summary.avgActiveAgeHours, 20);
    assert.equal(summary.departmentSummaries[0].departmentLabel, 'Municipal Water Supply');

    // Empty dataset check
    const emptySummary = summarizeSlaDashboard([], DEFAULT_DEMO_SLA_POLICY);
    assert.equal(emptySummary.totalMonitored, 0);
    assert.equal(emptySummary.avgActiveAgeHours, null);
  });

  it('enforces officer/super_admin RBAC for SLA viewing and manual acknowledgment without auto-mutating complaints', async () => {
    assert.equal(isOfficerSlaAuthorized({ role: 'citizen', accountStatus: 'active' }), false);
    assert.equal(isOfficerSlaAuthorized({ role: 'field_worker', accountStatus: 'active' }), false);
    assert.equal(isOfficerSlaAuthorized({ role: 'department_officer', accountStatus: 'deactivated' }), false);
    assert.equal(isOfficerSlaAuthorized({ role: 'department_officer', accountStatus: 'active' }), true);
    assert.equal(isOfficerSlaAuthorized({ role: 'super_admin', accountStatus: 'active' }), true);

    const originalComplaint = makeComplaint({ status: 'in_review', createdAt: hoursAgoTs(30) });
    const snapshotBefore = JSON.stringify(originalComplaint);
    const overdue = evaluateComplaintSla(
      originalComplaint,
      null,
      DEFAULT_DEMO_SLA_POLICY,
      NOW_MS,
    );

    assert.throws(() =>
      buildEscalationAcknowledgment(
        { uid: 'c1', role: 'citizen', accountStatus: 'active' },
        overdue,
        'Should be denied',
      ),
    );
    assert.throws(() =>
      buildEscalationAcknowledgment(
        { uid: 'w1', role: 'field_worker', accountStatus: 'active' },
        overdue,
        'Should be denied',
      ),
    );

    const ack = buildEscalationAcknowledgment(
      { uid: 'officer-1', email: 'officer@vijayawada.gov.in', role: 'department_officer', accountStatus: 'active' },
      overdue,
      'Escalated for morning crew check',
      () => new Date(NOW_MS),
    );
    assert.equal(ack.complaintId, originalComplaint.complaintId);
    assert.equal(ack.acknowledgedByUid, 'officer-1');
    // Original complaint object remains completely unchanged (human-approval only)
    assert.equal(JSON.stringify(originalComplaint), snapshotBefore);

    // Route & nav protection verification
    const appSource = await fs.readFile(new URL('../src/App.tsx', import.meta.url), 'utf8');
    assert.match(appSource, /path="\/sla-monitoring"[\s\S]*allowedRoles=\{OFFICER_ROLES\}/);
  });
});
