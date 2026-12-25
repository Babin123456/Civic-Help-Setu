import { describe, expect, it } from 'vitest';
import {
  advanceCorrectionStatus,
  buildPlainTextSummary,
  buildSafeCsvExport,
  buildSafeJsonExport,
  canPerform,
  createCorrectionReport,
  escapeCsvCell,
  recordContradictionDisposition,
  redactSensitiveContent,
  resolveEffectiveRole,
} from './governance.js';

describe('shelterInspectionTracker governance, privacy & exports', () => {
  it('fails closed to public_viewer for unrecognized roles', () => {
    expect(resolveEffectiveRole('root_admin')).toBe('public_viewer');
    expect(canPerform('root_admin', 'triage_correction')).toBe(false);
    expect(canPerform('reviewer', 'triage_correction')).toBe(true);
    expect(canPerform('editor', 'run_ingestion_batch')).toBe(true);
    expect(canPerform('maintainer', 'archive_record')).toBe(true);
  });

  it('redacts sensitive personal, identity, and medical data automatically', () => {
    const sample =
      'Evacuee: Mr. Ramesh Kumar, phone +91 98765 43210, Aadhaar 1234 5678 9012, email a@b.org, medical: asthma inhaler';
    const result = redactSensitiveContent(sample);
    expect(result.redacted).toBe(true);
    expect(result.text).not.toContain('98765');
    expect(result.text).not.toContain('1234 5678 9012');
    expect(result.text).not.toContain('a@b.org');
    expect(result.text).not.toContain('asthma inhaler');
    expect(result.text).toContain('[REDACTED_PHONE]');
    expect(result.text).toContain('[REDACTED_AADHAAR]');
    expect(result.text).toContain('[REDACTED_EMAIL]');
  });

  it('places submissions with sensitive content directly into redacted_hold', () => {
    const res = createCorrectionReport(
      {
        targetRecordId: 'act-1',
        category: 'other_metadata',
        summary: 'Contact resident: Mr. Amit Rao at 9876543210 about shelter list',
      },
      '2026-12-25T10:00:00Z'
    );
    expect(res.valid).toBe(true);
    expect(res.submission.status).toBe('redacted_hold');
    expect(res.submission.sensitiveDisclosureFlag).toBe(true);
    expect(res.submission.isOfficialFinding).toBe(false);
  });

  it('enforces RBAC on correction triage and contradiction dispositions', () => {
    const item = { id: 'corr-1', status: 'submitted', reviewNotes: '' };
    expect(advanceCorrectionStatus({ role: 'public_viewer', item, nextStatus: 'under_review' }).ok).toBe(false);

    const triaged = advanceCorrectionStatus({
      role: 'reviewer',
      item,
      nextStatus: 'under_review',
      reviewNote: 'Comparing with district notice.',
      nowIso: '2026-12-25T11:00:00Z',
    });
    expect(triaged.ok).toBe(true);
    expect(triaged.updated.status).toBe('under_review');
    expect(triaged.auditEntry.actorRole).toBe('reviewer');

    expect(
      recordContradictionDisposition({
        role: 'contributor',
        conflictId: 'conflict-act-1',
        nextStatus: 'dual_source_preserved',
      }).ok
    ).toBe(false);

    const reviewed = recordContradictionDisposition({
      role: 'reviewer',
      conflictId: 'conflict-act-1',
      nextStatus: 'dual_source_preserved',
      reviewNote: 'Keeping both docs; omit evacuee: Mr. Ravi Sen 9876543210',
      nowIso: '2026-12-25T12:00:00Z',
    });
    expect(reviewed.ok).toBe(true);
    expect(reviewed.review.status).toBe('dual_source_preserved');
    expect(reviewed.review.note).not.toContain('9876543210');
    expect(reviewed.auditEntry.action).toBe('review_contradiction');
  });

  it('neutralizes CSV formula injection and strips disallowed keys in JSON exports', () => {
    expect(escapeCsvCell('=CMD|calc')).toBe(`"'=CMD|calc"`);
    expect(escapeCsvCell('+SUM(A1:A2)')).toBe(`"'+SUM(A1:A2)"`);
    const csv = buildSafeCsvExport([{ assetId: 'ast-1', actionTitle: '=HYPERLINK("bad")' }]);
    expect(csv).toContain(`"'=HYPERLINK(""bad"")"`);

    const parsed = JSON.parse(
      buildSafeJsonExport({
        records: [
          { id: 'r1', dataOrigin: 'official', evacueeName: 'STRIP', readinessScore: 100 },
          { id: 'c1', dataOrigin: 'community_submitted' },
        ],
        correctionReports: [{ id: 'corr-1' }],
        role: 'public_viewer',
        includeCommunitySubmissions: true,
      })
    );
    expect(parsed.includesUnverifiedCommunitySubmissions).toBe(false);
    expect(parsed.records).toHaveLength(1);
    expect(parsed.records[0].evacueeName).toBeUndefined();
    expect(parsed.records[0].readinessScore).toBeUndefined();

    const text = buildPlainTextSummary({ assetSummaries: [] });
    expect(text).toContain('does NOT certify facility readiness');
  });
});
