import { describe, expect, it } from 'vitest';
import {
  buildCrossSourceTimeline,
  buildEnrichedProjects,
  computeSummaryMetrics,
  filterEnrichedProjects,
  formatReferenceCitation,
} from './explorerEngine.js';
import {
  DEFAULT_REFERENCE_DATE,
  INITIAL_CORRECTION_SUBMISSIONS,
  getInitialCatalogRecords,
} from './catalog.js';
import { DATA_LAYERS } from './schemas.js';

describe('universityAffiliationExplorer engine', () => {
  const enriched = buildEnrichedProjects({
    records: getInitialCatalogRecords(),
    corrections: INITIAL_CORRECTION_SUBMISSIONS,
    referenceDate: DEFAULT_REFERENCE_DATE,
  });

  it('links authorities, regulators, effective periods, and version diffs across all projects', () => {
    expect(enriched.length).toBe(6);
    enriched.forEach((entry) => {
      expect(entry.authority).toBeTruthy();
      expect(entry.location).toBeTruthy();
      expect(entry.traceabilityComplete).toBe(true);
    });

    const sppu = enriched.find((e) => e.project.id === 'proj-sppu-bpharm-01');
    expect(sppu.regulator.shortName).toBe('PCI');
    expect(sppu.archivedHistory).toHaveLength(1);
    expect(sppu.latestVersionDiff.changeCount).toBeGreaterThan(0);
  });

  it('supports cross-source search and multi-facet filters', () => {
    const byOrder = filterEnrichedProjects(enriched, { query: 'CORR-77' });
    expect(byOrder).toHaveLength(1);
    expect(byOrder[0].project.id).toBe('proj-vtu-btech-cse-02');

    const univOnly = filterEnrichedProjects(enriched, { regulatorFilter: 'not_applicable' });
    expect(univOnly.every((e) => !e.project.regulatorAuthorityId)).toBe(true);

    const conflicting = filterEnrichedProjects(enriched, { healthStatus: 'conflicting' });
    expect(conflicting).toHaveLength(1);
    expect(conflicting[0].project.id).toBe('proj-vtu-btech-cse-02');
  });

  it('builds chronological cross-source timelines with optional archived & public layers', () => {
    const baseEvents = buildCrossSourceTimeline(enriched, {
      includeArchived: false,
      includeCorrections: false,
    });
    const fullEvents = buildCrossSourceTimeline(enriched, {
      includeArchived: true,
      includeCorrections: true,
    });

    expect(fullEvents.length).toBeGreaterThan(baseEvents.length);
    expect(fullEvents.some((e) => e.retrievalStatus === 'archived')).toBe(true);
    expect(fullEvents.some((e) => e.dataLayer === DATA_LAYERS.PUBLIC_SUBMISSION)).toBe(true);
    for (let i = 1; i < fullEvents.length; i += 1) {
      expect(fullEvents[i - 1].sortMs).toBeGreaterThanOrEqual(fullEvents[i].sortMs);
    }
  });

  it('computes factual KPI metrics and complete provenance citations', () => {
    const metrics = computeSummaryMetrics(enriched, INITIAL_CORRECTION_SUBMISSIONS);
    expect(metrics.totalPrograms).toBe(6);
    expect(metrics.byHealth.conflicting).toBe(1);
    expect(metrics.byHealth.stale).toBe(1);
    expect(metrics.byHealth.unavailable).toBe(1);
    expect(metrics.archivedVersionCount).toBe(4);

    const citation = formatReferenceCitation(enriched[0]);
    expect(citation).toContain('Issuing University:');
    expect(citation).toContain('Effective Period:');
    expect(citation).toContain('Reviewed:');
    expect(citation).toContain('does not accredit institutions');
  });
});
