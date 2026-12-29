import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { describe, it } from 'node:test';
import {
  buildCitizenAssistantDeterministic,
  buildDepartmentPerformanceSummaryDeterministic,
  buildOfficerComplaintSummaryDeterministic,
  classifyComplaintDeterministic,
  recommendPriorityDeterministic,
} from '../src/features/ai/cityAiEngine.ts';
import {
  getAiProviderStatus,
  isCitizenAiAuthorized,
  isOfficerAiAuthorized,
  runCitizenAssistant,
  runComplaintClassification,
  runDepartmentPerformanceSummary,
  runOfficerComplaintSummary,
  runPriorityRecommendation,
} from '../src/features/ai/cityAiService.ts';

const FIXED_NOW = () => new Date('2026-12-29T06:30:00.000Z');

function sampleComplaint(overrides = {}) {
  return {
    complaintId: 'cmp-101',
    citizenUid: 'citizen-uid-1',
    citizenName: 'Ravi Kumar',
    title: 'Sparking streetlight pole near school junction',
    category: 'Streetlights',
    description:
      'Live wire hanging from damaged streetlight pole near Patamata school gate since yesterday.',
    location: 'Patamata High School Road, Vijayawada',
    latitude: 16.498,
    longitude: 80.665,
    status: 'in_review',
    createdAt: null,
    updatedAt: null,
    ...overrides,
  };
}

function sampleDispatch(overrides = {}) {
  return {
    dispatchId: 'dsp-201',
    incidentId: 'cmp-101',
    title: 'Repair streetlight pole',
    departmentId: 'citypulse_test_engineering',
    assignedWorkerUid: 'worker-uid-1',
    status: 'in_progress',
    priority: 'high',
    location: 'Patamata High School Road',
    ward: 'Ward 14',
    assignedUnit: 'Crew A',
    notes: null,
    completionNotes: null,
    completedAt: null,
    verificationStatus: null,
    verifiedByUid: null,
    verifiedAt: null,
    createdByUid: 'officer-uid-1',
    createdAt: null,
    updatedAt: null,
    ...overrides,
  };
}

