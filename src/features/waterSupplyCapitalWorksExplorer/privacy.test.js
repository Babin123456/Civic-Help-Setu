import { describe, expect, it } from 'vitest';
import {
  ROLES,
  buildSafeExportPayload,
  canTransitionCorrection,
  csvCell,
  exportRecordsToCsv,
  hasPermission,
  normalizeRole,
  redactSensitiveText,
  sanitizeCorrectionSubmission,
} from './privacy.js';
import { DATA_LAYERS, SCHEMA_VERSION, createProvenance } from './schemas.js';

describe('waterSupplyCapitalWorksExplorer privacy & RBAC', () => {
  it('fails closed to public_viewer for unknown roles and enforces permission boundaries', () => {
    expect(normalizeRole('superadmin')).toBe(ROLES.PUBLIC_VIEWER);
    expect(normalizeRole(null)).toBe(ROLES.PUBLIC_VIEWER);

    expect(hasPermission(ROLES.PUBLIC_VIEWER, 'submit_correction')).toBe(true);
    expect(hasPermission(ROLES.PUBLIC_VIEWER, 'view_correction_queue')).toBe(false);
    expect(hasPermission(ROLES.CONTRIBUTOR, 'view_correction_queue')).toBe(true);
    expect(hasPermission(ROLES.CONTRIBUTOR, 'triage_correction')).toBe(false);
    expect(hasPermission(ROLES.REVIEWER, 'verify_correction')).toBe(true);
    expect(hasPermission(ROLES.REVIEWER, 'run_ingestion_batch')).toBe(false);
    expect(hasPermission(ROLES.EDITOR, 'run_ingestion_batch')).toBe(true);
    expect(hasPermission(ROLES.EDITOR, 'archive_record')).toBe(false);
    expect(hasPermission(ROLES.MAINTAINER, 'archive_record')).toBe(true);

    expect(canTransitionCorrection(ROLES.CONTRIBUTOR, 'verified_for_draft')).toBe(false);
    expect(canTransitionCorrection(ROLES.REVIEWER, 'verified_for_draft')).toBe(true);
  });

  it('redacts emails, Aadhaar, PAN, phones, consumer/meter IDs, and household names', () => {
    const sample =
      'Owner: Ramesh Kumar, phone +91 98765 43210, email user@example.com, Aadhaar 1234 5678 9012, PAN ABCDE1234F, Consumer No: CA-778899, Meter ID: MTR-5544';
    const result = redactSensitiveText(sample);
    expect(result.text).not.toContain('Ramesh Kumar');
    expect(result.text).not.toContain('98765 43210');
    expect(result.text).not.toContain('user@example.com');
    expect(result.text).not.toContain('1234 5678 9012');
    expect(result.text).not.toContain('ABCDE1234F');
    expect(result.text).not.toContain('CA-778899');
    expect(result.text).not.toContain('MTR-5544');
    expect(result.redactions.length).toBeGreaterThanOrEqual(5);
  });

  it('sanitizes public correction submissions into unverified public_submission layer', () => {
    const res = sanitizeCorrectionSubmission(
      {
        targetProjectId: 'proj-wsc-001',
        correctionType: 'outdated_stage',
        summary: 'Update posted for Consumer No: AB-12345 on official portal',
        details: 'Please check email citizen@example.com and circular 2026.',
        referenceUrl: 'https://www.pmc.gov.in/en/water-supply',
      },
      '2026-12-25T12:00:00Z'
    );
    expect(res.ok).toBe(true);
    expect(res.submission.dataLayer).toBe(DATA_LAYERS.PUBLIC_SUBMISSION);
    expect(res.submission.isOfficialFinding).toBe(false);
    expect(res.submission.verifiedFinding).toBe(false);
    expect(res.submission.summary).toContain('[REDACTED_ID]');
    expect(res.submission.details).toContain('[REDACTED_EMAIL]');
  });

  it('excludes unverified public submissions from exports by default and neutralizes CSV formulas', () => {
    const records = [
      {
        id: 'proj-1',
        entityType: 'project',
        dataLayer: DATA_LAYERS.OFFICIAL,
        schemaVersion: SCHEMA_VERSION,
        title: '=cmd|"/C calc"!A0',
        consumerName: 'Must Be Stripped',
        complianceCertificate: true,
        provenance: createProvenance({
          sourceName: 'PMC',
          sourceUrl: 'https://www.pmc.gov.in',
          publishedAt: '2026-10-01',
          retrievedAt: '2026-10-02T00:00:00Z',
          reviewedAt: '2026-10-02T00:00:00Z',
          documentVersion: '1.0.0',
        }),
      },
    ];
    const queue = [{ id: 'corr-1', summary: 'Unverified note' }];

    const viewerExport = buildSafeExportPayload({
      records,
      correctionQueue: queue,
      includePublicSubmissions: true,
      role: ROLES.PUBLIC_VIEWER,
      exportedAt: '2026-12-25T12:00:00Z',
    });
    expect(viewerExport.publicSubmissions).toHaveLength(0);
    expect(viewerExport.officialRecords[0].consumerName).toBeUndefined();
    expect(viewerExport.officialRecords[0].complianceCertificate).toBeUndefined();

    const editorExport = buildSafeExportPayload({
      records,
      correctionQueue: queue,
      includePublicSubmissions: true,
      role: ROLES.EDITOR,
      exportedAt: '2026-12-25T12:00:00Z',
    });
    expect(editorExport.publicSubmissions).toHaveLength(1);

    expect(csvCell('=SUM(A1:A2)')).toBe(`"'=SUM(A1:A2)"`);
    const csv = exportRecordsToCsv(records);
    expect(csv).toContain(`"'=cmd|""/C calc""!A0"`);
    expect(csv).not.toContain('Must Be Stripped');
  });
});
