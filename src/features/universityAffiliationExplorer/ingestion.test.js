import { describe, expect, it } from 'vitest';
import {
  CORRECTION_STATUSES,
  createCorrectionSubmission,
  detectProjectConflicts,
  evaluateSourceHealth,
  ingestBatch,
  transitionCorrectionStatus,
} from './ingestion.js';
import {
  DEFAULT_REFERENCE_DATE,
  SAMPLE_INGESTION_CANDIDATES,
  getInitialCatalogRecords,
} from './catalog.js';
import { ROLES } from './privacy.js';

describe('universityAffiliationExplorer ingestion, health, and correction queue', () => {
  it('migrates valid legacy records, deduplicates exact matches, supersedes versions, and rejects invalid entries', () => {
    const existing = getInitialCatalogRecords();
    const report = ingestBatch({
      incomingRecords: SAMPLE_INGESTION_CANDIDATES,
      existingRecords: existing,
      actorRole: ROLES.EDITOR,
      ingestedAt: '2026-12-25T10:00:00Z',
    });

    expect(report.summary.acceptedCount).toBe(1);
    expect(report.summary.supersededCount).toBe(1);
    expect(report.summary.duplicateCount).toBe(1);
    expect(report.summary.rejectedCount).toBe(1);

    const updatedAnna = report.records.find((r) => r.logicalSeriesId === 'series-anna-be-ece-06');
    expect(updatedAnna.provenance.documentVersion).toBe('1.1.0');
    expect(updatedAnna.affiliationStage).toBe('renewed');
    expect(updatedAnna.archivedHistory).toHaveLength(1);
    expect(updatedAnna.archivedHistory[0].provenance.retrievalStatus).toBe('archived');
    expect(updatedAnna.archivedHistory[0].provenance.supersededBy).toBe('proj-anna-be-ece-06-v2');
  });

  it('rejects mutated payloads that illegally reuse an existing version string', () => {
    const existing = getInitialCatalogRecords();
    const base = existing.find((r) => r.id === 'proj-sppu-bpharm-01');
    const mutated = { ...base, intakeApproved: 180 };

    const report = ingestBatch({
      incomingRecords: [mutated],
      existingRecords: existing,
      actorRole: ROLES.EDITOR,
    });

    expect(report.summary.rejectedCount).toBe(1);
    expect(report.rejected[0].reason).toContain('Version collision');
  });

  it('blocks ingestion for non-editor roles', () => {
    expect(() =>
      ingestBatch({
        incomingRecords: [],
        existingRecords: [],
        actorRole: ROLES.REVIEWER,
      })
    ).toThrow(/Access denied/);
  });

  it('distinguishes healthy, review_due_soon, stale, unavailable, conflicting, and missing_provenance', () => {
    const records = getInitialCatalogRecords();
    const projects = records.filter((r) => r.entityType === 'project');
    const docs = records.filter((r) => r.entityType === 'document');

    const healthById = Object.fromEntries(
      projects.map((project) => [
        project.id,
        evaluateSourceHealth({
          project,
          documents: docs,
          referenceDate: DEFAULT_REFERENCE_DATE,
        }).status,
      ])
    );

    expect(healthById['proj-sppu-bpharm-01']).toBe('healthy');
    expect(healthById['proj-vtu-btech-cse-02']).toBe('conflicting');
    expect(healthById['proj-ou-bed-03']).toBe('stale');
    expect(healthById['proj-cu-msc-chem-04']).toBe('unavailable');
    expect(healthById['proj-anna-be-ece-06']).toBe('review_due_soon');

    const broken = { ...projects[0], provenance: { ...projects[0].provenance, sourceUrl: 'http://bad.example.com' } };
    expect(evaluateSourceHealth({ project: broken, documents: [] }).status).toBe('missing_provenance');

    const vtuConflicts = detectProjectConflicts(
      projects.find((p) => p.id === 'proj-vtu-btech-cse-02'),
      docs
    );
    expect(vtuConflicts.length).toBeGreaterThanOrEqual(2);
    expect(vtuConflicts.map((c) => c.field)).toContain('intakeApproved');
  });

  it('redacts public correction submissions and enforces role-gated queue transitions', () => {
    const created = createCorrectionSubmission({
      projectId: 'proj-ou-bed-03',
      category: 'missing_renewal_order',
      summary: 'Circular posted on portal; contact test@example.com or 9876543210 for copy.',
      evidenceUrl: 'https://www.osmania.ac.in/academics.php',
      actorRole: ROLES.PUBLIC_VIEWER,
    });

    expect(created.ok).toBe(true);
    expect(created.submission.isOfficialFinding).toBe(false);
    expect(created.submission.summary).not.toContain('test@example.com');
    expect(created.submission.summary).not.toContain('9876543210');

    expect(() =>
      transitionCorrectionStatus({
        submissions: [created.submission],
        auditLog: [],
        submissionId: created.submission.id,
        nextStatus: CORRECTION_STATUSES.UNDER_REVIEW,
        actorRole: ROLES.CONTRIBUTOR,
      })
    ).toThrow(/Access denied/);

    const moved = transitionCorrectionStatus({
      submissions: [created.submission],
      auditLog: [],
      submissionId: created.submission.id,
      nextStatus: CORRECTION_STATUSES.UNDER_REVIEW,
      reviewNote: 'Verified link by Dr. Rajesh Mehta',
      actorRole: ROLES.REVIEWER,
    });
    expect(moved.updated.status).toBe(CORRECTION_STATUSES.UNDER_REVIEW);
    expect(moved.auditLog).toHaveLength(1);
    expect(moved.auditEntry.note).not.toContain('Rajesh Mehta');
  });
});
