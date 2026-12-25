import { describe, expect, it } from 'vitest';
import {
  classifyActionHealth,
  classifyRecordHealth,
  detectConflicts,
  ingestRecordBatch,
  validateRecord,
  verifyDocumentChecksum,
} from './ingestion.js';
import { computeSha256Checksum } from './schemas.js';

function baseDoc(overrides = {}) {
  const payload = overrides.contentPayloadText ?? 'DOC:test|v1.0.0';
  return {
    schemaVersion: '1.0.0',
    id: 'doc-test-1',
    logicalSeriesId: 'series-test-1',
    entityType: 'document',
    dataLayer: 'official',
    isOfficialFinding: true,
    title: 'Test Preparedness Inspection',
    documentType: 'preparedness_inspection',
    authorityId: 'auth-1',
    reportingPeriodId: 'period-1',
    contentPayloadText: payload,
    archivedHistory: [],
    provenance: {
      sourceName: 'District Portal',
      sourceUrl: 'https://balasore.nic.in/doc.pdf',
      publishedAt: '2026-10-01T09:00:00Z',
      retrievedAt: '2026-10-05T09:00:00Z',
      lastVerifiedAt: '2026-12-01T09:00:00Z',
      documentVersion: '1.0.0',
      retrievalStatus: 'active',
      checksum: computeSha256Checksum(payload),
    },
    ...overrides,
  };
}

