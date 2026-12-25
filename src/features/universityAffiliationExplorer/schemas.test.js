import { describe, expect, it } from 'vitest';
import {
  CURRENT_SCHEMA_VERSION,
  DATA_LAYERS,
  LEGACY_SCHEMA_VERSION,
  diffRecordVersions,
  isOfficialPortalUrl,
  isValidIsoDate,
  migrateRecordToCurrentVersion,
  validateEntityRecord,
} from './schemas.js';
import { getInitialCatalogRecords } from './catalog.js';

describe('universityAffiliationExplorer schemas', () => {
  it('validates every seed catalog record across all 6 entity types', () => {
    const records = getInitialCatalogRecords();
    const seenTypes = new Set(records.map((r) => r.entityType));
    expect(Array.from(seenTypes).sort()).toEqual([
      'authority',
      'document',
      'location',
      'project',
      'service',
      'status',
    ]);

    records.forEach((record) => {
      const result = validateEntityRecord(record);
      expect(result.errors, `Record ${record.id} failed validation`).toEqual([]);
      expect(result.valid).toBe(true);
    });
  });

  it('accepts HTTPS official university/regulator hosts and rejects unsafe/unofficial hosts', () => {
    expect(isOfficialPortalUrl('https://www.unipune.ac.in/affiliation')).toBe(true);
    expect(isOfficialPortalUrl('https://www.pci.nic.in/approval_status.html')).toBe(true);
    expect(isOfficialPortalUrl('https://ncte.gov.in/website/index.aspx')).toBe(true);
    expect(isOfficialPortalUrl('https://www.annauniv.edu/cai/index.php')).toBe(true);
    expect(isOfficialPortalUrl('https://www.aicte-india.org/statistics/approved-institutes')).toBe(true);

    expect(isOfficialPortalUrl('http://www.unipune.ac.in')).toBe(false);
    expect(isOfficialPortalUrl('https://user:pass@www.unipune.ac.in')).toBe(false);
    expect(isOfficialPortalUrl('https://unofficial-blog.example.com')).toBe(false);
    expect(isOfficialPortalUrl('javascript:alert(1)')).toBe(false);
    expect(isOfficialPortalUrl('https://127.0.0.1/notice')).toBe(false);
  });

  it('rejects invalid calendar dates and retrievedAt earlier than publishedAt', () => {
    expect(isValidIsoDate('2026-02-29')).toBe(false);
    expect(isValidIsoDate('2026-11-18')).toBe(true);

    const badRecord = {
      ...getInitialCatalogRecords().find((r) => r.id === 'proj-sppu-bpharm-01'),
      provenance: {
        sourceName: 'SPPU',
        sourceUrl: 'https://www.unipune.ac.in/affiliation',
        publishedAt: '2026-12-15',
        retrievedAt: '2026-12-01T00:00:00Z',
        reviewedAt: '2026-12-15',
        documentVersion: '1.1.0',
        retrievalStatus: 'current',
        supersededBy: null,
      },
    };
    const res = validateEntityRecord(badRecord);
    expect(res.valid).toBe(false);
    expect(res.errors.join(' ')).toContain('retrievedAt cannot be earlier');
  });

  it('rejects forbidden PII and accreditation/certification keys', () => {
    const base = getInitialCatalogRecords().find((r) => r.id === 'proj-sppu-bpharm-01');
    const tainted = {
      ...base,
      isAccredited: true,
      studentEmail: 'student@example.com',
      email: 'a@b.com',
    };
    const res = validateEntityRecord(tainted);
    expect(res.valid).toBe(false);
    expect(res.errors.join(' ')).toContain('isAccredited');
    expect(res.errors.join(' ')).toContain('email');
  });

  it('enforces derived status records with isOfficialFinding: false', () => {
    const base = getInitialCatalogRecords().find((r) => r.entityType === 'status');
    expect(validateEntityRecord({ ...base, isOfficialFinding: true }).valid).toBe(false);
    expect(validateEntityRecord({ ...base, dataLayer: DATA_LAYERS.OFFICIAL }).valid).toBe(false);
  });

  it('migrates legacy v0.9.0 project records to v1.0.0 and preserves distinct stages', () => {
    const legacy = {
      id: 'proj-legacy-01',
      entityType: 'project',
      schemaVersion: LEGACY_SCHEMA_VERSION,
      layer: 'official',
      title: 'Legacy College — B.Sc.',
      courseName: 'B.Sc. Physics',
      academicYear: '2025-26',
      authorityId: 'auth-sppu-mh',
      serviceId: 'svc-ug-general-affiliation',
      locationId: 'loc-pune-pharm-01',
      approvalStatus: 'renewed',
      regulatorRequired: false,
      effectiveFrom: '2025-07-01',
      effectiveUntil: '2026-06-30',
      renewalDueDate: '2026-05-01',
      sourceName: 'SPPU Legacy',
      sourceUrl: 'https://www.unipune.ac.in/affiliation',
      publishedAt: '2025-06-01',
      retrievedAt: '2025-06-15T10:00:00Z',
      reviewedAt: '2025-06-15',
      documentVersion: '1.0.0',
      retrievalStatus: 'current',
    };

    const migrated = migrateRecordToCurrentVersion(legacy);
    expect(migrated.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(migrated.migratedFromVersion).toBe(LEGACY_SCHEMA_VERSION);
    expect(migrated.dataLayer).toBe(DATA_LAYERS.OFFICIAL);
    expect(migrated.affiliationStage).toBe('renewed');
    expect(migrated.regulatorApprovalStage).toBe('not_applicable');
    expect(migrated.correctionNoticeStage).toBe('none');
    expect(migrated.approvalStatus).toBeUndefined();
    expect(validateEntityRecord(migrated).valid).toBe(true);
  });

  it('computes deterministic field-level diffs including nested provenance', () => {
    const current = getInitialCatalogRecords().find((r) => r.id === 'proj-sppu-bpharm-01');
    const previous = current.archivedHistory[0];
    const diff = diffRecordVersions(previous, current);

    expect(diff.previousVersion).toBe('1.0.0');
    expect(diff.currentVersion).toBe('1.1.0');
    const changedFields = diff.changes.map((c) => c.field);
    expect(changedFields).toContain('affiliationStage');
    expect(changedFields).toContain('intakeApproved');
    expect(changedFields).toContain('provenance.documentVersion');
  });
});
