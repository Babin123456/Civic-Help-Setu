import { describe, expect, it } from 'vitest';
import {
  buildHealthSummary,
  buildTraceabilityReport,
  detectConflicts,
  evaluateSourceHealth,
  ingestBatch,
  validateRecord,
} from './ingestion.js';
import { DATA_LAYERS, HEALTH_STATUSES, SCHEMA_VERSION, createProvenance } from './schemas.js';

function makeDoc(overrides = {}) {
  return {
    id: 'doc-test-1',
    logicalSeriesId: 'doc-test-1',
    schemaVersion: SCHEMA_VERSION,
    entityType: 'document',
    dataLayer: DATA_LAYERS.OFFICIAL,
    projectId: 'proj-1',
    category: 'commissioning_notice',
    title: 'Test Commissioning Notice',
    provenance: createProvenance({
      sourceName: 'PMC Water Portal',
      sourceUrl: 'https://www.pmc.gov.in/en/water-supply',
      publishedAt: '2026-10-01',
      retrievedAt: '2026-10-05T10:00:00Z',
      reviewedAt: '2026-10-05T10:00:00Z',
      documentVersion: '1.0.0',
      retrievalStatus: 'verified',
    }),
    ...overrides,
  };
}

describe('waterSupplyCapitalWorksExplorer ingestion & health', () => {
  it('validates official domain, date order, layer spoofing, and geographic citation rules', () => {
    const valid = validateRecord(makeDoc());
    expect(valid.ok).toBe(true);

    const nonGov = validateRecord(
      makeDoc({
        provenance: createProvenance({
          sourceName: 'Blog',
          sourceUrl: 'https://example.org/news',
          publishedAt: '2026-10-01',
          retrievedAt: '2026-10-02T00:00:00Z',
          documentVersion: '1.0.0',
          retrievalStatus: 'verified',
        }),
      })
    );
    expect(nonGov.ok).toBe(false);

    const badDates = validateRecord(
      makeDoc({
        provenance: createProvenance({
          sourceName: 'PMC',
          sourceUrl: 'https://www.pmc.gov.in',
          publishedAt: '2026-11-10',
          retrievedAt: '2026-11-01T00:00:00Z',
          documentVersion: '1.0.0',
          retrievalStatus: 'verified',
        }),
      })
    );
    expect(badDates.ok).toBe(false);

    const spoofed = validateRecord(
      makeDoc({
        dataLayer: DATA_LAYERS.DERIVED,
        isOfficialFinding: true,
      })
    );
    expect(spoofed.ok).toBe(false);

    const uncitedLoc = validateRecord({
      id: 'loc-uncited',
      schemaVersion: SCHEMA_VERSION,
      entityType: 'location',
      dataLayer: DATA_LAYERS.OFFICIAL,
      state: 'Maharashtra',
      district: 'Pune',
      wardLabel: 'Ward 99',
      geographicBasisDocumentId: null,
      provenance: createProvenance({
        sourceName: 'Manual Entry',
        sourceUrl: '',
        publishedAt: '2026-10-01',
        retrievedAt: '2026-10-02T00:00:00Z',
        documentVersion: '1.0.0',
        retrievalStatus: 'verified',
      }),
    });
    expect(uncitedLoc.ok).toBe(false);
  });

  it('deduplicates exact copies, rejects immutable version collisions, and archives superseded revisions', () => {
    const base = makeDoc();
    const res1 = ingestBatch([], [base]);
    expect(res1.report.accepted).toHaveLength(1);

    // Exact duplicate skipped
    const resDup = ingestBatch(res1.records, [base]);
    expect(resDup.report.duplicatesSkipped).toHaveLength(1);
    expect(resDup.records).toHaveLength(1);

    // Same version, mutated payload rejected
    const mutatedSameVer = makeDoc({ title: 'Silently Altered Title' });
    const resCollision = ingestBatch(res1.records, [mutatedSameVer]);
    expect(resCollision.report.rejected).toHaveLength(1);
    expect(resCollision.report.rejected[0].errors[0]).toMatch(/Immutable version collision/);

    // Newer semver supersedes and preserves prior revision in archivedHistory
    const newer = makeDoc({
      title: 'Corrigendum Commissioning Notice',
      provenance: createProvenance({
        ...base.provenance,
        publishedAt: '2026-11-01',
        retrievedAt: '2026-11-02T00:00:00Z',
        reviewedAt: '2026-11-02T00:00:00Z',
        documentVersion: '1.1.0',
      }),
    });
    const resSup = ingestBatch(res1.records, [newer]);
    expect(resSup.report.superseded).toHaveLength(1);
    expect(resSup.records[0].provenance.documentVersion).toBe('1.1.0');
    expect(resSup.records[0].archivedHistory).toHaveLength(1);
    expect(resSup.records[0].archivedHistory[0].provenance.retrievalStatus).toBe('archived');
    expect(resSup.records[0].archivedHistory[0].provenance.supersededBy).toBe('1.1.0');
  });

  it('detects conflicts between active official notices without auto-resolving', () => {
    const a = makeDoc({
      id: 'doc-a',
      logicalSeriesId: 'doc-a',
      reportedWardServiceStage: 'partial_ward_reported',
      reportedConnectedHouseholds: 1420,
    });
    const b = makeDoc({
      id: 'doc-b',
      logicalSeriesId: 'doc-b',
      category: 'ward_service_update',
      reportedWardServiceStage: 'intermittent_reported',
      reportedConnectedHouseholds: 980,
    });

    const conflicts = detectConflicts([a, b]);
    expect(conflicts.length).toBe(2);
    expect(conflicts[0].isOfficialFinding).toBe(false);
    expect(conflicts[0].claims).toHaveLength(2);

    const summary = buildHealthSummary([a, b], '2026-12-25T12:00:00Z');
    expect(summary.counts.conflicting).toBe(2);
    expect(summary.healthById['doc-a'].status).toBe(HEALTH_STATUSES.CONFLICTING);
  });

  it('evaluates source health in strict priority order', () => {
    const asOf = '2026-12-25T12:00:00Z';

    const missing = evaluateSourceHealth(
      makeDoc({ provenance: createProvenance({ sourceUrl: 'invalid' }) }),
      { asOf }
    );
    expect(missing.status).toBe(HEALTH_STATUSES.MISSING_PROVENANCE);

    const unavailable = evaluateSourceHealth(
      makeDoc({
        provenance: createProvenance({
          sourceName: 'PMC',
          sourceUrl: 'https://www.pmc.gov.in',
          publishedAt: '2026-01-01',
          retrievedAt: '2026-01-02T00:00:00Z',
          reviewedAt: '2026-01-02T00:00:00Z',
          documentVersion: '1.0.0',
          retrievalStatus: 'unavailable',
        }),
      }),
      { asOf }
    );
    expect(unavailable.status).toBe(HEALTH_STATUSES.UNAVAILABLE);

    const stale = evaluateSourceHealth(
      makeDoc({
        provenance: createProvenance({
          sourceName: 'PMC',
          sourceUrl: 'https://www.pmc.gov.in',
          publishedAt: '2026-03-01',
          retrievedAt: '2026-04-01T00:00:00Z',
          reviewedAt: '2026-04-01T00:00:00Z',
          documentVersion: '1.0.0',
          retrievalStatus: 'verified',
        }),
      }),
      { asOf }
    );
    expect(stale.status).toBe(HEALTH_STATUSES.STALE);

    const dueSoon = evaluateSourceHealth(
      makeDoc({
        provenance: createProvenance({
          sourceName: 'PMC',
          sourceUrl: 'https://www.pmc.gov.in',
          publishedAt: '2026-07-01',
          retrievedAt: '2026-07-20T00:00:00Z',
          reviewedAt: '2026-07-20T00:00:00Z',
          documentVersion: '1.0.0',
          retrievalStatus: 'verified',
        }),
      }),
      { asOf }
    );
    expect(dueSoon.status).toBe(HEALTH_STATUSES.REVIEW_DUE_SOON);

    const healthy = evaluateSourceHealth(makeDoc(), { asOf });
    expect(healthy.status).toBe(HEALTH_STATUSES.HEALTHY);
  });

  it('builds a traceability audit for all official records', () => {
    const good = makeDoc({ id: 'doc-good' });
    const report = buildTraceabilityReport([good]);
    expect(report.totalOfficialRecords).toBe(1);
    expect(report.traceableCount).toBe(1);
    expect(report.untraceableCount).toBe(0);
  });
});
