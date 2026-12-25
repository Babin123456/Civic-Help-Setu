import { describe, expect, it } from 'vitest';
import {
  LEGACY_SCHEMA_VERSION,
  SCHEMA_VERSION,
  compareSemver,
  diffRecordVersions,
  hasPassengerImpact,
  isValidIsoDate,
  isValidSemver,
  migrateRecordToCurrentVersion,
  validateOfficialUrl,
} from './schemas.js';

describe('schemas — versioning, provenance & URL validation', () => {
  it('validates and compares semantic versions', () => {
    expect(isValidSemver('1.0.0')).toBe(true);
    expect(isValidSemver('1.2')).toBe(false);
    expect(isValidSemver('v1.0.0')).toBe(false);
    expect(compareSemver('1.2.0', '1.1.9')).toBeGreaterThan(0);
    expect(compareSemver('1.0.0', '1.0.0')).toBe(0);
    expect(compareSemver('0.9.5', '1.0.0')).toBeLessThan(0);
  });

  it('validates ISO-8601 dates and timestamps', () => {
    expect(isValidIsoDate('2026-12-25')).toBe(true);
    expect(isValidIsoDate('2026-12-25T10:00:00Z')).toBe(true);
    expect(isValidIsoDate('25/12/2026')).toBe(false);
    expect(isValidIsoDate('not-a-date')).toBe(false);
  });

  it('restricts official URLs strictly to HTTPS .gov.in and .nic.in domains', () => {
    expect(validateOfficialUrl('https://pmpml.gov.in/notices/1').valid).toBe(true);
    expect(validateOfficialUrl('https://transport.nic.in/doc.pdf').valid).toBe(true);
    expect(validateOfficialUrl('http://pmpml.gov.in/notices/1').valid).toBe(false);
    expect(validateOfficialUrl('https://evil-gov.in/fake').valid).toBe(false);
    expect(validateOfficialUrl('https://gov.in.attacker.example/fake').valid).toBe(false);
    expect(validateOfficialUrl('https://user:pass@pmpml.gov.in/notices/1').valid).toBe(false);
    expect(validateOfficialUrl('javascript:alert(1)').valid).toBe(false);
  });

  it('migrates legacy v0.9.0 project without collapsing planned work into active diversion', () => {
    const legacy = {
      id: 'proj-legacy-1',
      entityType: 'project',
      schemaVersion: LEGACY_SCHEMA_VERSION,
      layer: 'official',
      stage: 'planned',
      hasDiversion: true,
      sourceName: 'Legacy Transport Bulletin',
      sourceUrl: 'https://pmpml.gov.in/legacy',
      publishedAt: '2026-11-01',
      retrievedAt: '2026-11-02T09:00:00Z',
      documentVersion: '1.0.0',
    };

    const { record, migrated } = migrateRecordToCurrentVersion(legacy);
    expect(migrated).toBe(true);
    expect(record.schemaVersion).toBe(SCHEMA_VERSION);
    expect(record.migratedFromVersion).toBe(LEGACY_SCHEMA_VERSION);
    expect(record.dataLayer).toBe('official');
    expect(record.workNoticeStage).toBe('planned');
    expect(record.serviceDiversionStage).toBe('unavailable');
    expect(record.passengerInfoStage).toBe('not_published');
    expect(record.provenance.sourceUrl).toBe('https://pmpml.gov.in/legacy');
    expect(record.provenance.documentVersion).toBe('1.0.0');
  });

  it('rejects unsupported schema versions during migration', () => {
    expect(() =>
      migrateRecordToCurrentVersion({ id: 'x', schemaVersion: '0.1.0' }),
    ).toThrow(/Unsupported schemaVersion/);
  });

  it('computes deterministic nested field diffs across versions', () => {
    const prev = {
      id: 'proj-1',
      workNoticeStage: 'planned',
      provenance: { documentVersion: '1.0.0', reviewedAt: '2026-11-22' },
    };
    const next = {
      id: 'proj-1',
      workNoticeStage: 'active',
      provenance: { documentVersion: '1.1.0', reviewedAt: '2026-12-22' },
      archivedHistory: [{ ignored: true }],
    };
    const diff = diffRecordVersions(prev, next);
    expect(diff).toEqual([
      { field: 'provenance.documentVersion', before: '1.0.0', after: '1.1.0' },
      { field: 'provenance.reviewedAt', before: '2026-11-22', after: '2026-12-22' },
      { field: 'workNoticeStage', before: 'planned', after: 'active' },
    ]);
  });

  it('detects when a project claims passenger impact', () => {
    expect(
      hasPassengerImpact({
        affectedRoutes: [],
        serviceDiversionStage: 'none_published',
        impactTypes: ['no_passenger_impact'],
      }),
    ).toBe(false);
    expect(
      hasPassengerImpact({
        affectedRoutes: ['Route 12'],
        serviceDiversionStage: 'none_published',
      }),
    ).toBe(true);
    expect(
      hasPassengerImpact({
        affectedRoutes: [],
        serviceDiversionStage: 'planned_diversion',
      }),
    ).toBe(true);
  });
});
