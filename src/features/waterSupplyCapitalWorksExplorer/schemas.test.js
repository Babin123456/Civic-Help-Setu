import { describe, expect, it } from 'vitest';
import {
  SCHEMA_VERSION,
  compareSemver,
  createProvenance,
  diffRecordVersions,
  findForbiddenKeys,
  isOfficialGovernmentUrl,
  isValidIsoDate,
  isValidIsoDateTime,
  isValidSemver,
  migrateRecordToCurrentVersion,
} from './schemas.js';

describe('waterSupplyCapitalWorksExplorer schemas', () => {
  it('validates semver, ISO dates, timestamps, and HTTPS government URLs', () => {
    expect(isValidSemver('1.2.3')).toBe(true);
    expect(isValidSemver('1.2')).toBe(false);
    expect(compareSemver('1.1.0', '1.0.9')).toBeGreaterThan(0);

    expect(isValidIsoDate('2026-11-28')).toBe(true);
    expect(isValidIsoDate('2026-02-30')).toBe(false);
    expect(isValidIsoDateTime('2026-11-28T09:15:00Z')).toBe(true);

    expect(isOfficialGovernmentUrl('https://www.pmc.gov.in/en/water-supply')).toBe(true);
    expect(isOfficialGovernmentUrl('https://phedwater.rajasthan.gov.in')).toBe(true);
    expect(isOfficialGovernmentUrl('http://www.pmc.gov.in')).toBe(false);
    expect(isOfficialGovernmentUrl('https://example.org/water')).toBe(false);
  });

  it('migrates legacy 0.9.0 project records without inferring household availability from completion', () => {
    const legacy = {
      id: 'proj-legacy-1',
      schemaVersion: '0.9.0',
      entityType: 'project',
      layer: 'official',
      title: 'Legacy Reservoir Project',
      stage: 'completed',
      sourceName: 'PMC Register',
      sourceUrl: 'https://www.pmc.gov.in/en/water-supply',
      publishedAt: '2026-05-01',
      retrievedAt: '2026-05-10T10:00:00Z',
      documentVersion: '1.0.0',
    };

    const result = migrateRecordToCurrentVersion(legacy);
    expect(result.migrated).toBe(true);
    expect(result.fromVersion).toBe('0.9.0');
    expect(result.toVersion).toBe(SCHEMA_VERSION);
    expect(result.record.migratedFromVersion).toBe('0.9.0');
    expect(result.record.dataLayer).toBe('official');
    expect(result.record.completionStage).toBe('completion_certificate_issued');
    expect(result.record.commissioningStage).toBe('unavailable');
    expect(result.record.connectionStage).toBe('unavailable');
    expect(result.record.wardServiceStage).toBe('unavailable');
    expect(result.record.provenance.sourceUrl).toBe('https://www.pmc.gov.in/en/water-supply');
  });

  it('computes field-level diffs including nested provenance changes', () => {
    const prev = {
      id: 'proj-1',
      commissioningStage: 'trial_run_reported',
      connectionStage: 'programme_announced',
      provenance: createProvenance({
        sourceName: 'PMC',
        sourceUrl: 'https://www.pmc.gov.in',
        publishedAt: '2026-06-01',
        retrievedAt: '2026-06-02T00:00:00Z',
        documentVersion: '1.0.0',
      }),
    };
    const curr = {
      ...prev,
      commissioningStage: 'commissioned_notice_issued',
      connectionStage: 'phase_in_progress',
      provenance: createProvenance({
        ...prev.provenance,
        publishedAt: '2026-10-01',
        retrievedAt: '2026-10-02T00:00:00Z',
        documentVersion: '1.1.0',
      }),
    };

    const diff = diffRecordVersions(prev, curr);
    expect(diff.hasChanges).toBe(true);
    expect(diff.previousVersion).toBe('1.0.0');
    expect(diff.currentVersion).toBe('1.1.0');
    const fields = diff.changes.map((c) => c.field);
    expect(fields).toContain('commissioningStage');
    expect(fields).toContain('connectionStage');
    expect(fields).toContain('provenance.documentVersion');
  });

  it('detects forbidden PII and out-of-scope accreditation/certification keys recursively', () => {
    const hits = findForbiddenKeys({
      id: 'doc-1',
      meta: {
        consumerNumber: 'CN-9999',
        complianceCertificate: true,
        nested: [{ legalDecision: 'approved' }],
      },
    });
    expect(hits).toContain('meta.consumerNumber');
    expect(hits).toContain('meta.complianceCertificate');
    expect(hits).toContain('meta.nested[0].legalDecision');
  });

  it('throws on unsupported schema versions', () => {
    expect(() => migrateRecordToCurrentVersion({ id: 'x', schemaVersion: '3.0.0' })).toThrow(
      /Unsupported schema version/
    );
  });
});
