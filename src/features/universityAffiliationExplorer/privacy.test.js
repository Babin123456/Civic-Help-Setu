import { describe, expect, it } from 'vitest';
import {
  PERMISSIONS,
  ROLES,
  assertPermission,
  buildSafeCsvExport,
  buildSafeJsonExport,
  hasPermission,
  neutralizeCsvCell,
  redactSensitiveText,
  resolveRole,
} from './privacy.js';
import { DATA_LAYERS } from './schemas.js';

describe('universityAffiliationExplorer privacy and access boundaries', () => {
  it('fails closed to public_viewer for unknown or malformed roles', () => {
    expect(resolveRole('superadmin')).toBe(ROLES.PUBLIC_VIEWER);
    expect(resolveRole(null)).toBe(ROLES.PUBLIC_VIEWER);
    expect(resolveRole('')).toBe(ROLES.PUBLIC_VIEWER);
    expect(hasPermission('unknown_role', PERMISSIONS.TRIAGE_CORRECTION)).toBe(false);
    expect(hasPermission('unknown_role', PERMISSIONS.VIEW_PUBLIC)).toBe(true);
  });

  it('enforces least-privilege permissions across roles', () => {
    expect(hasPermission(ROLES.PUBLIC_VIEWER, PERMISSIONS.VIEW_CORRECTION_QUEUE)).toBe(false);
    expect(hasPermission(ROLES.CONTRIBUTOR, PERMISSIONS.VIEW_CORRECTION_QUEUE)).toBe(true);
    expect(hasPermission(ROLES.CONTRIBUTOR, PERMISSIONS.TRIAGE_CORRECTION)).toBe(false);
    expect(hasPermission(ROLES.REVIEWER, PERMISSIONS.VERIFY_CORRECTION)).toBe(true);
    expect(hasPermission(ROLES.REVIEWER, PERMISSIONS.RUN_INGESTION_BATCH)).toBe(false);
    expect(hasPermission(ROLES.EDITOR, PERMISSIONS.RUN_INGESTION_BATCH)).toBe(true);
    expect(hasPermission(ROLES.EDITOR, PERMISSIONS.ARCHIVE_RECORD)).toBe(false);
    expect(hasPermission(ROLES.MAINTAINER, PERMISSIONS.ARCHIVE_RECORD)).toBe(true);

    expect(() => assertPermission(ROLES.PUBLIC_VIEWER, PERMISSIONS.SUPERSEDE_VERSION)).toThrow(/Access denied/);
  });

  it('redacts emails, Aadhaar, PAN, IFSC, phones, student IDs, tokens, and labeled names', () => {
    const raw =
      'Student: Aarav Sharma emailed aarav.sharma@example.com phone +91 98765 43210 Aadhaar 1234 5678 9012 PAN ABCDE1234F IFSC SBIN0001234 PRN:2026001234 token Bearer abcdefghijklmnop';
    const result = redactSensitiveText(raw);
    expect(result.redactionCount).toBeGreaterThanOrEqual(7);
    expect(result.text).not.toContain('aarav.sharma@example.com');
    expect(result.text).not.toContain('98765 43210');
    expect(result.text).not.toContain('1234 5678 9012');
    expect(result.text).not.toContain('ABCDE1234F');
    expect(result.text).not.toContain('SBIN0001234');
    expect(result.text).not.toContain('2026001234');
    expect(result.text).toContain('[REDACTED_EMAIL]');
    expect(result.text).toContain('[REDACTED_AADHAAR]');
    expect(result.text).toContain('[REDACTED_PAN]');
    expect(result.text).toContain('[REDACTED_IFSC]');
  });

  it('excludes unverified public submissions from JSON exports by default and blocks unauthorized opt-in', () => {
    const records = [
      { id: 'off-1', dataLayer: DATA_LAYERS.OFFICIAL, email: 'leak@example.com', isAccredited: true },
      { id: 'der-1', dataLayer: DATA_LAYERS.DERIVED, isOfficialFinding: false },
      { id: 'sub-1', dataLayer: DATA_LAYERS.PUBLIC_SUBMISSION, summary: 'unverified' },
    ];

    const pub = buildSafeJsonExport({ records, role: ROLES.PUBLIC_VIEWER });
    expect(pub.recordCount).toBe(2);
    expect(pub.layers.public_submission).toHaveLength(0);
    expect(pub.layers.official[0].email).toBeUndefined();
    expect(pub.layers.official[0].isAccredited).toBeUndefined();

    expect(() =>
      buildSafeJsonExport({
        records,
        role: ROLES.PUBLIC_VIEWER,
        includePublicSubmissions: true,
      })
    ).toThrow(/Access denied/);

    const editor = buildSafeJsonExport({
      records,
      role: ROLES.EDITOR,
      includePublicSubmissions: true,
    });
    expect(editor.recordCount).toBe(3);
    expect(editor.layers.public_submission).toHaveLength(1);
  });

  it('neutralizes CSV spreadsheet formula injection prefixes', () => {
    expect(neutralizeCsvCell('=CMD("calc")')).toBe('"\'=CMD(""calc"")"');
    expect(neutralizeCsvCell('+1+1')).toBe('"\'+1+1"');
    expect(neutralizeCsvCell('@SUM(A1)')).toBe('"\'@SUM(A1)"');
    expect(neutralizeCsvCell('Safe Value')).toBe('"Safe Value"');

    const csv = buildSafeCsvExport({
      rows: [{ dataLayer: DATA_LAYERS.OFFICIAL, note: '=HYPERLINK("http://bad")' }],
      columns: [{ key: 'note', label: 'Note' }],
      role: ROLES.PUBLIC_VIEWER,
    });
    expect(csv).toContain('"\'=HYPERLINK(""http://bad"")"');
  });
});