describe('CityPulse AI Intelligence Module', () => {
  it('classifies Vijayawada complaints across civic categories, issue types, and departments', () => {
    const road = classifyComplaintDeterministic({
      title: 'Deep pothole near Benz Circle',
      description: 'Large asphalt cave-in slowing NH-16 vehicles.',
      location: 'Benz Circle, Vijayawada',
    });
    assert.equal(road.suggestedCategory, 'Roads');
    assert.equal(road.departmentCode, 'engineering_roads');
    assert.match(road.issueType, /Pothole/i);

    const traffic = classifyComplaintDeterministic({
      title: 'Traffic signal failure at MG Road',
      description: 'Red light dead causing peak-hour gridlock.',
      location: 'MG Road',
    });
    assert.equal(traffic.suggestedCategory, 'Traffic');
    assert.equal(traffic.departmentCode, 'traffic_mobility');

    const water = classifyComplaintDeterministic({
      title: 'Burst drinking water pipe in One Town',
      description: 'Water main break flooding lane with muddy water.',
      location: 'One Town',
    });
    assert.equal(water.suggestedCategory, 'Water Supply');
    assert.equal(water.departmentCode, 'water_supply');

    const waste = classifyComplaintDeterministic({
      title: 'Overflowing garbage bin',
      description: 'Uncollected trash pile outside Autonagar market.',
      location: 'Autonagar',
    });
    assert.equal(waste.suggestedCategory, 'Waste Management');
    assert.equal(waste.departmentCode, 'solid_waste');

    const unknown = classifyComplaintDeterministic({
      title: 'Request municipal record clarification',
      description: 'General inquiry with no hazard keywords.',
      declaredCategory: 'Other',
    });
    assert.equal(unknown.suggestedCategory, 'Other');
    assert.equal(unknown.departmentCode, 'municipal_general');
  });

  it('recommends dispatch priorities accurately based on hazard and urgency signals', () => {
    const critical = recommendPriorityDeterministic({
      title: 'Live wire sparking outside hospital',
      description: 'Exposed cable sparked near ambulance entry gate causing safety danger.',
      category: 'Public Safety',
    });
    assert.equal(critical.recommendedPriority, 'critical');
    assert.ok(critical.urgencyScore >= 70);
    assert.ok(critical.safetyFlags.length >= 2);

    const high = recommendPriorityDeterministic({
      title: 'Severe waterlogging at Benz Circle',
      description: 'Stormwater drain overflow flooded major road junction.',
      category: 'Drainage',
    });
    assert.ok(
      high.recommendedPriority === 'high' || high.recommendedPriority === 'critical',
    );

    const routine = recommendPriorityDeterministic({
      title: 'Minor nameplate faded on side lane',
      description: 'Paint on lane marker signboard is slightly faded over time.',
      category: 'Other',
    });
    assert.equal(routine.recommendedPriority, 'normal');
  });

  it('builds factual Officer complaint summaries with permitted transitions only and zero auto-mutations', () => {
    const summary = buildOfficerComplaintSummaryDeterministic({
      complaint: sampleComplaint({ status: 'submitted' }),
      linkedDispatch: null,
    });
    assert.equal(summary.complaintId, 'cmp-101');
    assert.match(summary.locationCoverage, /Geolocated \(16\.4980, 80\.6650\)/);
    assert.deepEqual(summary.suggestedNextActions, ['in_review', 'rejected']);
    assert.match(summary.advisoryNote, /explicit Department Officer approval/i);
  });

  it('separates Citizen AI Assistant intents without appending unrelated category or submission tips', () => {
    // 1. Observed status/resolution question on selected complaint:
    // Must explain status/resolution ONLY, with zero Suggested Category or submission tips.
    const resolvedStatus = buildCitizenAssistantDeterministic({
      question: 'Explain the status and resolution of this complaint',
      ownSelectedComplaint: {
        complaintId: 'complaint-sample-001',
        title: 'UAT Test – Road Issue',
        category: 'Roads',
        status: 'resolved',
        location: 'Benz Circle, Vijayawada',
      },
    });
    assert.equal(resolvedStatus.intent, 'status_tracking');
    assert.match(resolvedStatus.answer, /complaint-sample-001/);
    assert.match(resolvedStatus.answer, /Resolved/);
    assert.match(resolvedStatus.answer, /Submitted → In Review → Assigned → In Progress → Resolved/);
    assert.equal(resolvedStatus.recommendedCategory, null);
    assert.equal(resolvedStatus.recommendedIssueType, null);
    assert.equal(resolvedStatus.recommendedDepartment, null);
    assert.equal(resolvedStatus.recommendationConfidence, null);
    assert.deepEqual(resolvedStatus.checklist, []);

    // 2. Categorization question on complaint draft:
    // Must return category, issue type, department routing, and confidence without submission tips.
    const categorization = buildCitizenAssistantDeterministic({
      question: 'What category fits my issue?',
      draftTitle: 'Clogged stormwater drain overflowing',
      draftDescription: 'Blocked drain flooding Patamata street after rain.',
      draftLocation: 'Patamata',
    });
    assert.equal(categorization.intent, 'categorization');
    assert.equal(categorization.recommendedCategory, 'Drainage');
    assert.ok(categorization.recommendedIssueType);
    assert.match(categorization.recommendedDepartment ?? '', /Drainage/i);
    assert.ok(['high', 'medium', 'low'].includes(categorization.recommendationConfidence));
    assert.deepEqual(categorization.checklist, []);
    assert.match(categorization.scopeNotice, /Citizen-scoped guidance only/i);

    // 3. Submission guidance question:
    // Must return location, safety details, description, and GPS tips with no category suggestion.
    const guidance = buildCitizenAssistantDeterministic({
      question: 'What details help officers resolve complaints faster?',
    });
    assert.equal(guidance.intent, 'submission_guidance');
    assert.equal(guidance.recommendedCategory, null);
    assert.equal(guidance.recommendedIssueType, null);
    assert.equal(guidance.recommendedDepartment, null);
    assert.equal(guidance.recommendationConfidence, null);
    assert.equal(guidance.checklist.length, 4);
    assert.ok(guidance.checklist.some((tip) => /location/i.test(tip)));
    assert.ok(guidance.checklist.some((tip) => /safety/i.test(tip)));
    assert.ok(guidance.checklist.some((tip) => /description/i.test(tip)));
    assert.ok(guidance.checklist.some((tip) => /gps/i.test(tip)));

    // 4. General CityPulse usage help: no category card, no submission tips.
    const usage = buildCitizenAssistantDeterministic({
      question: 'How does CityPulse work?',
    });
    assert.equal(usage.intent, 'general_help');
    assert.equal(usage.recommendedCategory, null);
    assert.deepEqual(usage.checklist, []);
  });

  it('returns status_tracking with null recommendedCategory and empty checklist through runCitizenAssistant for the exact reported prompt', async () => {
    const res = await runCitizenAssistant(
      { uid: 'citizen-uid-1', role: 'citizen', accountStatus: 'active' },
      {
        question: 'Explain the status and resolution of this complaint.',
        ownSelectedComplaint: {
          complaintId: 'complaint-sample-001',
          title: 'UAT Test – Road Issue',
          category: 'Roads',
          status: 'resolved',
          location: 'Benz Circle, Vijayawada, Andhra Pradesh, India',
        },
      },
      { proxyUrl: null, now: FIXED_NOW },
    );

    assert.equal(res.ok, true);
    assert.equal(res.task, 'citizen_assistant');
    assert.equal(res.provenance.provider, 'fallback');
    assert.equal(res.provenance.mode, 'local_fallback');
    assert.equal(res.provenance.advisoryOnly, true);
    assert.equal(res.provenance.humanApprovalRequired, true);
    assert.equal(res.data.intent, 'status_tracking');
    assert.equal(res.data.recommendedCategory, null);
    assert.equal(res.data.recommendedIssueType, null);
    assert.equal(res.data.recommendedDepartment, null);
    assert.equal(res.data.recommendationConfidence, null);
    assert.deepEqual(res.data.checklist, []);
    assert.match(res.data.answer, /complaint-sample-001/);
    assert.match(res.data.answer, /Resolved/);
  });

  it('generates grounded Department Performance AI summaries and avoids fake stats on empty datasets', () => {
    const populated = buildDepartmentPerformanceSummaryDeterministic({
      role: 'department_officer',
      departmentId: 'citypulse_test_engineering',
      complaints: [
        sampleComplaint({ status: 'resolved' }),
        sampleComplaint({
          complaintId: 'cmp-102',
          category: 'Roads',
          status: 'in_review',
          title: 'Highway pothole',
        }),
      ],
      dispatches: [
        sampleDispatch({ status: 'completed' }),
        sampleDispatch({ dispatchId: 'dsp-202', status: 'resolved' }),
      ],
      departments: [
        {
          departmentId: 'citypulse_test_engineering',
          name: 'Test Engineering Department',
          code: 'ENG',
        },
      ],
      dispatchScope: 'department_officer',
    });
    assert.equal(populated.emptyDataset, false);
    assert.equal(populated.complaintTotals.total, 2);
    assert.equal(populated.complaintTotals.resolutionRatePct, 50);
    assert.equal(populated.dispatchTotals.awaitingVerification, 1);
    assert.equal(populated.dispatchTotals.verifiedResolved, 1);
    assert.match(populated.scopeLabel, /Test Engineering Department/);

    const empty = buildDepartmentPerformanceSummaryDeterministic({
      role: 'super_admin',
      departmentId: null,
      complaints: [],
      dispatches: [],
      dispatchScope: 'super_admin',
    });
    assert.equal(empty.emptyDataset, true);
    assert.equal(empty.complaintTotals.resolutionRatePct, null);
    assert.match(empty.executiveSummary, /No synthetic metrics/i);
  });

  it('enforces Firebase role-based access control on all AI service entry points', async () => {
    assert.equal(isOfficerAiAuthorized({ role: 'citizen', accountStatus: 'active' }), false);
    assert.equal(isOfficerAiAuthorized({ role: 'field_worker', accountStatus: 'active' }), false);
    assert.equal(isOfficerAiAuthorized({ role: 'department_officer', accountStatus: 'deactivated' }), false);
    assert.equal(isOfficerAiAuthorized({ role: 'department_officer', accountStatus: 'active' }), true);
    assert.equal(isOfficerAiAuthorized({ role: 'super_admin', accountStatus: 'active' }), true);

    assert.equal(isCitizenAiAuthorized({ role: 'field_worker', accountStatus: 'active' }), false);
    assert.equal(isCitizenAiAuthorized({ role: 'citizen', accountStatus: 'active' }), true);

    const citizenOfficerCall = await runOfficerComplaintSummary(
      { role: 'citizen', accountStatus: 'active' },
      { complaint: sampleComplaint() },
    );
    assert.equal(citizenOfficerCall.ok, false);
    assert.equal(citizenOfficerCall.code, 'unauthorized');

    const workerPriorityCall = await runPriorityRecommendation(
      { role: 'field_worker', accountStatus: 'active' },
      { title: 'Broken pole', description: 'Live cable hazard' },
    );
    assert.equal(workerPriorityCall.ok, false);
    assert.equal(workerPriorityCall.code, 'unauthorized');

    const crossDeptCall = await runDepartmentPerformanceSummary(
      {
        role: 'department_officer',
        accountStatus: 'active',
        departmentId: 'dept_a',
      },
      {
        role: 'department_officer',
        departmentId: 'dept_b',
        complaints: [],
        dispatches: [],
        dispatchScope: 'department_officer',
      },
    );
    assert.equal(crossDeptCall.ok, false);
    assert.equal(crossDeptCall.code, 'unauthorized');
  });

  it('supports Claude and Gemini authenticated gateway calls and safely falls back when unavailable', async () => {
    const defaultStatus = getAiProviderStatus({ proxyUrl: null });
    assert.equal(defaultStatus.activeProvider, 'fallback');
    assert.equal(defaultStatus.mode, 'local_fallback');

    let claudeHeader = '';
    const claudeResult = await runComplaintClassification(
      {
        title: 'Broken water pipe on MG Road',
        description: 'Drinking water leaking continuously.',
      },
      {
        proxyUrl: 'https://ai-gateway.example.test',
        preferredProvider: 'claude',
        getIdToken: async () => 'signed-firebase-token',
        now: FIXED_NOW,
        fetchImpl: async (_url, init) => {
          claudeHeader = init.headers.Authorization;
          const body = JSON.parse(init.body);
          assert.equal(body.provider, 'claude');
          return {
            ok: true,
            status: 200,
            json: async () => ({
              result: {
                suggestedCategory: 'Water Supply',
                issueType: 'Main Pipeline Leak',
                departmentCode: 'water_supply',
                departmentName: 'Municipal Water Supply',
                confidence: 'high',
                matchedSignals: ['water pipe', 'leaking'],
                rationale: 'Water pipe leakage reported.',
              },
            }),
          };
        },
      },
    );
    assert.equal(claudeResult.ok, true);
    assert.equal(claudeHeader, 'Bearer signed-firebase-token');
    assert.equal(claudeResult.provenance.provider, 'claude');
    assert.equal(claudeResult.provenance.mode, 'external_ai');
    assert.equal(claudeResult.provenance.advisoryOnly, true);

    const geminiResult = await runCitizenAssistant(
      { role: 'citizen', accountStatus: 'active' },
      { question: 'How do I track my complaint?' },
      {
        proxyUrl: 'https://ai-gateway.example.test',
        preferredProvider: 'gemini',
        now: FIXED_NOW,
        fetchImpl: async (_url, init) => {
          const body = JSON.parse(init.body);
          assert.equal(body.provider, 'gemini');
          return {
            ok: true,
            status: 200,
            json: async () => ({
              intent: 'status_tracking',
              answer: 'Check My Complaints for officer-verified status updates.',
              recommendedCategory: 'Other',
              recommendedIssueType: 'General',
              checklist: ['Include a Vijayawada landmark'],
              scopeNotice: 'Citizen-scoped guidance.',
            }),
          };
        },
      },
    );
    assert.equal(geminiResult.ok, true);
    assert.equal(geminiResult.provenance.provider, 'gemini');
    assert.equal(geminiResult.provenance.mode, 'external_ai');
    assert.equal(geminiResult.data.intent, 'status_tracking');
    assert.equal(geminiResult.data.recommendedCategory, null);
    assert.deepEqual(geminiResult.data.checklist, []);

    const fallbackAfter500 = await runPriorityRecommendation(
      { role: 'department_officer', accountStatus: 'active' },
      {
        title: 'Live wire sparking near school',
        description: 'Exposed electrical cable damaged near school gate.',
      },
      {
        proxyUrl: 'https://ai-gateway.example.test',
        preferredProvider: 'claude',
        now: FIXED_NOW,
        fetchImpl: async () => ({
          ok: false,
          status: 503,
          json: async () => ({}),
        }),
      },
    );
    assert.equal(fallbackAfter500.ok, true);
    assert.equal(fallbackAfter500.provenance.provider, 'fallback');
    assert.equal(fallbackAfter500.provenance.mode, 'local_fallback');
    assert.equal(fallbackAfter500.provenance.humanApprovalRequired, true);
    assert.match(fallbackAfter500.provenance.fallbackReason ?? '', /503/);
    assert.equal(fallbackAfter500.data.recommendedPriority, 'critical');
  });

  it('never embeds Claude, Gemini, or OpenAI API keys in frontend AI modules', async () => {
    const aiDir = new URL('../src/features/ai/', import.meta.url);
    const files = await fs.readdir(aiDir);
    for (const file of files) {
      const content = await fs.readFile(new URL(file, aiDir), 'utf8');
      assert.doesNotMatch(
        content,
        /VITE_(ANTHROPIC|CLAUDE|GEMINI|OPENAI|GOOGLE_AI)_/i,
      );
      assert.doesNotMatch(content, /(sk-ant-|AIzaSy[0-9A-Za-z_-]{20})/);
    }
  });
});
