import { describe, expect, it } from 'vitest';
import { INITIAL_DATASET } from './dataset.js';
import {
  buildComparisonRows,
  buildFamilyTransitionChecklist,
  buildNoticeDiff,
  buildTransitionTimeline,
  computePlannerSummary,
  filterBoundaryNotices,
} from './plannerEngine.js';

describe('plannerEngine', () => {
  it('filters notices by search query, state, academic year, and data state', () => {
    expect(filterBoundaryNotices(INITIAL_DATASET, { query: 'Kharadi' }).length).toBeGreaterThanOrEqual(1);
    expect(filterBoundaryNotices(INITIAL_DATASET, { stateCode: 'KA' })).toHaveLength(1);
    expect(filterBoundaryNotices(INITIAL_DATASET, { dataState: 'stale' })).toHaveLength(1);
    expect(filterBoundaryNotices(INITIAL_DATASET, { dataState: 'missing' })).toHaveLength(1);
    expect(filterBoundaryNotices(INITIAL_DATASET, { dataState: 'conflicting' })).toHaveLength(1);
    expect(filterBoundaryNotices(INITIAL_DATASET, { academicYear: '2027-28' }).length).toBeGreaterThanOrEqual(2);
  });

  it('builds derived comparison rows and prior-vs-revised diff', () => {
    const rows = buildComparisonRows(INITIAL_DATASET);
    expect(rows.length).toBe(INITIAL_DATASET.schoolMappings.length);
    expect(rows.every((r) => r.derivedBadge === 'derived' && r.officialSourceUrl.startsWith('https://'))).toBe(true);

    const diff = buildNoticeDiff(INITIAL_DATASET, 'notice-mh-haveli-2027');
    expect(diff.provenance).toBe('derived');
    expect(diff.hasPriorBaseline).toBe(true);
    expect(diff.retained.length).toBeGreaterThanOrEqual(1);
    expect(diff.added.length).toBeGreaterThanOrEqual(1);
  });

  it('sorts chronological timeline events and builds state-aware checklists', () => {
    const timeline = buildTransitionTimeline(INITIAL_DATASET);
    expect(timeline.length).toBeGreaterThanOrEqual(8);
    for (let i = 1; i < timeline.length; i += 1) {
      expect(timeline[i].date >= timeline[i - 1].date).toBe(true);
    }

    const conflictNotice = INITIAL_DATASET.boundaryNotices.find((n) => n.hasConflict);
    const checklist = buildFamilyTransitionChecklist(conflictNotice);
    expect(checklist.some((c) => c.id === 'chk-resolve-conflict')).toBe(true);

    const summary = computePlannerSummary(INITIAL_DATASET);
    expect(summary.totalNotices).toBe(INITIAL_DATASET.boundaryNotices.length);
    expect(summary.conflictingCount).toBe(1);
    expect(summary.staleCount).toBe(1);
    expect(summary.missingCount).toBe(1);
  });
});
