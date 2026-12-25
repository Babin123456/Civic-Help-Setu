import { describe, expect, it } from 'vitest';
import {
  PERMISSIONS,
  ROLES,
  assertPermission,
  buildExportPayload,
  hasPermission,
  neutralizeCsvCell,
  redactSensitiveText,
  resolveRole,
  rowsToSafeCsv,
  sanitizePublicSubmission,
} from './privacy.js';

describe('socialCareFacilityExplorer privacy & access boundaries', () => {
  it('fails closed to public_viewer for unknown roles', () => {
    expect(resolveRole('super_admin')).toBe(ROLES.PUBLIC_VIEWER);
    expect(resolveRole(undefined)).toBe(ROLES.PUBLIC_VIEWER);
    expect(hasPermission('super_admin', PERMISSIONS.RUN_INGESTION_BATCH)).toBe(false);
    expect(() => assertPermission(ROLES.PUBLIC_VIEWER, PERMISSIONS.TRIAGE_CORRECTION)).toThrow(/Access denied/);
  });

  it('enforces least-privilege role boundaries across editorial actions', () => {
    expect(hasPermission(ROLES.PUBLIC_VIEWER, PERMISSIONS.SUBMIT_CORRECTION)).toBe(true);
    expect(hasPermission(ROLES.PUBLIC_VIEWER, PERMISSIONS.VIEW_CORRECTION_QUEUE)).toBe(false);
    expect(hasPermission(ROLES.CONTRIBUTOR, PERMISSIONS.VIEW_CORRECTION_QUEUE)).toBe(true);
    expect(hasPermission(ROLES.CONTRIBUTOR, PERMISSIONS.TRIAGE_CORRECTION)).toBe(false);
    expect(hasPermission(ROLES.REVIEWER, PERMISSIONS.TRIAGE_CORRECTION)).toBe(true);
    expect(hasPermission(ROLES.REVIEWER, PERMISSIONS.VERIFY_CORRECTION)).toBe(true);
    expect(hasPermission(ROLES.REVIEWER, PERMISSIONS.RUN_INGESTION_BATCH)).toBe(false);
    expect(hasPermission(ROLES.EDITOR, PERMISSIONS.RUN_INGESTION_BATCH)).toBe(true);
    expect(hasPermission(ROLES.EDITOR, PERMISSIONS.EXPORT_WITH_SUBMISSIONS)).toBe(true);
    expect(hasPermission(ROLES.EDITOR, PERMISSIONS.ARCHIVE_RECORD)).toBe(false);
    expect(hasPermission(ROLES.MAINTAINER, PERMISSIONS.ARCHIVE_RECORD)).toBe(true);
  });

  it('redacts complainant identities, resident names, emails, phones, Aadhaar, and PAN', () => {
    const raw =
      'Complainant: Rajesh Sharma called 9876543210, email test.user@example.com, Aadhaar 1234 5678 9012, PAN ABCDE1234F, and spoke with Smt. Kavita Rao.';
    const { redacted, redactions } = redactSensitiveText(raw);
    expect(redacted).not.toContain('Rajesh Sharma');
    expect(redacted).not.toContain('9876543210');
    expect(redacted).not.toContain('test.user@example.com');
    expect(redacted).not.toContain('1234 5678 9012');
    expect(redacted).not.toContain('ABCDE1234F');
    expect(redacted).not.toContain('Kavita Rao');
    expect(redactions.length).toBeGreaterThanOrEqual(5);
  });

  it('isolates public submissions and marks them non-official and unverified', () => {
    const sub = sanitizePublicSubmission({
      targetRecordId: 'fac_jaipur_dr_04',
      correctionType: 'missing_document_link',
      summary: 'Resident: Asha Devi noted missing grievance link on portal.',
      referenceUrl: 'javascript:alert(1)',
    });
    expect(sub.dataLayer).toBe('public_submission');
    expect(sub.isOfficialFinding).toBe(false);
    expect(sub.verifiedFinding).toBe(false);
    expect(sub.referenceUrl).toBe('');
    expect(sub.summary).not.toContain('Asha Devi');
    expect(sub.redactionsApplied).toContain('labeled_identity');
  });

  it('excludes unverified public submissions from exports unless editor/maintainer opts in and strips forbidden keys', () => {
    const official = [{ id: 'fac_1', dataLayer: 'official', rating: 5, complainantName: 'Nope' }];
    const submissions = [{ id: 'corr_1', summary: 'Claim' }];

    const viewerExport = buildExportPayload({
      role: ROLES.PUBLIC_VIEWER,
      includePublicSubmissions: true,
      officialRecords: official,
      publicSubmissions: submissions,
    });
    expect(viewerExport.unverifiedPublicSubmissions).toBeUndefined();
    expect(viewerExport.officialData[0].rating).toBeUndefined();
    expect(viewerExport.officialData[0].complainantName).toBeUndefined();

    const editorExport = buildExportPayload({
      role: ROLES.EDITOR,
      includePublicSubmissions: true,
      officialRecords: official,
      publicSubmissions: submissions,
    });
    expect(editorExport.unverifiedPublicSubmissions).toHaveLength(1);
    expect(editorExport.unverifiedPublicSubmissions[0].verifiedFinding).toBe(false);
  });

  it('neutralizes CSV formula injection prefixes', () => {
    expect(neutralizeCsvCell('=CMD()')).toBe('"\'=CMD()"');
    expect(neutralizeCsvCell('+1+1')).toBe('"\'+1+1"');
    const csv = rowsToSafeCsv([{ key: 'val', label: 'Value' }], [{ val: '@SUM(A1)' }]);
    expect(csv).toContain('"\'@SUM(A1)"');
  });
});
