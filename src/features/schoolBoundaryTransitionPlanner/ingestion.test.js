import { describe, expect, it } from 'vitest';
import { INITIAL_DATASET } from './dataset.js';
import {
  applySourceUpdate,
  assessSourceHealth,
  detectDuplicates,
  sha256Hex,
  validateDatasetIntegrity,
  validateIngestionRecord,
} from './ingestion.js';

describe('SHA-256 & dataset integrity', () => {
  it('computes exact FIPS 180-4 SHA-256 test vectors', () => {
    expect(sha256Hex('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it('validates the full INITIAL_DATASET with zero errors and no duplicate errors', () => {
    const report = validateDatasetIntegrity(INITIAL_DATASET);
    expect(report.valid).toBe(true);
    expect(report.errors).toEqual([]);
    expect(report.counts.boundaryNotices).toBeGreaterThanOrEqual(5);
    expect(report.warnings.some((w) => w.includes('Checksum unavailable'))).toBe(true);
  });

  it('rejects records with forbidden entitlement keys or non-HTTPS official URLs', () => {
    const bad = validateIngestionRecord('documents', {
      id: 'doc-bad',
      title: 'Test doc',
      docType: 'boundary_order',
      provenance: 'official',
      sourceUrl: 'http://insecure.gov.in/order.pdf',
      retrievedAt: '2026-12-20T10:00:00Z',
      lastVerifiedDate: '2026-12-20',
      checksum: 'a'.repeat(64),
      entitlementDecision: 'granted',
    });
    expect(bad.valid).toBe(false);
    expect(bad.errors.some((e) => e.includes('HTTPS'))).toBe(true);
    expect(bad.errors.some((e) => e.includes('Forbidden entitlement/verdict'))).toBe(true);
  });

  it('detects duplicate IDs, checksum collisions, and URL+order+year collisions', () => {
    const cloned = structuredClone(INITIAL_DATASET);
    cloned.documents.push({ ...cloned.documents[0], id: 'doc-dup-checksum' });
    cloned.authorities.push({ ...cloned.authorities[0] });
    const dups = detectDuplicates(cloned);
    expect(dups.some((d) => d.type === 'duplicate_id')).toBe(true);
    expect(dups.some((d) => d.type === 'checksum_collision')).toBe(true);
    expect(dups.some((d) => d.type === 'url_order_composite_collision')).toBe(true);
  });
});

describe('versioned source updates & source-health monitoring', () => {
  it('refreshes lastVerifiedDate without bumping version when checksum matches', () => {
    const existing = INITIAL_DATASET.documents[0];
    const res = applySourceUpdate(existing, {
      checksum: existing.checksum,
      sourceUrl: existing.sourceUrl,
      lastVerifiedDate: '2026-12-24',
    });
    expect(res.status).toBe('unchanged_reverified');
    expect(res.document.version).toBe(existing.version);
    expect(res.document.lastVerifiedDate).toBe('2026-12-24');
  });

  it('flags conflict when official URL changes with identical checksum', () => {
    const existing = INITIAL_DATASET.documents[0];
    const res = applySourceUpdate(existing, {
      checksum: existing.checksum,
      sourceUrl: 'https://education.maharashtra.gov.in/moved-notice-url',
      lastVerifiedDate: '2026-12-24',
    });
    expect(res.status).toBe('updated_with_conflict');
    expect(res.conflictFlags).toContain('source_url_changed_same_checksum');
    expect(res.document.hasConflict).toBe(true);
  });

  it('preserves immutable superseded version history and flags school-list / academic-year changes', () => {
    const existing = INITIAL_DATASET.documents[0];
    const res = applySourceUpdate(existing, {
      effectiveAcademicYear: '2027-28',
      affectedSchoolIds: ['sch-mh-kharadi-gps1', 'sch-mh-kharadi-new-cps'],
      extractSummary: 'Updated school assignment extract.',
      lastVerifiedDate: '2026-12-25',
    });
    expect(res.status).toBe('updated_with_conflict');
    expect(res.conflictFlags).toContain('effective_academic_year_changed');
    expect(res.conflictFlags).toContain('affected_school_list_changed');
    expect(res.document.version).toBe('1.1');
    expect(res.document.previousChecksum).toBe(existing.checksum);
    expect(res.document.versionHistory).toHaveLength(2);
    expect(res.document.versionHistory[0].superseded).toBe(true);
    expect(res.document.versionHistory[1].superseded).toBe(false);
  });

  it('reports healthy, degraded, attention_required, stale, and missing-checksum counts', () => {
    const health = assessSourceHealth(INITIAL_DATASET, {
      referenceDate: '2026-12-25',
      staleAfterDays: 90,
    });
    expect(health.totalDocuments).toBe(INITIAL_DATASET.documents.length);
    expect(health.healthyCount).toBeGreaterThanOrEqual(2);
    expect(health.staleCount).toBeGreaterThanOrEqual(1);
    expect(health.missingChecksumCount).toBeGreaterThanOrEqual(1);
    expect(health.attentionRequiredCount).toBeGreaterThanOrEqual(2);
    expect(health.conflictingNoticeCount).toBeGreaterThanOrEqual(1);
  });
});
