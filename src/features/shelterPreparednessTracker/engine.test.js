import { describe, expect, it } from 'vitest';
import { DEFAULT_AS_OF_ISO, createInitialTrackerState } from './catalog.js';
import {
  buildFacilityTimeline,
  buildTrackerSnapshot,
  filterFacilitySummaries,
  flattenActionExportRows,
} from './engine.js';

describe('shelterPreparednessTracker engine', () => {
  const state = createInitialTrackerState();
  const snapshot = buildTrackerSnapshot(state.records, DEFAULT_AS_OF_ISO);

  it('builds factual snapshot counts with conflicts and stale/unavailable flags', () => {
    expect(snapshot.totals.facilities).toBe(5);
    expect(snapshot.totals.verifiedClosed).toBe(2);
    expect(snapshot.totals.agencyReportedUnverified).toBeGreaterThanOrEqual(1);
    expect(snapshot.totals.conflicts).toBe(1);
    expect(snapshot.totals.staleSources).toBeGreaterThanOrEqual(1);
    expect(snapshot.totals.unavailableSources).toBeGreaterThanOrEqual(1);
  });

  it('filters by state, query, staleOnly, and conflictOnly', () => {
    expect(filterFacilitySummaries(snapshot.facilitySummaries, { state: 'Odisha' })).toHaveLength(1);
    expect(filterFacilitySummaries(snapshot.facilitySummaries, { conflictOnly: true })).toHaveLength(1);
    expect(filterFacilitySummaries(snapshot.facilitySummaries, { staleOnly: true }).length).toBeGreaterThanOrEqual(3);
    expect(filterFacilitySummaries(snapshot.facilitySummaries, { query: 'aluva' })).toHaveLength(1);
  });

  it('constructs chronological facility timeline including archived revisions', () => {
    const odisha = snapshot.facilitySummaries.find((s) => s.facility.id === 'fac-od-analia-mcs');
    const timeline = buildFacilityTimeline(odisha);
    expect(timeline.some((e) => e.kind === 'archived_revision')).toBe(true);
    expect(timeline.some((e) => e.kind === 'verified_closure')).toBe(true);
    expect(timeline.some((e) => e.kind === 'agency_report')).toBe(true);
    for (let i = 1; i < timeline.length; i += 1) {
      expect(Date.parse(timeline[i - 1].date)).toBeGreaterThanOrEqual(Date.parse(timeline[i].date));
    }
  });

  it('flattens export rows with separate recommendation and verification statuses', () => {
    const rows = flattenActionExportRows(snapshot.facilitySummaries);
    expect(rows.length).toBe(snapshot.totals.totalActions);
    const agencyOnly = rows.find((r) => r.actionId === 'act-od-gen-backup');
    expect(agencyOnly.recommendationStatus).toBe('agency_reported_complete');
    expect(agencyOnly.verificationStatus).toBe('pending_verification');
  });
});
