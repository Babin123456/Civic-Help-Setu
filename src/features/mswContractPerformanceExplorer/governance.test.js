import { describe, expect, it } from 'vitest';
import {
  EDITORIAL_STATUS,
  buildAccessibleSummaryText,
  buildCsvExport,
  buildJsonExport,
  createCommunityObservation,
  createCorrectionRequest,
  createEditorialReviewCase,
  escapeCsvCell,
  sanitizeTextForPrivacy,
  transitionEditorialReview,
} from './governance.js';
import { MSW_CONTRACT_DATASET } from './dataset.js';
import { assessSourceHealth, reconcileDisclosures } from './ingestion.js';

describe('MSW contract explorer governance, privacy & exports (#5635)', () => {
  it('redacts Aadhaar, PAN, phone, email, UPI, IFSC, and bank account numbers', () => {
    const raw =
      'Call 9876543210 or mail user@example.org. Aadhaar 1234 5678 9012, PAN ABCDE1234F, UPI rahul@okaxis, IFSC HDFC0001234, A/C No. 123456789012.';
    const { sanitized, redactions } = sanitizeTextForPrivacy(raw);
    expect(sanitized).not.toContain('9876543210');
    expect(sanitized).not.toContain('user@example.org');
    expect(sanitized).not.toContain('1234 5678 9012');
    expect(sanitized).not.toContain('ABCDE1234F');
    expect(sanitized).not.toContain('rahul@okaxis');
    expect(sanitized).not.toContain('HDFC0001234');
    expect(sanitized).not.toContain('123456789012');
    expect(redactions.length).toBeGreaterThanOrEqual(6);
  });

  it('enforces community provenance isolation, unit requirements, and PII hold status', () => {
    const obs = createCommunityObservation({
      contractId: 'ctr-mh-pmc-2024-01',
      observedDate: '2026-12-12',
      value: 2,
      unit: 'days',
      summary: 'Odour observed for two mornings. Contact 9876543210.',
    });
    expect(obs.provenance).toBe('community');
    expect(obs.verifiedOfficial).toBe(false);
    expect(obs.editorialStatus).toBe(EDITORIAL_STATUS.HELD_SENSITIVE);
    expect(obs.summary).toContain('[REDACTED-PHONE]');

    expect(() =>
      createCommunityObservation({
        contractId: 'ctr-mh-pmc-2024-01',
        observedDate: '2026-12-12',
        value: 10,
        unit: 'unknown',
        summary: 'Bad unit sample',
      }),
    ).toThrow(/supported unit/);

    expect(() =>
      createCommunityObservation({
        contractId: 'ctr-mh-pmc-2024-01',
        observedDate: '2026-12-12',
        summary: 'This facility is officially non-compliant and guilty of dumping.',
      }),
    ).toThrow(/unsupported compliance\/legal verdicts/);
  });

  it('manages editorial review workflow transitions and audit trails', () => {
    const reviewCase = createEditorialReviewCase({
      targetId: 'disc-pmc-2026-11',
      targetType: 'performanceDisclosure',
      reason: 'Contradiction between filings.',
      severity: 'high',
      initialStatus: EDITORIAL_STATUS.CONTRADICTION_FLAGGED,
    });
    const accepted = transitionEditorialReview(reviewCase, {
      nextStatus: EDITORIAL_STATUS.CORRECTION_ACCEPTED,
      reviewerRole: 'data_editor',
      resolutionNote: 'Updated from signed corrigendum.',
      decidedAt: '2026-12-25',
    });
    expect(accepted.status).toBe(EDITORIAL_STATUS.CORRECTION_ACCEPTED);
    expect(accepted.auditTrail).toHaveLength(2);

    const withdrawn = transitionEditorialReview(accepted, {
      nextStatus: EDITORIAL_STATUS.WITHDRAWN,
      reviewerRole: 'lead_editor',
    });
    expect(() =>
      transitionEditorialReview(withdrawn, { nextStatus: EDITORIAL_STATUS.APPROVED_PUBLIC }),
    ).toThrow(/not allowed/);
  });

  it('validates correction requests with HTTPS evidence URLs and PII scrubbing', () => {
    const req = createCorrectionRequest({
      entityType: 'performanceDisclosure',
      entityId: 'disc-pmc-2026-11',
      field: 'Average daily waste processed',
      currentValue: '446',
      proposedValue: '412',
      unit: 'TPD',
      reportingPeriodId: '2026-11',
      sourceUrl: 'https://mpcb.gov.in/',
      rationale: 'Updated sheet published by office; ignore phone 9988776655.',
      submitterType: 'authority_notice',
    });
    expect(req.provenance).toBe('official');
    expect(req.rationale).toContain('[REDACTED-PHONE]');

    expect(() =>
      createCorrectionRequest({
        entityType: 'performanceDisclosure',
        entityId: 'disc-pmc-2026-11',
        field: 'Throughput',
        sourceUrl: 'http://unsafe.example.com',
        rationale: 'Bad URL test',
      }),
    ).toThrow(/HTTPS/);
  });

  it('neutralizes CSV formula injection and separates provenance in JSON/text exports', () => {
    expect(escapeCsvCell('=CMD("calc")')).toBe('"\'=CMD(""calc"")"');
    expect(escapeCsvCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
    expect(escapeCsvCell('+1+1')).toBe("'+1+1");
    expect(escapeCsvCell('@RISK')).toBe("'@RISK");

    const csv = buildCsvExport([{ name: '=HYPERLINK("x")', unit: 'TPD' }], [
      { label: 'Name', key: 'name' },
      { label: 'Unit', key: 'unit' },
    ]);
    expect(csv.split('\n')[1].startsWith('"\'=HYPERLINK')).toBe(true);

    const comparisons = reconcileDisclosures(MSW_CONTRACT_DATASET);
    const healthReport = assessSourceHealth(MSW_CONTRACT_DATASET);
    const json = JSON.parse(
      buildJsonExport({
        dataset: MSW_CONTRACT_DATASET,
        comparisons,
        healthReport,
        filters: { state: 'Maharashtra' },
      }),
    );
    expect(json).toHaveProperty('officialData');
    expect(json).toHaveProperty('derivedComparisons');
    expect(json).toHaveProperty('communitySubmissions');
    expect(json.disclaimer).toContain('Does not issue official certifications');

    const text = buildAccessibleSummaryText({
      summary: { contractCount: 4, currentCount: 4, staleCount: 1, missingCount: 2, conflictingCount: 1 },
      comparisons,
      communityCount: 2,
      healthReport,
    });
    expect(text).toContain('No official certification or compliance verdict');
    expect(text).toContain('TPD');
  });
});
