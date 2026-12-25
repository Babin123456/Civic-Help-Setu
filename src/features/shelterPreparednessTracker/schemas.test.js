import { describe, expect, it } from 'vitest';
import {
  CURRENT_SCHEMA_VERSION,
  compareSemver,
  computeSha256Checksum,
  diffRecordVersions,
  isOfficialGovUrl,
  isValidChecksum,
  matchJurisdiction,
  migrateRecordToCurrentVersion,
} from './schemas.js';

describe('shelterPreparednessTracker schemas & checksums', () => {
  it('computes standard FIPS 180-4 SHA-256 checksums deterministically', () => {
    expect(computeSha256Checksum('abc')).toBe(
      'sha256:ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
    );
    expect(isValidChecksum(computeSha256Checksum('shelter-doc-v1'))).toBe(true);
    expect(isValidChecksum('md5:1234')).toBe(false);
  });

  it('accepts only HTTPS .gov.in and .nic.in URLs for official disclosures', () => {
    expect(isOfficialGovUrl('https://balasore.nic.in/disaster-management/')).toBe(true);
    expect(isOfficialGovUrl('https://ndma.gov.in/report.pdf')).toBe(true);
    expect(isOfficialGovUrl('http://ndma.gov.in/report.pdf')).toBe(false);
    expect(isOfficialGovUrl('https://example.com/report.pdf')).toBe(false);
    expect(isOfficialGovUrl('javascript:alert(1)')).toBe(false);
  });

  it('compares semantic versions accurately', () => {
    expect(compareSemver('1.1.0', '1.0.9')).toBe(1);
    expect(compareSemver('1.0.0', '1.0.0')).toBe(0);
    expect(compareSemver('0.9.5', '1.0.0')).toBe(-1);
    expect(Number.isNaN(compareSemver('v1', '1.0.0'))).toBe(true);
  });

  it('migrates legacy v0.9.0 action items without inferring verified closure', () => {
    const legacy = {
      schemaVersion: '0.9.0',
      id: 'act-legacy-1',
      entityType: 'actionItem',
      layer: 'official',
      status: 'closed',
      sourceName: 'Legacy District Sheet',
      sourceUrl: 'https://ndma.gov.in/legacy',
      publishedAt: '2025-01-01T00:00:00Z',
      retrievedAt: '2025-01-05T00:00:00Z',
      verifiedAt: '2025-01-06T00:00:00Z',
      documentVersion: '0.9.0',
    };

    const migrated = migrateRecordToCurrentVersion(legacy);
    expect(migrated.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(migrated.migratedFromVersion).toBe('0.9.0');
    expect(migrated.dataLayer).toBe('official');
    expect(migrated.recommendationStatus).toBe('agency_reported_complete');
    expect(migrated.verificationStatus).toBe('unverified');
    expect(migrated.verifiedClosedAt).toBeNull();
    expect(migrated.provenance.sourceUrl).toBe('https://ndma.gov.in/legacy');
    expect(migrated.provenance.lastVerifiedAt).toBe('2025-01-06T00:00:00Z');
  });

  it('computes field-level diffs including nested provenance changes', () => {
    const prev = {
      id: 'doc-1',
      title: 'Draft Audit',
      provenance: { documentVersion: '1.0.0', retrievalStatus: 'active' },
      archivedHistory: [],
    };
    const next = {
      id: 'doc-1',
      title: 'Final Audit',
      provenance: { documentVersion: '1.1.0', retrievalStatus: 'active' },
      archivedHistory: [{ id: 'old' }],
    };
    const diffs = diffRecordVersions(prev, next);
    expect(diffs).toEqual([
      { field: 'provenance.documentVersion', before: '1.0.0', after: '1.1.0' },
      { field: 'title', before: 'Draft Audit', after: 'Final Audit' },
    ]);
  });

  it('matches jurisdictions accurately and catches state, district, and code mismatches', () => {
    const districtAuth = {
      name: 'Balasore DDMA',
      state: 'Odisha',
      districts: ['Balasore'],
      jurisdictionLevel: 'district',
    };
    const nationalAuth = {
      name: 'NDMA',
      state: 'National',
      districts: ['*'],
      jurisdictionLevel: 'national',
    };
    const balasoreLoc = {
      state: 'Odisha',
      district: 'Balasore',
      administrativeCode: 'OD-BLS-BHG',
    };
    const puriLoc = {
      state: 'Odisha',
      district: 'Puri',
      administrativeCode: 'OD-PRI-001',
    };
    const tnLoc = {
      state: 'Tamil Nadu',
      district: 'Nagapattinam',
      administrativeCode: 'TN-NGP-VDR',
    };

    expect(matchJurisdiction(districtAuth, balasoreLoc, { reportingJurisdictionCode: 'OD-BLS-BHG' }).status).toBe('matched');
    expect(matchJurisdiction(nationalAuth, tnLoc).status).toBe('matched');
    expect(matchJurisdiction(districtAuth, tnLoc).status).toBe('state_mismatch');
    expect(matchJurisdiction(districtAuth, puriLoc).status).toBe('district_mismatch');
    expect(matchJurisdiction(districtAuth, balasoreLoc, { reportingJurisdictionCode: 'OD-WRONG' }).status).toBe('code_mismatch');
    expect(matchJurisdiction(null, balasoreLoc).status).toBe('incomplete');
  });
});
