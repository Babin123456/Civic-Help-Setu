import { describe, expect, it } from 'vitest';
import {
  assertRoleAllowed,
  canPerform,
  csvEscape,
  findForbiddenKeys,
  normalizeRole,
  redactSensitiveText,
  sanitizeForExport,
  sanitizeSubmissionPayload,
} from './privacy.js';

describe('privacy — RBAC access boundaries, redaction & safe export', () => {
  it('fails closed to public_viewer for unknown or empty roles', () => {
    expect(normalizeRole('admin_superuser')).toBe('public_viewer');
    expect(normalizeRole(null)).toBe('public_viewer');
    expect(canPerform('public_viewer', 'submit_correction')).toBe(true);
    expect(canPerform('public_viewer', 'view_correction_queue')).toBe(false);
    expect(canPerform('contributor', 'view_correction_queue')).toBe(true);
    expect(canPerform('contributor', 'triage_correction')).toBe(false);
    expect(canPerform('reviewer', 'verify_correction')).toBe(true);
    expect(canPerform('reviewer', 'run_ingestion_batch')).toBe(false);
    expect(canPerform('editor', 'run_ingestion_batch')).toBe(true);
    expect(canPerform('editor', 'archive_record')).toBe(false);
    expect(canPerform('maintainer', 'archive_record')).toBe(true);
    expect(() => assertRoleAllowed('public_viewer', 'run_ingestion_batch')).toThrow(
      /does not have permission/,
    );
  });

  it('redacts emails, Aadhaar, PAN, IFSC, phone numbers, tokens, and labeled identities', () => {
    const raw =
      'Passenger: Ramesh Kumar emailed ramesh@example.org, phone +91 98765 43210, Aadhaar 1234 5678 9012, PAN ABCDE1234F, IFSC SBIN0001234, token Bearer abc.def.ghi';
    const redacted = redactSensitiveText(raw);
    expect(redacted).not.toContain('ramesh@example.org');
    expect(redacted).not.toContain('98765');
    expect(redacted).not.toContain('1234 5678 9012');
    expect(redacted).not.toContain('ABCDE1234F');
    expect(redacted).not.toContain('SBIN0001234');
    expect(redacted).not.toContain('abc.def.ghi');
    expect(redacted).not.toContain('Ramesh Kumar');
    expect(redacted).toContain('[REDACTED_EMAIL]');
    expect(redacted).toContain('[REDACTED_PHONE]');
    expect(redacted).toContain('[REDACTED_AADHAAR]');
    expect(redacted).toContain('[REDACTED_PAN]');
    expect(redacted).toContain('[REDACTED_IFSC]');
    expect(redacted).toContain('[REDACTED_TOKEN]');
    expect(redacted).toContain('[REDACTED_IDENTITY]');
  });

  it('detects forbidden PII and out-of-scope keys recursively', () => {
    const matches = findForbiddenKeys({
      id: 'proj-1',
      nested: { driverName: 'X', liveOperationalStatus: 'delayed' },
    });
    expect(matches).toContain('nested.driverName');
    expect(matches).toContain('nested.liveOperationalStatus');
  });

  it('sanitizes public correction payloads and blocks insecure URLs', () => {
    const good = sanitizeSubmissionPayload({
      targetRecordId: 'proj-pune-shivajinagar-bay',
      category: 'missing_notice',
      summary: 'Missing diversion sheet for Bay 3 work notice',
      details: 'Driver: Mohan Rao mentioned phone 9876543210 posted on old gate board.',
      referenceUrl: 'https://pmpml.gov.in/notices',
    });
    expect(good.valid).toBe(true);
    expect(good.redacted).toBe(true);
    expect(good.sanitized.details).not.toContain('9876543210');
    expect(good.sanitized.details).not.toContain('Mohan Rao');

    const bad = sanitizeSubmissionPayload({
      targetRecordId: 'proj-1',
      category: 'missing_notice',
      summary: 'Valid summary text here',
      details: 'Valid longer details string for correction.',
      referenceUrl: 'http://insecure.example.com',
    });
    expect(bad.valid).toBe(false);
    expect(bad.errors[0]).toMatch(/HTTPS/);
  });

  it('excludes unverified public submissions and forbidden keys from default exports', () => {
    const cleaned = sanitizeForExport([
      {
        id: 'off-1',
        dataLayer: 'official',
        note: 'Clean official note',
        liveOperationalStatus: 'should strip',
        email: 'leak@example.com',
      },
      {
        id: 'sub-1',
        dataLayer: 'public_submission',
        note: 'Unverified citizen submission',
      },
    ]);
    expect(cleaned).toHaveLength(1);
    expect(cleaned[0].id).toBe('off-1');
    expect(cleaned[0].liveOperationalStatus).toBeUndefined();
    expect(cleaned[0].email).toBeUndefined();
  });

  it('neutralizes CSV formula injection prefixes', () => {
    expect(csvEscape('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
    expect(csvEscape('+cmd|calc')).toBe("'+cmd|calc");
    expect(csvEscape('-1+1')).toBe("'-1+1");
    expect(csvEscape('@import')).toBe("'@import");
    expect(csvEscape('Bay, "North"')).toBe('"Bay, ""North"""');
  });
});
