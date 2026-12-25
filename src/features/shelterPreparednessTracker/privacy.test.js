import { describe, expect, it } from 'vitest';
import {
  buildAccessibleTextSummary,
  buildSafeCsvExport,
  buildSafeJsonExport,
  createCorrectionSubmission,
  hasPermission,
  neutralizeCsvCell,
  recordContradictionReview,
  redactSensitiveText,
  resolveEffectiveRole,
  transitionCorrectionItem,
} from './privacy.js';

describe('shelterPreparednessTracker privacy, RBAC & safe exports', () => {
  it('fails closed to public_viewer for unknown roles', () => {
    expect(resolveEffectiveRole('superadmin')).toBe('public_viewer');
    expect(hasPermission('superadmin', 'triage_correction')).toBe(false);
    expect(hasPermission('reviewer', 'triage_correction')).toBe(true);
    expect(hasPermission('editor', 'run_ingestion_batch')).toBe(true);
    expect(hasPermission('maintainer', 'archive_record')).toBe(true);
  });

  it('redacts sensitive personal and medical disclosures automatically', () => {
    const raw =
      'Evacuee: Mr. Ramesh Kumar, phone +91 98765 43210, Aadhaar 1234 5678 9012, email test@example.org, medical: diabetes insulin';
    const result = redactSensitiveText(raw);
    expect(result.redacted).toBe(true);
    expect(result.text).not.toContain('98765');
    expect(result.text).not.toContain('1234 5678 9012');
    expect(result.text).not.toContain('test@example.org');
    expect(result.text).not.toContain('diabetes insulin');
    expect(result.text).toContain('[REDACTED_PHONE]');
    expect(result.text).toContain('[REDACTED_AADHAAR]');
    expect(result.text).toContain('[REDACTED_EMAIL]');
  });

  it('auto-holds submissions containing sensitive content in redacted_hold', () => {
    const res = createCorrectionSubmission(
      {
        targetRecordId: 'fac-1',
        category: 'other_metadata_error',
        summary: 'Contact resident: Mr. Amit Rao at 9876543210',
      },
      '2026-12-25T10:00:00Z'
    );
    expect(res.valid).toBe(true);
    expect(res.submission.status).toBe('redacted_hold');
    expect(res.submission.sensitiveDisclosureFlag).toBe(true);
    expect(res.submission.isOfficialFinding).toBe(false);
  });

  it('enforces permission boundaries on editorial review transitions', () => {
    const item = { id: 'corr-1', status: 'submitted', reviewNotes: '' };
    const denied = transitionCorrectionItem({
      role: 'public_viewer',
      item,
      nextStatus: 'under_review',
    });
    expect(denied.ok).toBe(false);

    const allowed = transitionCorrectionItem({
      role: 'reviewer',
      item,
      nextStatus: 'under_review',
      reviewNote: 'Linking official notice for comparison.',
      nowIso: '2026-12-25T11:00:00Z',
    });
    expect(allowed.ok).toBe(true);
    expect(allowed.updated.status).toBe('under_review');
    expect(allowed.auditEntry.actorRole).toBe('reviewer');
  });

  it('enforces RBAC and redaction on contradiction editorial reviews', () => {
    const denied = recordContradictionReview({
      role: 'contributor',
      conflictId: 'conflict-action-1',
      nextStatus: 'dual_source_documented',
      reviewNote: 'Attempted review',
    });
    expect(denied.ok).toBe(false);

    const invalidStatus = recordContradictionReview({
      role: 'reviewer',
      conflictId: 'conflict-action-1',
      nextStatus: 'auto_resolved',
    });
    expect(invalidStatus.ok).toBe(false);

    const allowed = recordContradictionReview({
      role: 'reviewer',
      conflictId: 'conflict-action-1',
      nextStatus: 'dual_source_documented',
      reviewNote: 'Retaining both docs; avoid naming evacuee: Mr. Ravi Sen 9876543210',
      nowIso: '2026-12-25T12:00:00Z',
    });
    expect(allowed.ok).toBe(true);
    expect(allowed.review.status).toBe('dual_source_documented');
    expect(allowed.review.isOfficialFinding).toBe(false);
    expect(allowed.review.dataLayer).toBe('derived');
    expect(allowed.review.note).not.toContain('9876543210');
    expect(allowed.auditEntry.action).toBe('review_contradiction');
    expect(allowed.auditEntry.toStatus).toBe('dual_source_documented');
  });

  it('neutralizes CSV formula injection and strips forbidden keys in JSON exports', () => {
    expect(neutralizeCsvCell('=CMD|calc')).toBe(`"'=CMD|calc"`);
    expect(neutralizeCsvCell('+1+1')).toBe(`"'+1+1"`);
    const csv = buildSafeCsvExport([
      { facilityId: 'f1', actionTitle: '=HYPERLINK("bad")', recommendationStatus: 'open' },
    ]);
    expect(csv).toContain(`"'=HYPERLINK(""bad"")"`);

    const json = JSON.parse(
      buildSafeJsonExport({
        records: [
          {
            id: 'r1',
            dataLayer: 'official',
            evacueeName: 'SHOULD BE STRIPPED',
            readinessScore: 100,
          },
          { id: 'c1', dataLayer: 'community_submitted' },
        ],
        correctionQueue: [{ id: 'corr-1', summary: 'unverified note' }],
        role: 'public_viewer',
        includeCommunitySubmissions: true,
      })
    );
    expect(json.includesUnverifiedCommunitySubmissions).toBe(false);
    expect(json.records).toHaveLength(1);
    expect(json.records[0].evacueeName).toBeUndefined();
    expect(json.records[0].readinessScore).toBeUndefined();

    const text = buildAccessibleTextSummary({ facilitySummaries: [] });
    expect(text).toContain('does NOT certify facility readiness');
  });
});
