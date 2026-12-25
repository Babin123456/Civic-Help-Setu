import { describe, expect, it } from 'vitest';
import { DEFAULT_AS_OF_ISO, createInitialTrackerState } from './dataset.js';
import {
  buildAssetTimeline,
  buildTrackerSnapshot,
  filterAssetSummaries,
  flattenActionExportRows,
} from './trackerEngine.js';

describe('shelterInspectionTracker engine', () => {
  const { records } = createInitialTrackerState();
  const snapshot = buildTrackerSnapshot(records, DEFAULT_AS_OF_ISO);

  it('builds factual snapshot counts including conflicts, stale, and unavailable sources', () => {
    expect(snapshot.totals.assets).toBe(5);
    expect(snapshot.totals.verifiedClosed).toBe(2);
    expect(snapshot.totals.agencyReportedUnverified).toBeGreaterThanOrEqual(1);
    expect(snapshot.totals.conflicts).toBe(1);
    expect(snapshot.totals.staleSources).toBeGreaterThanOrEqual(1);
    expect(snapshot.totals.unavailableSources).toBeGreaterThanOrEqual(1);
  });

  it('filters by state, search query, staleOnly, and conflictOnly', () => {
    expect(filterAssetSummaries(snapshot.assetSummaries, { state: 'Odisha' })).toHaveLength(1);
    expect(filterAssetSummaries(snapshot.assetSummaries, { conflictOnly: true })).toHaveLength(1);
    expect(filterAssetSummaries(snapshot.assetSummaries, { staleOnly: true }).length).toBeGreaterThanOrEqual(3);
    expect(filterAssetSummaries(snapshot.assetSummaries, { query: 'aluva' })).toHaveLength(1);
  });

  it('constructs chronological facility timeline with archived revisions and verified closures', () => {
    const odisha = snapshot.assetSummaries.find((s) => s.asset.id === 'ast-od-bhogarai-mcs');
    const timeline = buildAssetTimeline(odisha);
    expect(timeline.some((e) => e.kind === 'archived_revision')).toBe(true);
    expect(timeline.some((e) => e.kind === 'verified_closure')).toBe(true);
    expect(timeline.some((e) => e.kind === 'agency_self_report')).toBe(true);
    for (let i = 1; i < timeline.length; i += 1) {
      expect(Date.parse(timeline[i - 1].date)).toBeGreaterThanOrEqual(Date.parse(timeline[i].date));
    }
  });

  it('flattens export rows keeping recommendationState and verificationState separate', () => {
    const rows = flattenActionExportRows(snapshot.assetSummaries);
    expect(rows.length).toBe(snapshot.totals.totalActions);
    const agencyOnly = rows.find((r) => r.actionId === 'act-od-gen-service');
    expect(agencyOnly.recommendationState).toBe('agency_reported_complete');
    expect(agencyOnly.verificationState).toBe('awaiting_verification');
  });
});
