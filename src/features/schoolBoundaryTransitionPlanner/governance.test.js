import { describe, expect, it } from 'vitest';
import {
  createCommunityObservation,
  createCorrectionRequest,
  escapeCsvCell,
  exportComparisonCsv,
  exportFamilyBriefText,
  exportPlannerJson,
  redactSensitiveText,
  transitionEditorialReview,
} from './governance.js';
import { INITIAL_DATASET } from './dataset.js';
import { buildComparisonRows } from './plannerEngine.js';

describe('privacy redaction & governance workflows', () => {
  it('redacts Aadhaar, PAN, phone, email, student ID, IFSC, UPI, and account numbers', () => {
    const raw =
      'Call 9876543210, email parent@example.com, Aadhaar 1234 5678 9012, PAN ABCDE1234F, PEN 123456789, UPI test@ybl, IFSC SBIN0001234, A/C No 123456789012';
    const res = redactSensitiveText(raw);
    expect(res.hadSensitiveData).toBe(true);
    expect(res.sanitized).toContain('[REDACTED-PHONE]');
    expect(res.sanitized).toContain('[REDACTED-EMAIL]');
    expect(res.sanitized).toContain('[REDACTED-AADHAAR]');
    expect(res.sanitized).toContain('[REDACTED-PAN]');
    expect(res.sanitized).toContain('[REDACTED-STUDENT-ID]');
    expect(res.sanitized).toContain('[REDACTED-UPI]');
    expect(res.sanitized).toContain('[REDACTED-IFSC]');
    expect(res.sanitized).toContain('[REDACTED-ACCOUNT]');
  });

  it('enforces allowed editorial review transitions and appends audit trail', () => {
    const review = INITIAL_DATASET.editorialReviews[0];
    const okRes = transitionEditorialReview(review, 'referred_to_authority', {
      actor: 'maintainer',
      note: 'Escalated to BEO North-3',
    });
    expect(okRes.ok).toBe(true);
    expect(okRes.review.status).toBe('referred_to_authority');
    expect(okRes.review.auditTrail).toHaveLength(review.auditTrail.length + 1);

    const withdrawn = transitionEditorialReview(okRes.review, 'withdrawn', {});
    expect(withdrawn.ok).toBe(true);
    const badRes = transitionEditorialReview(withdrawn.review, 'approved_public', {});
    expect(badRes.ok).toBe(false);
  });

  it('keeps community observations isolated and auto-holds redacted notes', () => {
    const obs = createCommunityObservation({
      noticeId: 'notice-mh-haveli-2027',
      note: 'Saw a parent helpline poster with phone 9876543210 outside the school gate.',
    });
    expect(obs.ok).toBe(true);
    expect(obs.observation.provenance).toBe('community');
    expect(obs.observation.verifiedOfficial).toBe(false);
    expect(obs.observation.editorialStatus).toBe('held_sensitive');
    expect(obs.observation.note).toContain('[REDACTED-PHONE]');
  });

  it('requires valid HTTPS URL for official correction requests', () => {
    const bad = createCorrectionRequest({
      targetEntityId: 'notice-mh-haveli-2027',
      fieldName: 'effectiveAcademicYear',
      proposedValue: '2027-28',
      sourceType: 'official_portal_update',
      officialSourceUrl: 'http://bad.gov.in',
      rationale: 'Updated order posted on portal.',
    });
    expect(bad.ok).toBe(false);

    const good = createCorrectionRequest({
      targetEntityId: 'notice-mh-haveli-2027',
      fieldName: 'objectionDeadline',
      proposedValue: '2027-01-25',
      effectiveAcademicYear: '2027-28',
      sourceType: 'official_portal_update',
      officialSourceUrl: 'https://education.maharashtra.gov.in/notices/corr-2',
      rationale: 'Portal extended family representation deadline by 10 days.',
    });
    expect(good.ok).toBe(true);
    expect(good.request.status).toBe('pending_review');
  });
});

describe('accessible & formula-safe exports', () => {
  it('prefixes dangerous spreadsheet formula cells with a single quote', () => {
    expect(escapeCsvCell('=CMD("calc")')).toBe('"\'=CMD(""calc"")"');
    expect(escapeCsvCell('+1+2')).toBe("'+1+2");
    expect(escapeCsvCell('@SUM(A1)')).toBe("'@SUM(A1)");
  });

  it('exports CSV, provenance-separated JSON, and plain-text family brief', () => {
    const rows = buildComparisonRows(INITIAL_DATASET);
    const csv = exportComparisonCsv(rows);
    expect(csv.split('\n')[0]).toContain('Official Source URL');
    expect(csv).toContain('ZP-PUNE/EDU/CATCH/2026-118-CORR1');

    const json = JSON.parse(
      exportPlannerJson({
        datasetMeta: INITIAL_DATASET.meta,
        officialRows: INITIAL_DATASET.boundaryNotices,
        derivedComparison: rows,
        communitySubmissions: INITIAL_DATASET.communityObservations,
      })
    );
    expect(Array.isArray(json.officialRecords)).toBe(true);
    expect(Array.isArray(json.derivedComparisons)).toBe(true);
    expect(json.communitySubmissions.every((c) => c.verifiedOfficial === false)).toBe(true);

    const brief = exportFamilyBriefText({
      notice: INITIAL_DATASET.boundaryNotices[0],
      location: INITIAL_DATASET.locations[0],
      comparisonRows: rows.slice(0, 2),
      enquiryContacts: INITIAL_DATASET.enquiryContacts.slice(0, 1),
      checklist: [{ label: 'Verify order', detail: 'Check portal', done: true }],
    });
    expect(brief).toContain('INFORMATIONAL ONLY');
    expect(brief).toContain('[x] Verify order');
  });
});
