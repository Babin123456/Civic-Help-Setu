import { describe, expect, it } from 'vitest';
import {
  DATA_LAYERS,
  SCHEMA_VERSION,
  compareSemver,
  diffRecordVersions,
  findForbiddenKeys,
  isOfficialGovernmentUrl,
  isValidIsoDate,
  migrateRecordToCurrentVersion,
} from './schemas.js';

describe('socialCareFacilityExplorer schemas', () => {
  it('validates HTTPS official government URLs strictly', () => {
    expect(isOfficialGovernmentUrl('https://socialjustice.gov.in/')).toBe(true);
    expect(isOfficialGovernmentUrl('https://wcd.nic.in/schemes')).toBe(true);
    expect(isOfficialGovernmentUrl('http://socialjustice.gov.in/')).toBe(false);
    expect(isOfficialGovernmentUrl('https://example.com/gov.in')).toBe(false);
    expect(isOfficialGovernmentUrl('javascript:alert(1)')).toBe(false);
  });

  it('validates ISO-8601 calendar dates accurately', () => {
    expect(isValidIsoDate('2026-12-10')).toBe(true);
    expect(isValidIsoDate('2026-02-30')).toBe(false);
    expect(isValidIsoDate('10-12-2026')).toBe(false);
  });

  it('migrates legacy v0.9.0 project records into separated v1.0.0 stages', () => {
    const legacy = {
      id: 'fac_legacy_1',
      entityType: 'project',
      version: '0.9.0',
      layer: 'community',
      title: 'Legacy Home',
      authorityId: 'auth_mosje',
      serviceId: 'svc_senior_care',
      locationId: 'loc_1',
      stage: 'charter_and_inspection',
      sourceName: 'MoSJE',
      sourceUrl: 'https://socialjustice.gov.in/',
      publishedAt: '2026-01-10',
      retrievedAt: '2026-01-15T10:00:00Z',
      reviewedAt: '2026-01-15',
      documentVersion: '1.0.0',
      retrievalStatus: 'verified',
    };

    const migrated = migrateRecordToCurrentVersion(legacy);
    expect(migrated.schemaVersion).toBe(SCHEMA_VERSION);
    expect(migrated.migratedFromVersion).toBe('0.9.0');
    expect(migrated.dataLayer).toBe(DATA_LAYERS.PUBLIC_SUBMISSION);
    expect(migrated.standardStage).toBe('published_charter');
    expect(migrated.inspectionStage).toBe('report_published');
    expect(migrated.complaintProcessStage).toBe('unavailable');
    expect(migrated.actionStage).toBe('unavailable');
    expect(migrated.stage).toBeUndefined();
    expect(migrated.provenance.sourceUrl).toBe('https://socialjustice.gov.in/');
    expect(migrated.sourceUrl).toBeUndefined();
  });

  it('rejects unsupported schema versions during migration', () => {
    expect(() =>
      migrateRecordToCurrentVersion({ id: 'x', schemaVersion: '3.0.0', entityType: 'document' })
    ).toThrow(/Unsupported schemaVersion/);
  });

  it('computes deterministic diffs across nested provenance fields', () => {
    const prev = {
      id: 'doc_1',
      actionStage: 'in_progress_reported',
      provenance: { documentVersion: '1.0.0', reviewedAt: '2026-04-20' },
    };
    const curr = {
      id: 'doc_2',
      actionStage: 'closure_claimed_by_authority',
      provenance: { documentVersion: '2.0.0', reviewedAt: '2026-12-10' },
    };

    const diffs = diffRecordVersions(prev, curr);
    expect(diffs).toEqual(
      expect.arrayContaining([
        { field: 'actionStage', before: 'in_progress_reported', after: 'closure_claimed_by_authority' },
        { field: 'provenance.documentVersion', before: '1.0.0', after: '2.0.0' },
        { field: 'provenance.reviewedAt', before: '2026-04-20', after: '2026-12-10' },
      ])
    );
  });

  it('detects both PII keys and unsupported rating/certification keys', () => {
    const found = findForbiddenKeys({
      id: 'doc_bad',
      complainantName: 'Private Person',
      meta: { facilityRating: 4.5, certified: true, aadhaarNumber: '1234' },
    });
    expect(found.map((f) => f.key)).toEqual(
      expect.arrayContaining(['complainantName', 'facilityRating', 'certified', 'aadhaarNumber'])
    );
  });

  it('compares semantic versions correctly', () => {
    expect(compareSemver('1.0.0', '1.1.0')).toBeLessThan(0);
    expect(compareSemver('2.0.0', '1.9.9')).toBeGreaterThan(0);
    expect(compareSemver('1.2.3', '1.2.3')).toBe(0);
  });
});
