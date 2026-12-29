import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { describe, it } from 'node:test';
import {
  buildComplaintHotspotClusters,
  DEFAULT_HOTSPOT_FILTERS,
  extractAvailableWards,
  extractLocalityLabel,
  extractWardLabel,
  filterComplaintsForHotspots,
  hasValidComplaintCoordinates,
  summarizeComplaintHotspots,
} from '../src/features/civic/complaintHotspots.ts';

const NOW_MS = Date.parse('2026-12-29T07:00:00.000Z');

function fakeTimestamp(iso) {
  const ms = Date.parse(iso);
  return {
    toMillis: () => ms,
    toDate: () => new Date(ms),
  };
}

function makeComplaint(overrides = {}) {
  return {
    complaintId: 'cmp-1',
    citizenUid: 'secret-citizen-uid-999',
    citizenName: 'Private Reporter Name',
    title: 'Road damage near junction',
    category: 'Roads',
    description: 'Sensitive reporter description 9876543210.',
    location: 'Benz Circle, Ward 14, Vijayawada',
    latitude: 16.4972,
    longitude: 80.6531,
    status: 'in_review',
    createdAt: fakeTimestamp('2026-12-29T04:00:00.000Z'),
    updatedAt: fakeTimestamp('2026-12-29T05:00:00.000Z'),
    ...overrides,
  };
}

