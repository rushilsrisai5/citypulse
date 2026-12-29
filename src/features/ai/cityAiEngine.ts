import type { ComplaintCategory } from '../complaints/types.ts';
import { OFFICER_ALLOWED_TRANSITIONS } from '../complaints/types.ts';
import {
  summarizeComplaintsForReport,
  summarizeDispatchesForReport,
} from '../civic/domainAggregators.ts';
import { COMPLAINT_CATEGORIES } from '../complaints/types.ts';
import type { DispatchPriority } from '../dispatches/types.ts';
import type {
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

interface CategoryRule {
  category: ComplaintCategory;
  departmentCode: string;
  departmentName: string;
  defaultIssueType: string;
  subtypes: Array<{ pattern: RegExp; label: string }>;
  strongTerms: RegExp[];
  supportingTerms: RegExp[];
}

const CATEGORY_RULES: readonly CategoryRule[] = [
  {
    category: 'Roads',
    departmentCode: 'engineering_roads',
    departmentName: 'Engineering & Roads Maintenance',
    defaultIssueType: 'Road Surface & Pothole Damage',
    subtypes: [
      { pattern: /\b(pothole|crater|cave-?in|sinkhole)\b/i, label: 'Pothole / Pavement Cave-In' },
      { pattern: /\b(manhole cover|open manhole|damaged footpath|median)\b/i, label: 'Open Manhole / Road Fixture Damage' },
      { pattern: /\b(asphalt|resurfacing|crack|uneven road|road repair)\b/i, label: 'Road Surface Deterioration' },
    ],
    strongTerms: [
      /\b(pothole|potholes|road damage|asphalt|cave-?in|sinkhole|bitumen|carriageway)\b/i,
      /\b(footpath|pavement|speed breaker|median|bridge deck|culvert)\b/i,
    ],
    supportingTerms: [/\b(road|street|lane|highway|nh-?16|nh-?65|junction)\b/i],
  },
  {
    category: 'Traffic',
    departmentCode: 'traffic_mobility',
    departmentName: 'Traffic & Urban Mobility Control',
    defaultIssueType: 'Signal Malfunction & Corridor Congestion',
    subtypes: [
      { pattern: /\b(traffic light|signal|red light|blinking signal|controller)\b/i, label: 'Traffic Signal Failure' },
      { pattern: /\b(gridlock|congestion|bottleneck|jam|queue|chokepoint)\b/i, label: 'Corridor Congestion Bottleneck' },
      { pattern: /\b(illegal parking|encroachment|wrong-?way|diversion)\b/i, label: 'Lane Obstruction / Illegal Parking' },
    ],
    strongTerms: [
      /\b(traffic signal|traffic light|gridlock|bottleneck|traffic jam|signal failure|signage)\b/i,
      /\b(peak-?hour|vehicle queue|wrong-?way|intersection blocked|benz circle jam)\b/i,
    ],
    supportingTerms: [/\b(traffic|commuters|vehicles|flyover|rotary|corridor)\b/i],
  },
  {
    category: 'Water Supply',
    departmentCode: 'water_supply',
    departmentName: 'Municipal Water Supply & Distribution',
    defaultIssueType: 'Pipeline Leak & Distribution Interruption',
    subtypes: [
      { pattern: /\b(burst|main break|pipe leak|leaking pipe|water main)\b/i, label: 'Water Main / Pipeline Leak' },
      { pattern: /\b(contaminated|dirty water|muddy water|sewage mixing|foul smell)\b/i, label: 'Suspected Water Contamination' },
      { pattern: /\b(no water|low pressure|dry tap|supply cut|tanker)\b/i, label: 'Low Pressure / Supply Disruption' },
    ],
    strongTerms: [
      /\b(water leak|pipe burst|water main|drinking water|low pressure|no water supply|contaminated water)\b/i,
      /\b(tap water|overhead tank|reservoir valve|pipeline)\b/i,
    ],
    supportingTerms: [/\b(water|supply|valve|tanker|borewell|turbidity)\b/i],
  },
  {
    category: 'Drainage',
    departmentCode: 'stormwater_drainage',
    departmentName: 'Stormwater & Underground Drainage',
    defaultIssueType: 'Blocked Drain & Urban Waterlogging',
    subtypes: [
      { pattern: /\b(waterlogging|flooded|submerged|inundat|stagnant)\b/i, label: 'Roadway Flooding / Waterlogging' },
      { pattern: /\b(sewer|sewage|overflowing drain|backflow)\b/i, label: 'Sewer / Drain Overflow' },
      { pattern: /\b(silt|clogged|choked|blocked drain|stormwater)\b/i, label: 'Choked Stormwater Drain' },
    ],
    strongTerms: [
      /\b(waterlogging|drainage|clogged drain|blocked drain|sewer|sewage|stormwater|stagnant water|overflowing drain)\b/i,
      /\b(silt|nala|canal overflow|rainwater stagnation|manhole overflow)\b/i,
    ],
    supportingTerms: [/\b(drain|flood|monsoon|mosquito breeding|sludge)\b/i],
  },
  {
    category: 'Waste Management',
    departmentCode: 'solid_waste',
    departmentName: 'Sanitation & Solid Waste Operations',
    defaultIssueType: 'Uncollected Solid Waste & Bin Overflow',
    subtypes: [
      { pattern: /\b(garbage burning|burning waste|smoke|toxic dump)\b/i, label: 'Open Waste Burning Hazard' },
      { pattern: /\b(medical waste|biohazard|dead animal|carcass)\b/i, label: 'Hazardous / Sanitary Waste' },
      { pattern: /\b(overflowing bin|uncollected|garbage pile|dump|litter|compactor)\b/i, label: 'Uncollected Garbage / Overflowing Bin' },
    ],
    strongTerms: [
      /\b(garbage|solid waste|trash|rubbish|dumping|overflowing bin|sanitation|compactor|waste collection)\b/i,
      /\b(sweeping|transfer station|leachate|foul odor|litter)\b/i,
    ],
    supportingTerms: [/\b(waste|bin|dumper|collection truck|segregation)\b/i],
  },
  {
    category: 'Streetlights',
    departmentCode: 'streetlighting',
    departmentName: 'Public Streetlighting & Electrical Cell',
    defaultIssueType: 'Streetlight Outage & Pole Electrical Fault',
    subtypes: [
      { pattern: /\b(spark|live wire|shock|hanging cable|short circuit|damaged pole)\b/i, label: 'Live Wire / Damaged Electrical Pole' },
      { pattern: /\b(dark|no light|street ?light out|lamp not working|flickering)\b/i, label: 'Streetlight Lamp Outage' },
    ],
    strongTerms: [
      /\b(streetlight|street light|streetlights|lamp post|dark stretch|flickering pole|led fixture)\b/i,
      /\b(electric pole|exposed wire|junction box|no street lighting)\b/i,
    ],
    supportingTerms: [/\b(darkness|bulb|lighting|night visibility|wire)\b/i],
  },
  {
    category: 'Public Safety',
    departmentCode: 'public_safety',
    departmentName: 'Public Safety & Emergency Coordination',
    defaultIssueType: 'Civic Hazard & Public Safety Incident',
    subtypes: [
      { pattern: /\b(fire|gas leak|collapse|electrocut|accident|ambulance)\b/i, label: 'Immediate Life-Safety / Rescue Hazard' },
      { pattern: /\b(fallen tree|broken barrier|unsafe|crime|harass|stray)\b/i, label: 'Public Safety Obstruction / Hazard' },
    ],
    strongTerms: [
      /\b(public safety|fire hazard|gas leak|wall collapse|electrocut|ambulance blocked|fallen tree)\b/i,
      /\b(accident prone|school zone danger|hospital access blocked|emergency hazard)\b/i,
    ],
    supportingTerms: [/\b(danger|unsafe|injury|emergency|police|fire)\b/i],
  },
];

const CRITICAL_HAZARD_PATTERNS: Array<{ pattern: RegExp; flag: string }> = [
  { pattern: /\b(live wire|electrocut|sparking|exposed cable|short circuit)\b/i, flag: 'Exposed electrical hazard reported' },
  { pattern: /\b(fire|gas leak|explosion|smoke)\b/i, flag: 'Fire / toxic gas indicator reported' },
  { pattern: /\b(collapse|sinkhole|cave-?in|structural crack)\b/i, flag: 'Structural failure / cave-in indicator' },
  { pattern: /\b(ambulance|hospital|school|emergency access)\b/i, flag: 'Sensitive facility / emergency corridor proximity' },
  { pattern: /\b(contaminated|sewage mixing|medical waste|biohazard)\b/i, flag: 'Public health / contamination indicator' },
  { pattern: /\b(accident|collision|injured|trapped)\b/i, flag: 'Injury / collision risk indicator' },
];

const HIGH_URGENCY_PATTERNS: Array<{ pattern: RegExp; factor: string }> = [
  { pattern: /\b(overflow|flooded|submerged|waterlogging|burst|main break)\b/i, factor: 'Active service failure or waterlogging' },
  { pattern: /\b(outage|blackout|completely dark|signal dead|signal fail|not working)\b/i, factor: 'Complete asset / utility outage described' },
  { pattern: /\b(blocked|impassable|gridlock|major road|nh-?16|nh-?65|benz circle|mg road|varadhi|bus stand)\b/i, factor: 'Major Vijayawada arterial corridor impacted' },
  { pattern: /\b(urgent|immediate|severe|dangerous|critical|multiple days|since [3-9] days|week)\b/i, factor: 'Extended duration or acute severity stated' },
];

const MODERATE_URGENCY_PATTERNS: Array<{ pattern: RegExp; factor: string }> = [
  { pattern: /\b(pothole|slow leak|low pressure|uncollected|foul smell|flickering|clogged)\b/i, factor: 'Moderate service degradation reported' },
  { pattern: /\b(yesterday|2 days|two days|recurring|frequently)\b/i, factor: 'Recurring or multi-day civic issue' },
];

function normalizeText(value?: string | null): string {
  return typeof value === 'string' ? value.trim() : '';
}

function resolveSubtype(rule: CategoryRule, text: string): string {
  for (const subtype of rule.subtypes) {
    if (subtype.pattern.test(text)) {
      return subtype.label;
    }
  }
  return rule.defaultIssueType;
}

export function classifyComplaintDeterministic(
  input: ComplaintClassificationInput,
): ComplaintClassificationResult {
  const title = normalizeText(input.title);
  const description = normalizeText(input.description);
  const location = normalizeText(input.location);
  const combined = `${title} ${description} ${location}`.trim();

  if (!combined) {
    return {
      suggestedCategory: input.declaredCategory ?? 'Other',
      issueType: 'General Civic Service Request',
      departmentCode: 'municipal_general',
      departmentName: 'Municipal General Grievance Cell',
      confidence: 'low',
      matchedSignals: [],
      matchesDeclaredCategory: input.declaredCategory ? input.declaredCategory === 'Other' : null,
      rationale: 'Insufficient text provided for automated classification.',
    };
  }

  let bestRule: CategoryRule | null = null;
  let bestScore = 0;
  let bestMatches: string[] = [];

  for (const rule of CATEGORY_RULES) {
    let score = 0;
    const matches: string[] = [];

    for (const pattern of rule.strongTerms) {
      const match = combined.match(pattern);
      if (match) {
        score += 3;
        matches.push(match[0]);
      }
    }
    for (const pattern of rule.supportingTerms) {
      const match = combined.match(pattern);
      if (match) {
        score += 1;
        matches.push(match[0]);
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestRule = rule;
      bestMatches = [...new Set(matches.map((m) => m.toLowerCase()))];
    }
  }

  if (!bestRule || bestScore === 0) {
    const fallbackCategory = input.declaredCategory ?? 'Other';
    const matchingFallbackRule = CATEGORY_RULES.find((r) => r.category === fallbackCategory);
    return {
      suggestedCategory: fallbackCategory,
      issueType: matchingFallbackRule?.defaultIssueType ?? 'General Civic Maintenance',
      departmentCode: matchingFallbackRule?.departmentCode ?? 'municipal_general',
      departmentName: matchingFallbackRule?.departmentName ?? 'Municipal General Grievance Cell',
      confidence: 'low',
      matchedSignals: [],
      matchesDeclaredCategory: input.declaredCategory
        ? input.declaredCategory === fallbackCategory
        : null,
      rationale: input.declaredCategory
        ? `No strong domain keywords detected; retained declared category "${input.declaredCategory}".`
        : 'No strong domain keywords matched; routed to Municipal General Grievance Cell for officer review.',
    };
  }

  const confidence = bestScore >= 4 ? 'high' : bestScore >= 2 ? 'medium' : 'low';
  const matchesDeclared = input.declaredCategory
    ? input.declaredCategory === bestRule.category
    : null;

  return {
    suggestedCategory: bestRule.category,
    issueType: resolveSubtype(bestRule, combined),
    departmentCode: bestRule.departmentCode,
    departmentName: bestRule.departmentName,
    confidence,
    matchedSignals: bestMatches,
    matchesDeclaredCategory: matchesDeclared,
    rationale: `Matched ${bestMatches.length} complaint signal(s) (${bestMatches.join(', ')}) pointing to ${bestRule.departmentName}.`,
  };
}

export function recommendPriorityDeterministic(
  input: PriorityRecommendationInput,
): PriorityRecommendationResult {
  const combined = `${normalizeText(input.title)} ${normalizeText(input.description)} ${normalizeText(input.location)}`.trim();

  const safetyFlags: string[] = [];
  const urgencyFactors: string[] = [];
  let score = 20;

  for (const item of CRITICAL_HAZARD_PATTERNS) {
    if (item.pattern.test(combined)) {
      safetyFlags.push(item.flag);
      score += 35;
    }
  }

  for (const item of HIGH_URGENCY_PATTERNS) {
    if (item.pattern.test(combined)) {
      urgencyFactors.push(item.factor);
      score += 18;
    }
  }

  for (const item of MODERATE_URGENCY_PATTERNS) {
    if (item.pattern.test(combined)) {
      urgencyFactors.push(item.factor);
      score += 12;
    }
  }

  if (input.category === 'Public Safety') {
    score += 20;
    urgencyFactors.push('Category is Public Safety');
  } else if (input.category === 'Drainage' || input.category === 'Water Supply') {
    score += 8;
  }

  const cappedScore = Math.min(100, Math.max(10, score));

  let recommendedPriority: DispatchPriority = 'normal';
  if (safetyFlags.length >= 2 || (safetyFlags.length >= 1 && cappedScore >= 70) || cappedScore >= 85) {
    recommendedPriority = 'critical';
  } else if (safetyFlags.length === 1 || cappedScore >= 55) {
    recommendedPriority = 'high';
  } else if (cappedScore >= 32) {
    recommendedPriority = 'moderate';
  }

  const dedupedFlags = [...new Set(safetyFlags)];
  const dedupedFactors = [...new Set(urgencyFactors)];
  const rationaleParts = [...dedupedFlags, ...dedupedFactors];

  return {
    recommendedPriority,
    urgencyScore: cappedScore,
    safetyFlags: dedupedFlags,
    urgencyFactors: dedupedFactors,
    rationale:
      rationaleParts.length > 0
        ? `Advisory priority "${recommendedPriority}" (score ${cappedScore}/100): ${rationaleParts.slice(0, 3).join('; ')}.`
        : `Advisory priority "${recommendedPriority}" (score ${cappedScore}/100): routine civic service request without acute hazard indicators.`,
  };
}

export function buildOfficerComplaintSummaryDeterministic(
  input: OfficerComplaintSummaryInput,
): OfficerComplaintSummaryResult {
  const { complaint, linkedDispatch } = input;
  const classification = classifyComplaintDeterministic({
    title: complaint.title,
    description: complaint.description,
    location: complaint.location,
    declaredCategory: complaint.category,
  });
  const priorityRecommendation = recommendPriorityDeterministic({
    title: complaint.title,
    description: complaint.description,
    location: complaint.location,
    category: complaint.category,
  });

  const cleanDesc = normalizeText(complaint.description);
  const snippet =
    cleanDesc.length > 220 ? `${cleanDesc.slice(0, 217).trimEnd()}...` : cleanDesc;

  const hasCoords =
    typeof complaint.latitude === 'number' &&
    typeof complaint.longitude === 'number';
  const locationCoverage = hasCoords
    ? `Geolocated (${complaint.latitude?.toFixed(4)}, ${complaint.longitude?.toFixed(4)}) at ${complaint.location}`
    : `Text location only: ${complaint.location} (no GPS coordinates attached)`;

  const dispatchNote = linkedDispatch
    ? `Linked dispatch ${linkedDispatch.dispatchId} is currently "${linkedDispatch.status}" (priority: ${linkedDispatch.priority}).`
    : 'No active operational dispatch linked yet.';

  const suggestedNextActions = OFFICER_ALLOWED_TRANSITIONS[complaint.status];

  const categoryAlignmentNote =
    classification.matchesDeclaredCategory === false
      ? `Note: AI classifier signals align more closely with "${classification.suggestedCategory}" (${classification.issueType}) than declared "${complaint.category}".`
      : `Declared category "${complaint.category}" aligns with ${classification.departmentName}.`;

  return {
    complaintId: complaint.complaintId,
    headline: `${classification.issueType} — ${complaint.location}`,
    factualSummary: `Citizen report "${complaint.title}" (${complaint.status}): ${snippet} ${dispatchNote}`,
    locationCoverage,
    classification,
    priorityRecommendation,
    suggestedNextActions,
    advisoryNote: `${categoryAlignmentNote} All status transitions, priority selections, and field worker assignments require explicit Department Officer approval.`,
  };
}

const SUBMISSION_GUIDANCE_CHECKLIST: readonly string[] = [
  'Location: Include a clear Vijayawada street, ward number, or landmark (e.g., Benz Circle, MG Road, Patamata, Autonagar, One Town).',
  'Safety details: Note any immediate hazards such as sparking wires, open manholes, flooded lanes, or blocked emergency access.',
  'Description: State what is damaged or disrupted, when it started, and whether it is continuous or recurring.',
  'GPS coordinates: When available, add accurate Vijayawada coordinates (around 16.5062, 80.6480) so officers can plot the issue on the Digital Twin.',
];

const CITIZEN_STATUS_EXPLANATIONS: Record<
  OfficerComplaintSummaryInput['complaint']['status'],
  string
> = {
  submitted:
    'Your grievance is recorded as "Submitted" in Firestore and is awaiting initial Department Officer review.',
  in_review:
    'Your grievance is in "In Review", meaning a Department Officer is evaluating the details before field dispatch or closure.',
  assigned:
    'Your grievance is "Assigned" to a municipal department field worker under an active operational dispatch.',
  in_progress:
    'Work is "In Progress" on site. Final closure to "Resolved" still requires Department Officer verification after field completion.',
  resolved:
    'Your grievance has reached "Resolved", meaning an authorized Department Officer verified the completed field work and closed the report. Submit a new complaint only if the issue recurs.',
  rejected:
    'Your grievance was marked "Rejected" after officer review and will not receive a field dispatch.',
};

function detectCitizenIntent(
  question: string,
  hasDraft: boolean,
  hasSelectedComplaint: boolean,
): CitizenAssistantIntent {
  const isGuidance =
    /\b(what details|submission|checklist|tips|faster|gps|coordinates|latitude|longitude|how should i write|how to write|what to include)\b/i.test(
      question,
    );
  const isStatus =
    /\b(status|track|tracking|resolved|resolution|in review|assigned|in progress|rejected|submitted|how long|timeline|stage|workflow|meaning|what happens next|explain.*complaint)\b/i.test(
      question,
    );
  const isCategorization =
    /\b(categor|classify|classification|which department|what department|what type|issue type|analyze my.*draft|my draft|fits my issue)\b/i.test(
      question,
    );
  const isUsageHelp =
    /\b(who can see|role|privacy|assistant|citypulse|how does citypulse|how do i use|guide|help)\b/i.test(
      question,
    );

  if (isStatus) {
    return 'status_tracking';
  }
  if (isGuidance) {
    return 'submission_guidance';
  }
  if (isCategorization) {
    return 'categorization';
  }
  if (hasSelectedComplaint && !isUsageHelp) {
    return 'status_tracking';
  }
  if (isUsageHelp) {
    return 'general_help';
  }
  if (hasDraft) {
    return 'categorization';
  }
  if (question) {
    const directSignals = classifyComplaintDeterministic({
      title: question,
      description: question,
    });
    if (directSignals.matchedSignals.length > 0) {
      return 'categorization';
    }
  }
  return 'general_help';
}

export function buildCitizenAssistantDeterministic(
  input: CitizenAssistantInput,
): CitizenAssistantResponse {
  const question = normalizeText(input.question);
  const draftTitle = normalizeText(input.draftTitle);
  const draftDescription = normalizeText(input.draftDescription);
  const draftLocation = normalizeText(input.draftLocation);
  const draftCombined = `${draftTitle} ${draftDescription} ${draftLocation}`.trim();

  const intent = detectCitizenIntent(
    question,
    Boolean(draftCombined),
    Boolean(input.ownSelectedComplaint),
  );

  const scopeNotice =
    'Citizen-scoped guidance only: this assistant inspects only your current draft or your own selected complaint and never modifies Firestore records.';

  if (intent === 'status_tracking') {
    const owned = input.ownSelectedComplaint;
    const answer = owned
      ? `Complaint "${owned.title}" (ID: ${owned.complaintId}, Category: ${owned.category}) at ${owned.location} currently has status "${owned.status}". ${CITIZEN_STATUS_EXPLANATIONS[owned.status]} Standard workflow: Submitted → In Review → Assigned → In Progress → Resolved.`
      : 'CityPulse tracks every grievance through officer-verified stages: Submitted → In Review → Assigned → In Progress → Resolved (or Rejected after review). Only verified Department Officers can resolve complaints after field completion; view your live records in My Complaints.';

    return {
      intent,
      answer,
      recommendedCategory: null,
      recommendedIssueType: null,
      recommendedDepartment: null,
      recommendationConfidence: null,
      checklist: [],
      scopeNotice,
    };
  }

  if (intent === 'submission_guidance') {
    return {
      intent,
      answer:
        'Include specific Vijayawada location context, clear safety hazards, issue duration, and optional GPS coordinates so officers can review and route your complaint without follow-up delays:',
      recommendedCategory: null,
      recommendedIssueType: null,
      recommendedDepartment: null,
      recommendationConfidence: null,
      checklist: [...SUBMISSION_GUIDANCE_CHECKLIST],
      scopeNotice,
    };
  }

  if (intent === 'categorization') {
    const analysisTitle = draftTitle || question;
    const analysisDesc = draftDescription || question;
    const classification = classifyComplaintDeterministic({
      title: analysisTitle,
      description: analysisDesc,
      location: draftLocation,
      declaredCategory: input.declaredCategory,
    });

    if (!draftCombined && classification.matchedSignals.length === 0) {
      return {
        intent,
        answer:
          'Enter your complaint title and description (or describe the civic issue in this box) so I can classify the category, issue type, department routing, and confidence.',
        recommendedCategory: null,
        recommendedIssueType: null,
        recommendedDepartment: null,
        recommendationConfidence: null,
        checklist: [],
        scopeNotice,
      };
    }

    return {
      intent,
      answer: `Category advisory: "${classification.suggestedCategory}" (${classification.issueType}) routed for ${classification.departmentName} with ${classification.confidence} confidence. ${classification.rationale} You can review and apply this category manually before submitting.`,
      recommendedCategory: classification.suggestedCategory,
      recommendedIssueType: classification.issueType,
      recommendedDepartment: classification.departmentName,
      recommendationConfidence: classification.confidence,
      checklist: [],
      scopeNotice,
    };
  }

  return {
    intent: 'general_help',
    answer:
      'Use "Submit Complaint" to report Vijayawada civic issues, "My Complaints" to track your own status updates (Submitted through Resolved), and "Digital Twin" / "Environment" to view live weather/AQI alongside clearly marked simulated city overlays. Citizen accounts cannot view other users\' reports or internal dispatch queues.',
    recommendedCategory: null,
    recommendedIssueType: null,
    recommendedDepartment: null,
    recommendationConfidence: null,
    checklist: [],
    scopeNotice,
  };
}

export function buildDepartmentPerformanceSummaryDeterministic(
  input: DepartmentPerformanceInput,
): DepartmentPerformanceAiResult {
  const complaintReport = summarizeComplaintsForReport(
    input.complaints,
    COMPLAINT_CATEGORIES,
  );
  const dispatchReport = summarizeDispatchesForReport(input.dispatches);

  const isDepartmentScoped = input.role === 'department_officer';
  const matchedDept = input.departments?.find(
    (d) => d.departmentId === input.departmentId,
  );
  const scopeLabel = isDepartmentScoped
    ? matchedDept
      ? `${matchedDept.name} (${matchedDept.departmentId}) — Department Officer Scope`
      : `Department (${input.departmentId ?? 'Unassigned'}) — Department Officer Scope`
    : 'Citywide Overview — Super Admin Scope';

  const topComplaintCategories = complaintReport.byCategory
    .filter((row) => row.total > 0)
    .sort((a, b) => b.total - a.total || b.active - a.active)
    .slice(0, 4)
    .map((row) => ({
      category: row.category,
      total: row.total,
      active: row.active,
    }));

  const activeComplaints = input.complaints.filter(
    (c) => c.status !== 'resolved' && c.status !== 'rejected',
  );
  const priorityOrder: Record<DispatchPriority, number> = {
    critical: 0,
    high: 1,
    moderate: 2,
    normal: 3,
  };
  const backlogPrioritySignals = activeComplaints
    .map((complaint) => {
      const rec = recommendPriorityDeterministic({
        title: complaint.title,
        description: complaint.description,
        location: complaint.location,
        category: complaint.category,
      });
      return {
        complaintId: complaint.complaintId,
        title: complaint.title,
        status: complaint.status,
        recommendedPriority: rec.recommendedPriority,
        urgencyScore: rec.urgencyScore,
      };
    })
    .sort((a, b) => {
      const pDiff = priorityOrder[a.recommendedPriority] - priorityOrder[b.recommendedPriority];
      return pDiff !== 0 ? pDiff : b.urgencyScore - a.urgencyScore;
    })
    .slice(0, 5)
    .map(({ complaintId, title, status, recommendedPriority }) => ({
      complaintId,
      title,
      status,
      recommendedPriority,
    }));

  const emptyDataset =
    complaintReport.total === 0 && dispatchReport.total === 0;

  if (emptyDataset) {
    return {
      scopeLabel,
      complaintTotals: {
        total: 0,
        active: 0,
        submitted: 0,
        inReview: 0,
        assigned: 0,
        inProgress: 0,
        resolved: 0,
        rejected: 0,
        resolutionRatePct: null,
      },
      dispatchTotals: {
        total: 0,
        pending: 0,
        activeField: 0,
        awaitingVerification: 0,
        verifiedResolved: 0,
        cancelled: 0,
      },
      topComplaintCategories: [],
      backlogPrioritySignals: [],
      executiveSummary:
        'No live Firestore complaints or dispatches are currently present in your authorized scope. No synthetic metrics or estimated resolution rates were generated.',
      keyFindings: [
        'Authorized complaint count: 0.',
        'Authorized operational dispatch count: 0.',
      ],
      recommendedOfficerActions: [
        'Monitor incoming citizen reports on Incidents & Complaints once submitted.',
      ],
      dataLimitations: [
        'Empty live Firestore dataset in current scope; SLA benchmarks remain simulated on Reports & Analytics.',
      ],
      emptyDataset: true,
    };
  }

  const rateText =
    complaintReport.resolutionRatePct !== null
      ? `${complaintReport.resolutionRatePct}% (${complaintReport.resolved}/${complaintReport.total} complaints resolved)`
      : 'not computed (0 complaints)';

  const executiveSummary = isDepartmentScoped
    ? `Across ${complaintReport.total} verified citywide complaints (${complaintReport.activeCount} active; resolution rate ${rateText}), your scoped department (${input.departmentId ?? 'unassigned'}) holds ${dispatchReport.total} operational dispatches (${dispatchReport.activeField} active in field, ${dispatchReport.awaitingVerification} awaiting officer verification, ${dispatchReport.verifiedResolved} verified & resolved).`
    : `Across ${complaintReport.total} verified citywide complaints (${complaintReport.activeCount} active; resolution rate ${rateText}), Firestore records ${dispatchReport.total} operational dispatches (${dispatchReport.activeField} active in field, ${dispatchReport.awaitingVerification} awaiting verification, ${dispatchReport.verifiedResolved} verified & resolved).`;

  const keyFindings: string[] = [
    `Live complaint queue: ${complaintReport.submitted} Submitted, ${complaintReport.inReview} In Review, ${complaintReport.assigned + complaintReport.inProgress} Assigned/In Progress, ${complaintReport.resolved} Resolved, ${complaintReport.rejected} Rejected.`,
    `Authorized dispatch pipeline (${input.dispatchScope}): ${dispatchReport.pending} pending worker assignment, ${dispatchReport.activeField} dispatched/en route/in progress, ${dispatchReport.awaitingVerification} awaiting verification, ${dispatchReport.verifiedResolved} verified & resolved.`,
  ];

  if (topComplaintCategories.length > 0) {
    const topStr = topComplaintCategories
      .map((item) => `${item.category}: ${item.total} (${item.active} active)`)
      .join(', ');
    keyFindings.push(`Highest-volume complaint categories: ${topStr}.`);
  }

  const recommendedOfficerActions: string[] = [];
  if (dispatchReport.awaitingVerification > 0) {
    recommendedOfficerActions.push(
      `Review ${dispatchReport.awaitingVerification} dispatch(es) in "Awaiting Verification" on Field Dispatch (requires explicit Officer Verify & Resolve approval).`,
    );
  }
  if (complaintReport.submitted > 0 || complaintReport.inReview > 0) {
    recommendedOfficerActions.push(
      `Triage ${complaintReport.submitted} Submitted and ${complaintReport.inReview} In Review complaint(s) manually on Incidents & Complaints.`,
    );
  }
  if (backlogPrioritySignals.some((b) => b.recommendedPriority === 'critical' || b.recommendedPriority === 'high')) {
    recommendedOfficerActions.push(
      'Prioritize active high/critical urgency signals flagged below after verifying on-ground context.',
    );
  }
  if (recommendedOfficerActions.length === 0) {
    recommendedOfficerActions.push(
      'No urgent pending verifications or unassigned critical signals detected in current live records.',
    );
  }

  const dataLimitations: string[] = [
    'Live complaint metrics reflect citywide citizen complaints while operational dispatch metrics reflect only your role-authorized department scope.',
    'Average resolution times and SLA targets are not invented from Firestore timestamps when full historical telemetry is absent.',
  ];

  return {
    scopeLabel,
    complaintTotals: {
      total: complaintReport.total,
      active: complaintReport.activeCount,
      submitted: complaintReport.submitted,
      inReview: complaintReport.inReview,
      assigned: complaintReport.assigned,
      inProgress: complaintReport.inProgress,
      resolved: complaintReport.resolved,
      rejected: complaintReport.rejected,
      resolutionRatePct: complaintReport.resolutionRatePct,
    },
    dispatchTotals: {
      total: dispatchReport.total,
      pending: dispatchReport.pending,
      activeField: dispatchReport.activeField,
      awaitingVerification: dispatchReport.awaitingVerification,
      verifiedResolved: dispatchReport.verifiedResolved,
      cancelled: dispatchReport.cancelled,
    },
    topComplaintCategories,
    backlogPrioritySignals,
    executiveSummary,
    keyFindings,
    recommendedOfficerActions,
    dataLimitations,
    emptyDataset: false,
  };
}