describe('shelterPreparednessTracker ingestion & source health', () => {
  it('verifies valid checksums and rejects tampered document payloads', () => {
    const valid = baseDoc();
    expect(verifyDocumentChecksum(valid).status).toBe('verified');
    expect(validateRecord(valid).valid).toBe(true);

    const tampered = baseDoc({ contentPayloadText: 'TAMPERED PAYLOAD' });
    tampered.provenance = {
      ...tampered.provenance,
      checksum: computeSha256Checksum('ORIGINAL PAYLOAD'),
    };
    expect(verifyDocumentChecksum(tampered).status).toBe('mismatch');
    const res = validateRecord(tampered);
    expect(res.valid).toBe(false);
    expect(res.errors.join(' ')).toContain('checksum mismatch');
  });

  it('rejects layer spoofing, forbidden PII keys, and out-of-scope certification keys', () => {
    const spoofed = baseDoc({ dataLayer: 'community_submitted', isOfficialFinding: true });
    expect(validateRecord(spoofed).valid).toBe(false);

    const withPii = baseDoc({ evacueeName: 'Private Person' });
    expect(validateRecord(withPii).errors.join(' ')).toContain('Forbidden PII');

    const withCert = baseDoc({ isCertifiedReady: true, readinessScore: 99 });
    expect(validateRecord(withCert).errors.join(' ')).toContain('Out-of-scope certification');
  });

  it('enforces separation between recommendation and verified closure', () => {
    const badAction = {
      schemaVersion: '1.0.0',
      id: 'act-bad',
      entityType: 'actionItem',
      dataLayer: 'official',
      isOfficialFinding: true,
      title: 'Test action',
      facilityId: 'fac-1',
      inspectionDocumentId: 'doc-1',
      responsibleAuthorityId: 'auth-1',
      category: 'fire_safety',
      priority: 'high',
      recommendationStatus: 'agency_reported_complete',
      verificationStatus: 'verified_closed',
      followUpDocumentIds: [],
      verifiedClosedAt: null,
      provenance: {
        sourceName: 'District Portal',
        sourceUrl: 'https://ndma.gov.in/doc',
        publishedAt: '2026-10-01T09:00:00Z',
        retrievedAt: '2026-10-02T09:00:00Z',
        lastVerifiedAt: '2026-10-02T09:00:00Z',
        documentVersion: '1.0.0',
        retrievalStatus: 'active',
      },
    };
    const res = validateRecord(badAction);
    expect(res.valid).toBe(false);
    expect(res.errors.join(' ')).toContain('followUpDocumentId');
    expect(res.errors.join(' ')).toContain('verifiedClosedAt');
  });

  it('deduplicates exact duplicates, rejects mutated same-version payloads, and archives version updates', () => {
    const v1 = baseDoc();
    const initial = ingestRecordBatch([], [v1]);
    expect(initial.report.accepted).toHaveLength(1);

    // Exact duplicate
    const dup = ingestRecordBatch(initial.records, [baseDoc()]);
    expect(dup.report.skippedDuplicates).toHaveLength(1);

    // Mutated payload reusing same version
    const mutated = baseDoc({ title: 'Silently Edited Title' });
    const rejected = ingestRecordBatch(initial.records, [mutated]);
    expect(rejected.report.rejected).toHaveLength(1);
    expect(rejected.report.rejected[0].errors[0]).toContain('reuses existing documentVersion');

    // Valid newer version
    const v2 = baseDoc({
      id: 'doc-test-2',
      title: 'Updated Preparedness Inspection',
      contentPayloadText: 'DOC:test|v1.1.0',
      provenance: {
        ...v1.provenance,
        documentVersion: '1.1.0',
        checksum: computeSha256Checksum('DOC:test|v1.1.0'),
      },
    });
    const updated = ingestRecordBatch(initial.records, [v2]);
    expect(updated.report.updated).toHaveLength(1);
    expect(updated.records[0].archivedHistory).toHaveLength(1);
    expect(updated.records[0].archivedHistory[0].provenance.retrievalStatus).toBe('archived');
    expect(updated.records[0].archivedHistory[0].provenance.supersededBy).toBe('doc-test-2');
    expect(updated.report.versionDiffs[0].diffs.some((d) => d.field === 'title')).toBe(true);
  });

  it('detects cross-authority conflicts side-by-side and ignores clean inspection-to-closure progression', () => {
    const baseline = baseDoc({
      id: 'doc-baseline',
      logicalSeriesId: 'series-base',
      documentType: 'preparedness_inspection',
      provenance: { ...baseDoc().provenance, publishedAt: '2026-04-01T09:00:00Z' },
      actionClaims: [{ actionId: 'act-clean', recommendationStatus: 'open', verificationStatus: 'unverified', targetDate: '2026-06-15' }],
    });
    const cleanClosure = baseDoc({
      id: 'doc-close',
      logicalSeriesId: 'series-close',
      documentType: 'follow_up_verification',
      provenance: { ...baseDoc().provenance, publishedAt: '2026-10-01T09:00:00Z' },
      actionClaims: [{ actionId: 'act-clean', recommendationStatus: 'agency_reported_complete', verificationStatus: 'verified_closed', targetDate: '2026-06-15' }],
    });
    expect(detectConflicts([baseline, cleanClosure])).toHaveLength(0);

    const docA = baseDoc({
      id: 'doc-a',
      logicalSeriesId: 'series-a',
      actionClaims: [{ actionId: 'act-1', verificationStatus: 'pending_verification', targetDate: '2026-09-01' }],
    });
    const docB = baseDoc({
      id: 'doc-b',
      logicalSeriesId: 'series-b',
      actionClaims: [{ actionId: 'act-1', verificationStatus: 'reopened', targetDate: '2026-12-30' }],
    });

    const conflicts = detectConflicts([docA, docB]);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].conflictFields).toContain('verificationStatus');
    expect(conflicts[0].conflictFields).toContain('targetDate');

    expect(classifyRecordHealth(docA, '2026-12-25T12:00:00Z').status).toBe('healthy');
    expect(classifyRecordHealth(docA, '2026-12-25T12:00:00Z', new Set(['doc-a'])).status).toBe('conflicting');

    const staleDoc = baseDoc({
      provenance: { ...docA.provenance, lastVerifiedAt: '2026-03-01T00:00:00Z' },
    });
    expect(classifyRecordHealth(staleDoc, '2026-12-25T12:00:00Z').status).toBe('stale');

    const withdrawnDoc = baseDoc({
      provenance: { ...docA.provenance, retrievalStatus: 'withdrawn' },
    });
    expect(classifyRecordHealth(withdrawnDoc, '2026-12-25T12:00:00Z').status).toBe('unavailable');
  });

  it('flags overdue, stale, and agency-reported unverified action states', () => {
    const asOf = '2026-12-25T12:00:00Z';
    const agencyClaim = {
      id: 'a1',
      recommendationStatus: 'agency_reported_complete',
      verificationStatus: 'pending_verification',
      targetDate: '2026-10-01',
      followUpDocumentIds: [],
      provenance: { lastVerifiedAt: '2026-12-01T00:00:00Z' },
    };
    expect(classifyActionHealth(agencyClaim, asOf).state).toBe('agency_claim_unverified');

    const overdue = {
      id: 'a2',
      recommendationStatus: 'open',
      verificationStatus: 'unverified',
      targetDate: '2026-08-01',
      followUpDocumentIds: [],
      provenance: { lastVerifiedAt: '2026-12-01T00:00:00Z' },
    };
    expect(classifyActionHealth(overdue, asOf).state).toBe('overdue_unverified');

    const staleState = {
      id: 'a3',
      recommendationStatus: 'in_progress',
      verificationStatus: 'unverified',
      targetDate: '2027-02-01',
      followUpDocumentIds: [],
      provenance: { lastVerifiedAt: '2026-08-01T00:00:00Z' },
    };
    expect(classifyActionHealth(staleState, asOf).state).toBe('stale_action_state');
  });
});
