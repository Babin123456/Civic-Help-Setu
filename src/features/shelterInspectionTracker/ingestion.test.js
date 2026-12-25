import { describe, expect, it } from 'vitest';
import { createInitialTrackerState } from './dataset.js';
import {
  checkDocumentChecksum,
  classifyActionState,
  classifySourceHealth,
  detectDisclosureConflicts,
  ingestRecordBatch,
  validateTrackerRecord,
} from './ingestion.js';
import { computeSha256Checksum } from './models.js';

function makeValidDoc(overrides = {}) {
  const payload = overrides.contentPayloadText ?? 'DOC:sample|v1.0.0';
  return {
    schemaVersion: '1.0.0',
    id: 'doc-sample-1',
    logicalSeriesId: 'series-sample-1',
    entityKind: 'document',
    dataOrigin: 'official',
    isOfficialFinding: true,
    title: 'Sample Preparedness Inspection',
    documentKind: 'inspection_record',
    authorityId: 'auth-1',
    reportingPeriodId: 'per-1',
    contentPayloadText: payload,
    revisionHistory: [],
    provenance: {
      sourceName: 'District Portal',
      sourceUrl: 'https://balasore.nic.in/doc.pdf',
      publishedAt: '2026-10-01T09:00:00Z',
      retrievedAt: '2026-10-03T09:00:00Z',
      lastVerifiedAt: '2026-12-01T09:00:00Z',
      documentVersion: '1.0.0',
      retrievalStatus: 'active',
      checksum: computeSha256Checksum(payload),
    },
    ...overrides,
  };
}

