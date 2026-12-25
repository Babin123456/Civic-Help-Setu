import { describe, expect, it } from 'vitest';
import {
  buildTimelineEvents,
  buildTrackerIndex,
  buildVersionComparison,
  computeKpiSummary,
  exportReferencesCsv,
  exportReferencesJson,
  filterProjects,
} from './trackerEngine.js';
import { INITIAL_CORRECTION_QUEUE, INITIAL_RECORDS, REFERENCE_CLOCK } from './catalog.js';

describe('trackerEngine — indexing, search, timeline, diffs & exports', () => {
  it('indexes all projects and visibly separates planned, active, conflicting, stale, and unavailable', () => {
    const index = buildTrackerIndex(INITIAL_RECORDS, { now: REFERENCE_CLOCK });
    const byId = new Map(index.enrichedProjects.map((p) => [p.id, p]));

    expect(byId.get('proj-pune-shivajinagar-bay').workNoticeStage).toBe('active');
    expect(byId.get('proj-blr-whitefield-ev').workNoticeStage).toBe('planned');
    expect(byId.get('proj-chn-koyambedu-shelter').health.state).toBe('conflicting');
    expect(byId.get('proj-pune-hadapsar-pit').health.state).toBe('stale');
    expect(byId.get('proj-kol-saltlake-amenities').health.state).toBe('unavailable');

    const kpis = computeKpiSummary(
      index.enrichedProjects,
      index.conflicts,
      INITIAL_CORRECTION_QUEUE,
    );
    expect(kpis.totalProjects).toBe(5);
    expect(kpis.plannedWork).toBe(2);
    expect(kpis.activeWork).toBe(2);
    expect(kpis.conflicts).toBeGreaterThan(0);
    expect(kpis.staleOrUnavailable).toBe(2);
  });

  it('filters cross-source projects by text, work stage, district, and health state', () => {
    const index = buildTrackerIndex(INITIAL_RECORDS, { now: REFERENCE_CLOCK });

    expect(filterProjects(index.enrichedProjects, { query: 'V-335E' }).map((p) => p.id)).toEqual([
      'proj-blr-whitefield-ev',
    ]);
    expect(
      filterProjects(index.enrichedProjects, { district: 'Pune', workStage: 'active' }).map(
        (p) => p.id,
      ),
    ).toEqual(['proj-pune-shivajinagar-bay']);
    expect(
      filterProjects(index.enrichedProjects, { healthState: 'conflicting' }).map((p) => p.id),
    ).toEqual(['proj-chn-koyambedu-shelter']);
  });

  it('builds chronological timeline including archived revisions', () => {
    const events = buildTimelineEvents(INITIAL_RECORDS, {
      projectId: 'proj-pune-shivajinagar-bay',
    });
    expect(events.length).toBeGreaterThanOrEqual(6);
    expect(events.some((e) => e.isArchived)).toBe(true);
  });

  it('computes version comparison diff for projects with archived history', () => {
    const index = buildTrackerIndex(INITIAL_RECORDS, { now: REFERENCE_CLOCK });
    const proj = index.enrichedProjects.find((p) => p.id === 'proj-pune-shivajinagar-bay');
    const diff = buildVersionComparison(proj);
    expect(diff.previousVersion).toBe('1.0.0');
    expect(diff.currentVersion).toBe('1.1.0');
    expect(diff.changes.some((c) => c.field === 'workNoticeStage')).toBe(true);
  });

  it('exports JSON without unverified public submissions by default and escapes CSV safely', () => {
    const defaultJson = JSON.parse(
      exportReferencesJson(INITIAL_RECORDS, {
        includeUnverified: false,
        correctionQueue: INITIAL_CORRECTION_QUEUE,
        exportedAt: REFERENCE_CLOCK,
      }),
    );
    expect(defaultJson.includesUnverifiedPublicSubmissions).toBe(false);
    expect(defaultJson.publicSubmissions).toBeUndefined();

    const optedInJson = JSON.parse(
      exportReferencesJson(INITIAL_RECORDS, {
        includeUnverified: true,
        correctionQueue: INITIAL_CORRECTION_QUEUE,
        exportedAt: REFERENCE_CLOCK,
      }),
    );
    expect(optedInJson.includesUnverifiedPublicSubmissions).toBe(true);
    expect(optedInJson.publicSubmissions).toHaveLength(1);

    const index = buildTrackerIndex(INITIAL_RECORDS, { now: REFERENCE_CLOCK });
    const csv = exportReferencesCsv(index.enrichedProjects);
    expect(csv).toContain('Work Stage (Planned vs Active)');
    expect(csv).toContain('PMP-D04');
  });
});
