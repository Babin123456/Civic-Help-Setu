import { describe, expect, it } from 'vitest';
import {
  buildComparisonRows,
  buildTimelineEvents,
  filterContractRecords,
  getFilterOptions,
  summarizeExplorerMetrics,
} from './explorerEngine.js';
import { MSW_CONTRACT_DATASET } from './dataset.js';
import { FRESHNESS_STATUS, PROVENANCE } from './models.js';

describe('MSW contract explorer engine (#5635)', () => {
  it('returns distinct filter options across all seeded states and periods', () => {
    const options = getFilterOptions(MSW_CONTRACT_DATASET);
    expect(options.states).toEqual(['Karnataka', 'Madhya Pradesh', 'Maharashtra', 'Tamil Nadu']);
    expect(options.reportingPeriods[0]).toBe('2026-11');
  });

  it('filters by state, ward, conflict flag, corrective notice, and search query', () => {
    const byWard = filterContractRecords(MSW_CONTRACT_DATASET, { ward: 'Ward 14' });
    expect(byWard).toHaveLength(1);
    expect(byWard[0].contract.id).toBe('ctr-mh-pmc-2024-01');

    const conflictsOnly = filterContractRecords(MSW_CONTRACT_DATASET, { onlyConflicts: true });
    expect(conflictsOnly).toHaveLength(1);
    expect(conflictsOnly[0].hasConflict).toBe(true);

    const noticeOnly = filterContractRecords(MSW_CONTRACT_DATASET, { onlyWithNotices: true });
    expect(noticeOnly).toHaveLength(2);

    const staleOnly = filterContractRecords(MSW_CONTRACT_DATASET, { freshnessStatus: FRESHNESS_STATUS.STALE });
    expect(staleOnly).toHaveLength(1);
    expect(staleOnly[0].contract.id).toBe('ctr-tn-gcc-2022-04');

    const searchMrf = filterContractRecords(MSW_CONTRACT_DATASET, { search: 'material recovery' });
    expect(searchMrf).toHaveLength(1);
    expect(searchMrf[0].contract.id).toBe('ctr-ka-bbmp-2023-02');
  });

  it('builds unit-preserving comparison rows and chronological timeline events with provenance tags', () => {
    const filtered = filterContractRecords(MSW_CONTRACT_DATASET, { state: 'Maharashtra' });
    const rows = buildComparisonRows(filtered, { reportingPeriodId: '2026-11' });
    expect(rows.length).toBeGreaterThanOrEqual(3);
    expect(rows.every((r) => r.provenance === PROVENANCE.DERIVED)).toBe(true);
    expect(rows.every((r) => r.lastVerifiedDate)).toBe(true);

    const timeline = buildTimelineEvents(MSW_CONTRACT_DATASET, ['ctr-mh-pmc-2024-01']);
    expect(timeline.some((e) => e.category === 'document_version_superseded')).toBe(true);
    expect(timeline.some((e) => e.category === 'inspection')).toBe(true);
    expect(timeline.some((e) => e.category === 'corrective_notice')).toBe(true);
    expect(timeline.some((e) => e.provenance === PROVENANCE.COMMUNITY)).toBe(true);

    // Descending date order
    for (let i = 1; i < timeline.length; i += 1) {
      expect(timeline[i - 1].date >= timeline[i].date).toBe(true);
    }

    const summary = summarizeExplorerMetrics(
      filtered,
      rows,
      MSW_CONTRACT_DATASET.editorialReviews,
      MSW_CONTRACT_DATASET.communityObservations,
    );
    expect(summary.contractCount).toBe(1);
    expect(summary.conflictingCount).toBe(1);
  });
});