describe('CityPulse Live Complaint Hotspot Analysis', () => {
  it('filters by category, status, date range, and extracted ward metadata accurately', () => {
    const records = [
      makeComplaint({
        complaintId: 'c1',
        category: 'Roads',
        status: 'in_review',
        location: 'Benz Circle, Ward 14',
        createdAt: fakeTimestamp('2026-12-29T03:00:00.000Z'),
      }),
      makeComplaint({
        complaintId: 'c2',
        category: 'Water Supply',
        status: 'resolved',
        location: 'Patamata, Ward 29',
        createdAt: fakeTimestamp('2026-12-27T03:00:00.000Z'),
      }),
      makeComplaint({
        complaintId: 'c3',
        category: 'Roads',
        status: 'submitted',
        location: 'MG Road, Labbipet, Ward 14',
        createdAt: fakeTimestamp('2026-11-15T03:00:00.000Z'),
      }),
    ];

    assert.deepEqual(extractAvailableWards(records), ['Ward 14', 'Ward 29']);

    const byCategory = filterComplaintsForHotspots(
      records,
      { ...DEFAULT_HOTSPOT_FILTERS, category: 'Roads' },
      NOW_MS,
    );
    assert.deepEqual(
      byCategory.filteredComplaints.map((c) => c.complaintId),
      ['c1', 'c3'],
    );

    const by24h = filterComplaintsForHotspots(
      records,
      { ...DEFAULT_HOTSPOT_FILTERS, dateRange: '24h' },
      NOW_MS,
    );
    assert.deepEqual(
      by24h.filteredComplaints.map((c) => c.complaintId),
      ['c1'],
    );

    const byWardAndStatus = filterComplaintsForHotspots(
      records,
      {
        ...DEFAULT_HOTSPOT_FILTERS,
        ward: 'Ward 29',
        status: 'resolved',
      },
      NOW_MS,
    );
    assert.deepEqual(
      byWardAndStatus.filteredComplaints.map((c) => c.complaintId),
      ['c2'],
    );

    // Records without Ward numbers leave availableWards empty (ward filter stays unsupported/disabled)
    const noWards = [
      makeComplaint({ complaintId: 'nw1', location: 'Benz Circle, Vijayawada' }),
    ];
    assert.deepEqual(extractAvailableWards(noWards), []);
    assert.equal(extractWardLabel('MG Road, Vijayawada'), null);
    assert.equal(extractLocalityLabel('MG Road, Vijayawada'), 'MG Road');
  });

  it('handles missing and invalid GPS coordinates without excluding valid trend metrics', () => {
    const records = [
      makeComplaint({ complaintId: 'geo-1', latitude: 16.5062, longitude: 80.648 }),
      makeComplaint({ complaintId: 'missing-1', latitude: null, longitude: null }),
      makeComplaint({ complaintId: 'invalid-1', latitude: 195, longitude: 80.648 }),
    ];

    assert.equal(hasValidComplaintCoordinates(records[0]), true);
    assert.equal(hasValidComplaintCoordinates(records[1]), false);
    assert.equal(hasValidComplaintCoordinates(records[2]), false);

    const filtered = filterComplaintsForHotspots(
      records,
      DEFAULT_HOTSPOT_FILTERS,
      NOW_MS,
    );
    assert.equal(filtered.filteredComplaints.length, 3);
    assert.equal(filtered.geolocatedComplaints.length, 1);
    assert.equal(filtered.missingCoordinatesCount, 2);

    const clusters = buildComplaintHotspotClusters(filtered.geolocatedComplaints);
    const summary = summarizeComplaintHotspots(filtered, clusters);
    assert.equal(summary.totalMatching, 3);
    assert.equal(summary.geolocatedCount, 1);
    assert.equal(summary.missingCoordinatesCount, 2);
    assert.equal(summary.clusterCount, 1);
    assert.equal(summary.dailyTrends.length, 1);
    assert.equal(summary.dailyTrends[0].total, 3);
  });

  it('clusters nearby geolocated complaints cleanly and keeps aggregated hotspot outputs privacy-safe', () => {
    const records = [
      makeComplaint({
        complaintId: 'b1',
        category: 'Roads',
        status: 'in_review',
        location: 'Benz Circle, Ward 14',
        latitude: 16.4971,
        longitude: 80.653,
      }),
      makeComplaint({
        complaintId: 'b2',
        category: 'Traffic',
        status: 'assigned',
        location: 'Benz Circle Junction, Ward 14',
        latitude: 16.4982,
        longitude: 80.6542,
      }),
      makeComplaint({
        complaintId: 'b3',
        category: 'Roads',
        status: 'resolved',
        location: 'Benz Circle South, Ward 14',
        latitude: 16.4969,
        longitude: 80.6525,
      }),
      makeComplaint({
        complaintId: 'o1',
        category: 'Water Supply',
        status: 'submitted',
        location: 'One Town Market, Vijayawada',
        latitude: 16.5185,
        longitude: 80.616,
      }),
    ];

    const filtered = filterComplaintsForHotspots(
      records,
      DEFAULT_HOTSPOT_FILTERS,
      NOW_MS,
    );
    const clusters = buildComplaintHotspotClusters(filtered.geolocatedComplaints);
    const summary = summarizeComplaintHotspots(filtered, clusters);

    assert.equal(clusters.length, 2);
    assert.equal(clusters[0].areaLabel, 'Benz Circle');
    assert.equal(clusters[0].totalCount, 3);
    assert.equal(clusters[0].activeCount, 2);
    assert.equal(clusters[0].resolvedCount, 1);
    assert.equal(clusters[0].dominantCategory, 'Roads');
    assert.deepEqual(clusters[0].wardLabels, ['Ward 14']);

    // Ensure privacy: no citizenName, citizenUid, or raw description leaks into aggregated hotspots or summary
    const serialized = JSON.stringify({ clusters, summary });
    assert.doesNotMatch(serialized, /Private Reporter Name/);
    assert.doesNotMatch(serialized, /secret-citizen-uid-999/);
    assert.doesNotMatch(serialized, /9876543210/);
  });

  it('returns empty clusters and zero trends gracefully for empty datasets', () => {
    const filtered = filterComplaintsForHotspots([], DEFAULT_HOTSPOT_FILTERS, NOW_MS);
    const clusters = buildComplaintHotspotClusters(filtered.geolocatedComplaints);
    const summary = summarizeComplaintHotspots(filtered, clusters);

    assert.equal(filtered.filteredComplaints.length, 0);
    assert.equal(clusters.length, 0);
    assert.equal(summary.totalMatching, 0);
    assert.equal(summary.clusterCount, 0);
    assert.equal(summary.topCluster, null);
    assert.deepEqual(summary.dailyTrends, []);
    assert.deepEqual(summary.categoryBreakdown, []);
  });

  it('enforces citizen_own, restricted worker, and citywide officer scopes in complaint feed & rules', async () => {
    const hookSource = await fs.readFile(
      new URL('../src/features/complaints/useLiveComplaints.ts', import.meta.url),
      'utf8',
    );
    assert.match(hookSource, /role === 'department_officer' \|\| role === 'super_admin'/);
    assert.match(hookSource, /\? 'citywide'/);
    assert.match(hookSource, /: role === 'citizen'\s*\?\s*'citizen_own'/);
    assert.match(hookSource, /subscribeToCitizenComplaints\(\s*user\.uid/);
    assert.match(hookSource, /scope === 'restricted'/);

    const panelSource = await fs.readFile(
      new URL('../src/features/twin/LiveComplaintHotspotsPanel.tsx', import.meta.url),
      'utf8',
    );
    assert.match(panelSource, /Complaint Hotspots Unavailable for Field Worker Role/);
    assert.match(panelSource, /citizen_own/);
  });
});