describe('shelterInspectionTracker ingestion & health monitoring', () => {
  it('validates every record in the initial dataset cleanly with verified checksums', () => {
    const { records } = createInitialTrackerState();
    for (const rec of records) {
      const res = validateTrackerRecord(rec, records);
      expect(res.valid, `${rec.id}: ${res.errors.join('; ')}`).toBe(true);
      if (rec.entityKind === 'document') {
        expect(checkDocumentChecksum(rec).status, rec.id).toBe('verified');
      }
    }
  });

  it('rejects tampered document checksums', () => {
    const tampered = makeValidDoc({ contentPayloadText: 'TAMPERED CONTENT' });
    tampered.provenance = {
      ...tampered.provenance,
      checksum: computeSha256Checksum('ORIGINAL CONTENT'),
    };
    expect(checkDocumentChecksum(tampered).status).toBe('mismatch');
    const res = validateTrackerRecord(tampered);
    expect(res.valid).toBe(false);
    expect(res.errors.join(' ')).toContain('checksum mismatch');
  });

  it('blocks layer spoofing, forbidden PII fields, and out-of-scope certification fields', () => {
    expect(validateTrackerRecord(makeValidDoc({ dataOrigin: 'community_submitted', isOfficialFinding: true })).valid).toBe(false);
    expect(validateTrackerRecord(makeValidDoc({ evacueeName: 'Private' })).errors.join(' ')).toContain('Forbidden PII');
    expect(validateTrackerRecord(makeValidDoc({ isCertifiedReady: true, safetyScore: 99 })).errors.join(' ')).toContain('Out-of-scope');
  });

  it('requires follow-up document and timestamp for verified_closed actions', () => {
    const badAction = {
      schemaVersion: '1.0.0',
      id: 'act-invalid',
      entityKind: 'actionPlan',
      dataOrigin: 'official',
      isOfficialFinding: true,
      title: 'Unverified closure attempt',
      assetId: 'ast-1',
      inspectionDocumentId: 'doc-1',
      responsibleAuthorityId: 'auth-1',
      domain: 'fire_safety',
      severity: 'high',
      recommendationState: 'agency_reported_complete',
      verificationState: 'verified_closed',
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
    const res = validateTrackerRecord(badAction);
    expect(res.valid).toBe(false);
    expect(res.errors.join(' ')).toContain('followUpDocumentId');
    expect(res.errors.join(' ')).toContain('verifiedClosedAt');
  });

  it('deduplicates exact copies, rejects mutated same-version payloads, and archives newer versions', () => {
    const v1 = makeValidDoc();
    const first = ingestRecordBatch([], [v1]);
    expect(first.report.accepted).toHaveLength(1);

    const dup = ingestRecordBatch(first.records, [makeValidDoc()]);
    expect(dup.report.skippedDuplicates).toHaveLength(1);

    const mutated = makeValidDoc({ title: 'Silently Altered Title' });
    const rejected = ingestRecordBatch(first.records, [mutated]);
    expect(rejected.report.rejected).toHaveLength(1);
    expect(rejected.report.rejected[0].errors[0]).toContain('reuses existing documentVersion');

    const v2 = makeValidDoc({
      id: 'doc-sample-2',
      title: 'Updated Preparedness Inspection',
      contentPayloadText: 'DOC:sample|v1.1.0',
      provenance: {
        ...v1.provenance,
        documentVersion: '1.1.0',
        checksum: computeSha256Checksum('DOC:sample|v1.1.0'),
      },
    });
    const updated = ingestRecordBatch(first.records, [v2]);
    expect(updated.report.updated).toHaveLength(1);
    expect(updated.records[0].revisionHistory).toHaveLength(1);
    expect(updated.records[0].revisionHistory[0].provenance.retrievalStatus).toBe('archived');
    expect(updated.records[0].revisionHistory[0].provenance.supersededBy).toBe('doc-sample-2');
    expect(updated.report.revisionDiffs[0].diffs.some((d) => d.field === 'title')).toBe(true);
  });

  it('detects cross-authority conflicts without flagging clean inspection-to-closure progression', () => {
    const base = makeValidDoc({
      id: 'doc-base',
      logicalSeriesId: 'series-base',
      documentKind: 'inspection_record',
      actionClaims: [{ actionId: 'act-ok', recommendationState: 'open', verificationState: 'unverified', targetDate: '2026-06-01' }],
    });
    const clean = makeValidDoc({
      id: 'doc-clean-close',
      logicalSeriesId: 'series-clean',
      documentKind: 'follow_up_verification',
      actionClaims: [{ actionId: 'act-ok', recommendationState: 'agency_reported_complete', verificationState: 'verified_closed', targetDate: '2026-06-01' }],
    });
    expect(detectDisclosureConflicts([base, clean])).toHaveLength(0);

    const a = makeValidDoc({
      id: 'doc-a',
      logicalSeriesId: 'series-a',
      documentKind: 'agency_completion_report',
      actionClaims: [{ actionId: 'act-c', verificationState: 'awaiting_verification', targetDate: '2026-10-01' }],
    });
    const b = makeValidDoc({
      id: 'doc-b',
      logicalSeriesId: 'series-b',
      documentKind: 'follow_up_verification',
      actionClaims: [{ actionId: 'act-c', verificationState: 'reopened', targetDate: '2027-01-15' }],
    });

    const conflicts = detectDisclosureConflicts([a, b]);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].conflictFields).toContain('verificationState');
    expect(conflicts[0].conflictFields).toContain('targetDate');
    expect(classifySourceHealth(a, '2026-12-25T12:00:00Z').status).toBe('healthy');
    expect(classifySourceHealth(a, '2026-12-25T12:00:00Z', new Set(['doc-a'])).status).toBe('conflicting');
  });

  it('classifies stale, withdrawn, agency-unverified, and overdue states accurately', () => {
    const asOf = '2026-12-25T12:00:00Z';
    const staleDoc = makeValidDoc({
      provenance: { ...makeValidDoc().provenance, lastVerifiedAt: '2026-03-01T00:00:00Z' },
    });
    expect(classifySourceHealth(staleDoc, asOf).status).toBe('stale');

    const withdrawnDoc = makeValidDoc({
      provenance: { ...makeValidDoc().provenance, retrievalStatus: 'withdrawn' },
    });
    expect(classifySourceHealth(withdrawnDoc, asOf).status).toBe('unavailable');

    expect(
      classifyActionState(
        {
          id: 'a1',
          recommendationState: 'agency_reported_complete',
          verificationState: 'awaiting_verification',
          targetDate: '2026-10-01',
          followUpDocumentIds: [],
          provenance: { lastVerifiedAt: '2026-12-01T00:00:00Z' },
        },
        asOf
      ).state
    ).toBe('agency_claim_unverified');

    expect(
      classifyActionState(
        {
          id: 'a2',
          recommendationState: 'open',
          verificationState: 'unverified',
          targetDate: '2026-07-01',
          followUpDocumentIds: [],
          provenance: { lastVerifiedAt: '2026-12-01T00:00:00Z' },
        },
        asOf
      ).state
    ).toBe('overdue_unverified');

    expect(
      classifyActionState(
        {
          id: 'a3',
          recommendationState: 'in_progress',
          verificationState: 'unverified',
          targetDate: '2027-02-01',
          followUpDocumentIds: [],
          provenance: { lastVerifiedAt: '2026-08-01T00:00:00Z' },
        },
        asOf
      ).state
    ).toBe('stale_action');
  });
});
