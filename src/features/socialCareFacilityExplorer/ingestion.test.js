import { describe, expect, it } from 'vitest';
import { SAMPLE_LEGACY_V09_RECORD, getInitialOfficialRecords } from './catalog.js';
import {
  canTransitionCorrectionStatus,
  classifySourceHealth,
  computeContentFingerprint,
  detectRecordConflicts,
  ingestRecordsBatch,
  validateCorrectionSubmission,
  validateRecord,
} from './ingestion.js';
import { HEALTH_STATUSES } from './schemas.js';

const AS_OF = '2026-12-25T12:00:00Z';

describe('socialCareFacilityExplorer ingestion & source health', () => {
  it('accepts every initial catalog record as valid schema v1.0.0', () => {
    const records = getInitialOfficialRecords();
    for (const rec of records) {
      const result = validateRecord(rec);
      expect(result.valid, `${rec.id}: ${result.errors.join('; ')}`).toBe(true);
    }
  });

  it('rejects records with complainant PII, unsupported ratings, bad dates, or non-gov official URLs', () => {
    const invalid = {
      id: 'doc_bad',
      entityType: 'document',
      schemaVersion: '1.0.0',
      dataLayer: 'official',
      logicalSeriesId: 'series_bad',
      projectId: 'fac_pune_sh_01_v2',
      authorityId: 'auth_mosje',
      category: 'inspection_report',
      title: 'Invalid Inspection Note',
      referenceNumber: 'BAD/01',
      summary: 'Testing validation boundaries.',
      complainantName: 'Should Be Blocked',
      starRating: 2,
      provenance: {
        sourceName: 'Blog',
        sourceUrl: 'https://example.org/post',
        publishedAt: '2026-12-10',
        retrievedAt: '2026-12-01T00:00:00Z',
        reviewedAt: '2026-12-10',
        documentVersion: 'v1',
        retrievalStatus: 'verified',
      },
    };
    const res = validateRecord(invalid);
    expect(res.valid).toBe(false);
    expect(res.errors.some((e) => /complainantName/.test(e))).toBe(true);
    expect(res.errors.some((e) => /starRating/.test(e))).toBe(true);
    expect(res.errors.some((e) => /gov\.in/.test(e))).toBe(true);
    expect(res.errors.some((e) => /earlier than/.test(e))).toBe(true);
    expect(res.errors.some((e) => /semantic version/.test(e))).toBe(true);
  });

  it('migrates legacy v0.9.0 record, deduplicates repeats, and rejects mutated same-version records', () => {
    const base = getInitialOfficialRecords();
    const firstPass = ingestRecordsBatch(base, [SAMPLE_LEGACY_V09_RECORD]);
    expect(firstPass.report.acceptedCount).toBe(1);
    expect(firstPass.report.migratedCount).toBe(1);

    // Re-ingest identical payload -> duplicate skipped
    const duplicatePass = ingestRecordsBatch(firstPass.records, [SAMPLE_LEGACY_V09_RECORD]);
    expect(duplicatePass.report.duplicateCount).toBe(1);
    expect(duplicatePass.report.acceptedCount).toBe(0);

    // Mutate content without bumping documentVersion -> rejected
    const mutated = { ...SAMPLE_LEGACY_V09_RECORD, summary: 'Silently mutated same version!' };
    const mutatedPass = ingestRecordsBatch(firstPass.records, [mutated]);
    expect(mutatedPass.report.rejectedCount).toBe(1);

    // Bump version -> accepted and prior revision archived
    const bumped = {
      ...SAMPLE_LEGACY_V09_RECORD,
      id: 'doc_demo_legacy_09_v2',
      documentVersion: '1.1.0',
      summary: 'Updated corrigendum v1.1.0.',
    };
    const versionPass = ingestRecordsBatch(firstPass.records, [bumped]);
    expect(versionPass.report.acceptedCount).toBe(1);
    expect(versionPass.report.supersededCount).toBe(1);
    const updatedDoc = versionPass.records.find((r) => r.id === 'doc_demo_legacy_09_v2');
    expect(updatedDoc.archivedHistory).toHaveLength(1);
    expect(updatedDoc.archivedHistory[0].provenance.retrievalStatus).toBe('archived');
    expect(updatedDoc.archivedHistory[0].provenance.supersededBy).toBe('doc_demo_legacy_09_v2');
  });

  it('detects active conflicting official corrective action disclosures', () => {
    const docs = getInitialOfficialRecords().filter((r) => r.entityType === 'document');
    const conflicts = detectRecordConflicts(docs);
    expect(conflicts.some((c) => c.projectId === 'fac_nagpur_cci_02' && c.conflictType === 'corrective_action_status_mismatch')).toBe(true);
    expect(conflicts.some((c) => c.projectId === 'fac_nagpur_cci_02' && c.conflictType === 'open_complaint_count_mismatch')).toBe(true);
  });

  it('classifies all source-health states in priority order', () => {
    const records = getInitialOfficialRecords();
    const docs = records.filter((r) => r.entityType === 'document');
    const conflicts = detectRecordConflicts(docs);

    const healthy = records.find((r) => r.id === 'fac_pune_sh_01_v2');
    const conflicting = records.find((r) => r.id === 'fac_nagpur_cci_02');
    const stale = records.find((r) => r.id === 'fac_lucknow_ws_03');
    const dueSoon = records.find((r) => r.id === 'fac_bengaluru_sc_05');
    const unavailable = records.find((r) => r.id === 'fac_patna_cp_06');
    const missingProv = { id: 'x', dataLayer: 'official', provenance: { sourceUrl: 'http://bad' } };

    expect(classifySourceHealth(healthy, { asOf: AS_OF, conflicts }).status).toBe(HEALTH_STATUSES.HEALTHY);
    expect(classifySourceHealth(conflicting, { asOf: AS_OF, conflicts }).status).toBe(HEALTH_STATUSES.CONFLICTING);
    expect(classifySourceHealth(stale, { asOf: AS_OF, conflicts }).status).toBe(HEALTH_STATUSES.STALE);
    expect(classifySourceHealth(dueSoon, { asOf: AS_OF, conflicts }).status).toBe(HEALTH_STATUSES.REVIEW_DUE_SOON);
    expect(classifySourceHealth(unavailable, { asOf: AS_OF, conflicts }).status).toBe(HEALTH_STATUSES.UNAVAILABLE);
    expect(classifySourceHealth(missingProv, { asOf: AS_OF, conflicts }).status).toBe(HEALTH_STATUSES.MISSING_PROVENANCE);
  });

  it('validates correction submissions and enforces allowed status transitions', () => {
    expect(
      validateCorrectionSubmission({
        correctionType: 'missing_document_link',
        targetRecordId: 'fac_jaipur_dr_04',
        summary: 'Short',
      }).valid
    ).toBe(false);

    expect(
      validateCorrectionSubmission({
        correctionType: 'missing_document_link',
        targetRecordId: 'fac_jaipur_dr_04',
        summary: 'Verified district notice board link is missing from complaint process.',
        referenceUrl: 'https://disabilityaffairs.gov.in/',
      }).valid
    ).toBe(true);

    expect(canTransitionCorrectionStatus('queued', 'under_review')).toBe(true);
    expect(canTransitionCorrectionStatus('queued', 'verified_for_draft')).toBe(false);
    expect(canTransitionCorrectionStatus('under_review', 'verified_for_draft')).toBe(true);
  });

  it('produces deterministic fingerprints ignoring archivedHistory', () => {
    const a = { id: 'd1', title: 'Test', archivedHistory: [] };
    const b = { title: 'Test', id: 'd1', archivedHistory: [{ id: 'old' }] };
    expect(computeContentFingerprint(a)).toBe(computeContentFingerprint(b));
  });
});
