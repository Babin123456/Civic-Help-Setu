import { describe, expect, it } from 'vitest';
import { INITIAL_CORRECTION_QUEUE, getInitialOfficialRecords } from './catalog.js';
import {
  buildDerivedExplorerView,
  buildExportColumns,
  buildExportRows,
  buildFacilityTimeline,
  buildRevisionDiffList,
  filterFacilities,
  isMaterialStatementTraceable,
} from './explorerEngine.js';
import { HEALTH_STATUSES } from './schemas.js';

const AS_OF = '2026-12-25T12:00:00Z';

describe('socialCareFacilityExplorer engine', () => {
  it('builds derived KPI counts with zero unsupported ratings and full traceability', () => {
    const view = buildDerivedExplorerView(getInitialOfficialRecords(), { asOf: AS_OF });
    expect(view.kpis.facilitiesCount).toBe(6);
    expect(view.kpis.conflictsCount).toBeGreaterThanOrEqual(2);
    expect(view.kpis.staleCount).toBe(1);
    expect(view.kpis.unavailableCount).toBe(1);
    expect(view.traceabilityAudit.traceableOfficialRecords).toBe(
      view.traceabilityAudit.totalOfficialRecords
    );
    expect(isMaterialStatementTraceable({ dataLayer: 'official', provenance: { sourceUrl: 'http://bad' } })).toBe(false);
  });

  it('supports cross-source search and health/missing-chain filters', () => {
    const view = buildDerivedExplorerView(getInitialOfficialRecords(), { asOf: AS_OF });

    // Search by document reference number
    const byDocRef = filterFacilities(view.enrichedFacilities, { search: 'DSWO/PUN/ACT/2026-11-18' });
    expect(byDocRef).toHaveLength(1);
    expect(byDocRef[0].project.id).toBe('fac_pune_sh_01_v2');

    // Filter by conflict health status
    const conflicting = filterFacilities(view.enrichedFacilities, {
      healthStatus: HEALTH_STATUSES.CONFLICTING,
    });
    expect(conflicting).toHaveLength(1);
    expect(conflicting[0].location.district).toBe('Nagpur');

    // Missing complaint process link filter
    const missing = filterFacilities(view.enrichedFacilities, { onlyMissingChain: true });
    expect(missing.some((f) => f.project.id === 'fac_jaipur_dr_04')).toBe(true);
  });

  it('builds separated timelines and field-level revision diffs', () => {
    const view = buildDerivedExplorerView(getInitialOfficialRecords(), { asOf: AS_OF });
    const pune = view.enrichedFacilities.find((f) => f.project.id === 'fac_pune_sh_01_v2');
    const jaipur = view.enrichedFacilities.find((f) => f.project.id === 'fac_jaipur_dr_04');

    const diffs = buildRevisionDiffList(pune);
    expect(diffs.length).toBeGreaterThanOrEqual(2);

    const officialOnly = buildFacilityTimeline(jaipur, {
      includePublicSubmissions: false,
      publicSubmissions: INITIAL_CORRECTION_QUEUE,
    });
    const withSubmissions = buildFacilityTimeline(jaipur, {
      includePublicSubmissions: true,
      publicSubmissions: INITIAL_CORRECTION_QUEUE,
    });
    expect(withSubmissions.length).toBe(officialOnly.length + 1);
    expect(withSubmissions.some((e) => e.dataLayer === 'public_submission')).toBe(true);
  });

  it('produces export table rows matching columns without rating columns', () => {
    const view = buildDerivedExplorerView(getInitialOfficialRecords(), { asOf: AS_OF });
    const cols = buildExportColumns();
    const rows = buildExportRows(view.enrichedFacilities);
    expect(rows).toHaveLength(6);
    expect(cols.some((c) => /rating|score|grade/i.test(c.label))).toBe(false);
    expect(rows[0].sourceUrl).toMatch(/^https:\/\//);
  });
});
