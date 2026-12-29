import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  CORRIDOR_TELEMETRY,
  EMERGENCY_UNITS,
  WASTE_ZONES,
  WATER_ZONES,
} from '../src/data/vijayawadaData.ts';
import {
  getSimulatedEmergencySummary,
  getSimulatedTrafficSummary,
  getSimulatedWasteSummary,
  getSimulatedWaterSummary,
  summarizeComplaintsForReport,
  summarizeDispatchesForReport,
} from '../src/features/civic/domainAggregators.ts';
import { COMPLAINT_CATEGORIES } from '../src/features/complaints/types.ts';

describe('CityPulse domainAggregators (Cross-module KPI & Report consistency)', () => {
  it('computes consistent simulated rollups directly from Vijayawada domain fixtures', () => {
    const traffic = getSimulatedTrafficSummary(CORRIDOR_TELEMETRY);
    assert.equal(traffic.corridorCount, 6);
    assert.equal(traffic.avgCongestionPct, 54);
    assert.equal(traffic.avgSpeedKmh, 27);
    assert.equal(traffic.elevatedCount, 2);

    const water = getSimulatedWaterSummary(WATER_ZONES);
    assert.equal(water.zoneCount, 4);
    assert.equal(water.totalSupplyMld, 218);
    assert.equal(water.avgCoveragePct, 93.3);
    assert.equal(water.avgPressurePsi, 34);

    const waste = getSimulatedWasteSummary(WASTE_ZONES);
    assert.equal(waste.clusterCount, 4);
    assert.equal(waste.collectedTons, 472);
    assert.equal(waste.targetTons, 533);
    assert.equal(waste.completionPct, 88.6);
    assert.equal(waste.activeVehicles, 163);

    const emergency = getSimulatedEmergencySummary(EMERGENCY_UNITS);
    assert.equal(emergency.totalUnits, 4);
    assert.equal(emergency.availableUnits, 2);
    assert.equal(emergency.enRouteUnits, 1);
    assert.equal(emergency.onSceneUnits, 1);
  });

  it('summarizes live Firestore complaints and dispatches honestly without inflating empty datasets', () => {
    const emptyComplaints = summarizeComplaintsForReport(
      [],
      COMPLAINT_CATEGORIES,
    );
    assert.equal(emptyComplaints.total, 0);
    assert.equal(emptyComplaints.resolutionRatePct, null);

    const sampleComplaints = [
      {
        complaintId: 'c-1',
        citizenUid: 'u-1',
        citizenName: 'Ravi',
        title: 'Signal out',
        category: 'Traffic',
        description: 'Broken phase',
        location: 'Benz Circle',
        latitude: null,
        longitude: null,
        status: 'resolved',
        createdAt: null,
        updatedAt: null,
      },
      {
        complaintId: 'c-2',
        citizenUid: 'u-2',
        citizenName: 'Sita',
        title: 'Water leak',
        category: 'Water Supply',
        description: 'Main line leak',
        location: 'Patamata',
        latitude: null,
        longitude: null,
        status: 'in_progress',
        createdAt: null,
        updatedAt: null,
      },
    ];
    const report = summarizeComplaintsForReport(
      sampleComplaints,
      COMPLAINT_CATEGORIES,
    );
    assert.equal(report.total, 2);
    assert.equal(report.activeCount, 1);
    assert.equal(report.resolved, 1);
    assert.equal(report.resolutionRatePct, 50);

    const dispatchReport = summarizeDispatchesForReport([
      {
        dispatchId: 'd-1',
        incidentId: 'c-2',
        title: 'Repair leak',
        departmentId: 'water',
        assignedWorkerUid: 'w-1',
        status: 'completed',
        priority: 'high',
        location: 'Patamata',
        ward: null,
        assignedUnit: null,
        notes: null,
        completionNotes: 'Done',
        completedAt: null,
        verificationStatus: 'pending',
        verifiedByUid: null,
        verifiedAt: null,
        createdByUid: 'o-1',
        createdAt: null,
        updatedAt: null,
      },
    ]);
    assert.equal(dispatchReport.total, 1);
    assert.equal(dispatchReport.awaitingVerification, 1);
    assert.equal(dispatchReport.verifiedResolved, 0);
  });
});
