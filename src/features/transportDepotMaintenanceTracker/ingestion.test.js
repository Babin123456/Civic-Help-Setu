import { describe, expect, it } from 'vitest';
import {
  createCorrectionItem,
  detectConflicts,
  evaluateSourceHealth,
  ingestBatch,
  transitionCorrectionStatus,
  validateRecord,
} from './ingestion.js';
import { INITIAL_RECORDS, REFERENCE_CLOCK, SAMPLE_INGESTION_PRESETS } from './catalog.js';
import { SCHEMA_VERSION } from './schemas.js';

describe('ingestion — validation, dedupe, version evolution, conflicts & health', () => {
  it('validates every record in the initial public catalog', () => {
    const knownDocIds = new Set(
      INITIAL_RECORDS.filter((r) => r.entityType === 'document').map((r) => r.id),
    );
    for (const record of INITIAL_RECORDS) {
      const result = validateRecord(record, knownDocIds);
      expect(result.valid, `Record ${record.id}: ${result.errors.join('; ')}`).toBe(true);
    }
  });

  it('rejects service impact without a dated official notice and rejects fabricated live status', () => {
    const invalid = {
      id: 'proj-untraced',
      entityType: 'project',
      schemaVersion: SCHEMA_VERSION,
      dataLayer: 'official',
      authorityId: 'auth-pmpml-pune',
      locationId: 'loc-pune-shivajinagar',
      title: 'Untraced Route Impact',
      workNoticeStage: 'active',
      serviceDiversionStage: 'active_diversion',
      passengerInfoStage: 'advisory_issued',
      depotAssetInventory: {
        assetTag: 'TAG-1',
        assetCategory: 'boarding_bay',
        assetSummary: 'Bay',
        unitCount: 1,
      },
      maintenanceContract: { contractRef: 'C-1' },
      affectedRoutes: ['Route 10'],
      impactTypes: ['route_diversion'],
      linkedNoticeIds: [],
      liveOperationalStatus: 'delayed',
      provenance: {
        sourceName: 'PMPML',
        sourceUrl: 'https://pmpml.gov.in/test',
        publishedAt: '2026-12-20',
        retrievedAt: '2026-12-19T00:00:00Z',
        reviewedAt: '2026-12-20',
        documentVersion: '1.0.0',
        retrievalStatus: 'available',
      },
    };
    const res = validateRecord(invalid);
    expect(res.valid).toBe(false);
    expect(res.errors.some((e) => e.includes('linked official') || e.includes('at least one dated official notice'))).toBe(true);
    expect(res.errors.some((e) => e.includes('liveOperationalStatus'))).toBe(true);
    expect(res.errors.some((e) => e.includes('earlier than provenance.publishedAt'))).toBe(true);
  });

  it('deduplicates identical records and rejects mutated payloads reusing same version', () => {
    const existingDoc = INITIAL_RECORDS.find((r) => r.id === 'doc-p2-work-notice');
    const dupReport = ingestBatch(INITIAL_RECORDS, [existingDoc], {
      role: 'editor',
      now: REFERENCE_CLOCK,
    });
    expect(dupReport.duplicates).toHaveLength(1);
    expect(dupReport.added).toHaveLength(0);

    const mutated = {
      ...existingDoc,
      title: 'Silently altered title with same version string',
    };
    const mutatedReport = ingestBatch(INITIAL_RECORDS, [mutated], {
      role: 'editor',
      now: REFERENCE_CLOCK,
    });
    expect(mutatedReport.rejected).toHaveLength(1);
    expect(mutatedReport.rejected[0].errors[0]).toMatch(/reuses existing version/i);
  });

  it('archives prior snapshot when newer semantic version supersedes existing series', () => {
    const batch = SAMPLE_INGESTION_PRESETS.validSupersede.payload;
    const report = ingestBatch(INITIAL_RECORDS, batch, {
      role: 'editor',
      now: REFERENCE_CLOCK,
    });
    expect(report.superseded).toHaveLength(1);
    expect(report.superseded[0].fromVersion).toBe('1.1.0');
    expect(report.superseded[0].toVersion).toBe('1.2.0');

    const updated = report.records.find((r) => r.id === 'doc-p1-work-notice');
    expect(updated.provenance.documentVersion).toBe('1.2.0');
    expect(updated.archivedHistory.length).toBeGreaterThanOrEqual(2);
    expect(updated.archivedHistory[updated.archivedHistory.length - 1].provenance.retrievalStatus).toBe('archived');
    expect(updated.archivedHistory[updated.archivedHistory.length - 1].provenance.supersededBy).toBe(
      'doc-p1-work-notice@1.2.0',
    );
  });

  it('auto-migrates legacy v0.9.0 records and blocks unauthorized ingestion roles', () => {
    const legacyBatch = SAMPLE_INGESTION_PRESETS.legacyMigration.payload;
    expect(() =>
      ingestBatch(INITIAL_RECORDS, legacyBatch, { role: 'reviewer', now: REFERENCE_CLOCK }),
    ).toThrow(/does not have permission/);

    const report = ingestBatch(INITIAL_RECORDS, legacyBatch, {
      role: 'editor',
      now: REFERENCE_CLOCK,
    });
    expect(report.migrated).toContain('doc-p2-legacy-info');
    expect(report.added).toContain('doc-p2-legacy-info');
  });

  it('detects conflicting official notices and evaluates priority-ordered source health', () => {
    const conflicts = detectConflicts(INITIAL_RECORDS);
    expect(conflicts.some((c) => c.projectId === 'proj-chn-koyambedu-shelter')).toBe(true);

    const staleProj = INITIAL_RECORDS.find((r) => r.id === 'proj-pune-hadapsar-pit');
    expect(evaluateSourceHealth(staleProj, { now: REFERENCE_CLOCK }).state).toBe('stale');

    const unavailProj = INITIAL_RECORDS.find((r) => r.id === 'proj-kol-saltlake-amenities');
    expect(evaluateSourceHealth(unavailProj, { now: REFERENCE_CLOCK }).state).toBe('unavailable');

    const healthyProj = INITIAL_RECORDS.find((r) => r.id === 'proj-blr-whitefield-ev');
    expect(evaluateSourceHealth(healthyProj, { now: REFERENCE_CLOCK }).state).toBe('healthy');
  });

  it('enforces RBAC on correction queue transitions without mutating official records', () => {
    const created = createCorrectionItem(
      {
        targetRecordId: 'proj-pune-shivajinagar-bay',
        category: 'amenity_impact_update',
        summary: 'Ramp signage needs updated bay label',
        details: 'Portable ramp moved slightly south near Metro Gate 2 notice pole.',
      },
      { now: REFERENCE_CLOCK, id: 'corr-test-1' },
    );
    expect(created.valid).toBe(true);
    expect(created.item.dataLayer).toBe('public_submission');
    expect(created.item.isOfficialFinding).toBe(false);

    expect(() =>
      transitionCorrectionStatus(created.item, 'under_review', {
        role: 'contributor',
        now: REFERENCE_CLOCK,
      }),
    ).toThrow(/does not have permission/);

    const step1 = transitionCorrectionStatus(created.item, 'under_review', {
      role: 'reviewer',
      reviewerNote: 'Checking next dated PMPML circular.',
      now: REFERENCE_CLOCK,
    });
    expect(step1.updated.status).toBe('under_review');
    expect(step1.audit.actorRole).toBe('reviewer');

    const step2 = transitionCorrectionStatus(step1.updated, 'verified_for_draft', {
      role: 'reviewer',
      reviewerNote: 'Verified against official poster.',
      now: REFERENCE_CLOCK,
    });
    expect(step2.updated.status).toBe('verified_for_draft');
    expect(step2.updated.isOfficialFinding).toBe(false);
  });
});
