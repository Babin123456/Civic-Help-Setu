import { describe, expect, it } from 'vitest';
import {
  TRACKER_SCHEMA_VERSION,
  compareSemver,
  computeRevisionDiff,
  computeSha256Checksum,
  isOfficialGovDomainUrl,
  isValidSha256Checksum,
  matchAuthorityJurisdiction,
  migrateLegacyRecord,
} from './models.js';

describe('shelterInspectionTracker models', () => {
  it('computes standard FIPS 180-4 SHA-256 checksums deterministically', () => {
    expect(computeSha256Checksum('abc')).toBe(
      'sha256:ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
    );
    expect(isValidSha256Checksum(computeSha256Checksum('shelter-record'))).toBe(true);
    expect(isValidSha256Checksum('sha1:deadbeef')).toBe(false);
  });

  it('allows only HTTPS .gov.in and .nic.in domains for official disclosures', () => {
    expect(isOfficialGovDomainUrl('https://balasore.nic.in/disaster-management/')).toBe(true);
    expect(isOfficialGovDomainUrl('https://ndma.gov.in/preparedness')).toBe(true);
    expect(isOfficialGovDomainUrl('http://ndma.gov.in/preparedness')).toBe(false);
    expect(isOfficialGovDomainUrl('https://example.com/notice.pdf')).toBe(false);
    expect(isOfficialGovDomainUrl('javascript:alert(1)')).toBe(false);
  });

  it('compares semantic versions properly', () => {
    expect(compareSemver('1.2.0', '1.1.9')).toBe(1);
    expect(compareSemver('1.0.0', '1.0.0')).toBe(0);
    expect(compareSemver('0.9.0', '1.0.0')).toBe(-1);
    expect(Number.isNaN(compareSemver('bad', '1.0.0'))).toBe(true);
  });

  it('migrates legacy v0.9.0 action items without inferring verified closure', () => {
    const legacy = {
      schemaVersion: '0.9.0',
      id: 'act-old-1',
      entityType: 'actionItem',
      layer: 'official',
      status: 'closed',
      sourceName: 'Legacy Sheet',
      sourceUrl: 'https://ndma.gov.in/legacy',
      publishedAt: '2025-02-01T00:00:00Z',
      retrievedAt: '2025-02-05T00:00:00Z',
      verifiedAt: '2025-02-06T00:00:00Z',
      documentVersion: '0.9.0',
    };

    const migrated = migrateLegacyRecord(legacy);
    expect(migrated.schemaVersion).toBe(TRACKER_SCHEMA_VERSION);
    expect(migrated.migratedFromVersion).toBe('0.9.0');
    expect(migrated.entityKind).toBe('actionPlan');
    expect(migrated.dataOrigin).toBe('official');
    expect(migrated.recommendationState).toBe('agency_reported_complete');
    expect(migrated.verificationState).toBe('unverified');
    expect(migrated.verifiedClosedAt).toBeNull();
    expect(migrated.provenance.sourceUrl).toBe('https://ndma.gov.in/legacy');
    expect(migrated.provenance.lastVerifiedAt).toBe('2025-02-06T00:00:00Z');
  });

  it('computes deterministic nested revision diffs ignoring revisionHistory', () => {
    const prev = {
      id: 'doc-1',
      title: 'Initial Inspection',
      provenance: { documentVersion: '1.0.0', retrievalStatus: 'active' },
      revisionHistory: [],
    };
    const next = {
      id: 'doc-1',
      title: 'Revised Inspection',
      provenance: { documentVersion: '1.1.0', retrievalStatus: 'active' },
      revisionHistory: [{ id: 'archived-1' }],
    };
    expect(computeRevisionDiff(prev, next)).toEqual([
      { field: 'provenance.documentVersion', before: '1.0.0', after: '1.1.0' },
      { field: 'title', before: 'Initial Inspection', after: 'Revised Inspection' },
    ]);
  });

  it('matches jurisdictions accurately and flags state, district, code, and missing mismatches', () => {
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
    const balasore = { state: 'Odisha', district: 'Balasore', administrativeCode: 'OD-BLS-BHG' };
    const puri = { state: 'Odisha', district: 'Puri', administrativeCode: 'OD-PRI-001' };
    const tn = { state: 'Tamil Nadu', district: 'Nagapattinam', administrativeCode: 'TN-NGP-VDR' };

    expect(matchAuthorityJurisdiction(districtAuth, balasore, { reportingJurisdictionCode: 'OD-BLS-BHG' }).status).toBe('matched');
    expect(matchAuthorityJurisdiction(nationalAuth, tn).status).toBe('matched');
    expect(matchAuthorityJurisdiction(districtAuth, tn).status).toBe('state_mismatch');
    expect(matchAuthorityJurisdiction(districtAuth, puri).status).toBe('district_mismatch');
    expect(matchAuthorityJurisdiction(districtAuth, balasore, { reportingJurisdictionCode: 'OD-MISMATCH' }).status).toBe('code_mismatch');
    expect(matchAuthorityJurisdiction(null, balasore).status).toBe('incomplete');
  });
});
