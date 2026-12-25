import { describe, expect, it } from 'vitest';
import {
  applySourceUpdate,
  assessSourceHealth,
  computeSha256,
  detectDuplicates,
  reconcileDisclosures,
  validateDatasetIntegrity,
  validateIngestionRecord,
} from './ingestion.js';
import { MSW_CONTRACT_DATASET } from './dataset.js';
import { FRESHNESS_STATUS, PROVENANCE } from './models.js';

describe('MSW contract explorer ingestion & source health (#5635)', () => {
  it('computes NIST-compliant SHA-256 checksums deterministically', () => {
    expect(computeSha256('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
    expect(computeSha256('')).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    );
  });

  it('passes full dataset integrity validation with zero errors and zero duplicates', () => {
    const integrity = validateDatasetIntegrity(MSW_CONTRACT_DATASET);
    expect(integrity.valid).toBe(true);
    expect(integrity.errorCount).toBe(0);

    const health = assessSourceHealth(MSW_CONTRACT_DATASET);
    expect(health.duplicates.documents.hasDuplicates).toBe(false);
    expect(health.duplicates.disclosures.hasDuplicates).toBe(false);
    expect(health.duplicates.community.hasDuplicates).toBe(false);
    expect(health.totals.officialDocuments).toBeGreaterThan(10);
    expect(health.totals.missingPeriods).toBeGreaterThanOrEqual(1);
    expect(health.totals.stalePeriods).toBeGreaterThanOrEqual(1);
    expect(health.totals.conflictingPeriods).toBeGreaterThanOrEqual(1);
    expect(health.overallStatus).toBe('degraded');
  });

  it('rejects insecure URLs, community provenance on official disclosures, invalid units, and verdict fields', () => {
    const badDoc = validateIngestionRecord('document', {
      id: 'doc-bad',
      provenance: PROVENANCE.OFFICIAL,
      sourceUrl: 'http://insecure.example.gov.in',
      retrievedAt: 'not-a-date',
      checksum: 'short-hash',
      verdict: 'pass',
    });
    expect(badDoc.valid).toBe(false);
    expect(badDoc.errors.join(' ')).toContain('HTTPS');
    expect(badDoc.errors.join(' ')).toContain('verdict');
    expect(badDoc.errors.join(' ')).toContain('64-character');

    const badDisc = validateIngestionRecord('performanceDisclosure', {
      id: 'disc-bad',
      provenance: PROVENANCE.COMMUNITY,
      contractId: 'ctr-mh-pmc-2024-01',
      assetId: 'asset-pune-compost-01',
      documentId: 'doc-pmc-disc-2026-10',
      reportingPeriodId: '2026-12',
      lastVerifiedDate: '2026-12-25',
      metrics: [{ metric: 'Waste processed', value: 120, unit: 'bushels' }],
    });
    expect(badDisc.valid).toBe(false);
    expect(badDisc.errors.join(' ')).toContain('official');
    expect(badDisc.errors.join(' ')).toContain('unsupported unit');
  });

  it('detects duplicate IDs, duplicate SHA-256 checksums, and composite-key collisions', () => {
    const sharedHash = computeSha256('identical-payload');
    const result = detectDuplicates(
      [
        {
          id: 'doc-1',
          checksum: sharedHash,
          sourceUrl: 'https://www.pmc.gov.in/report',
          reportingPeriodId: '2026-11',
          docType: 'monthly_disclosure',
        },
        {
          id: 'doc-1',
          checksum: sharedHash,
          sourceUrl: 'https://www.pmc.gov.in/report/',
          reportingPeriodId: '2026-11',
          docType: 'monthly_disclosure',
        },
      ],
      'document',
    );
    expect(result.hasDuplicates).toBe(true);
    const reasons = result.duplicates.map((d) => d.reason);
    expect(reasons).toContain('duplicate_id');
    expect(reasons).toContain('duplicate_checksum');
    expect(reasons).toContain('composite_key_collision');
  });

  it('handles source updates by preserving version history, superseded checksums, and conflict flags', () => {
    const original = MSW_CONTRACT_DATASET.documents.find((d) => d.id === 'doc-imc-disc-2026-11');

    // Unchanged checksum only refreshes lastVerifiedDate
    const unchanged = applySourceUpdate(original, {
      checksum: original.checksum,
      lastVerifiedDate: '2026-12-25',
    });
    expect(unchanged.status).toBe('unchanged');
    expect(unchanged.conflictDetected).toBe(false);
    expect(unchanged.document.lastVerifiedDate).toBe('2026-12-25');

    // Changed content creates v2, supersedes v1, and flags material metric delta
    const updated = applySourceUpdate(original, {
      title: original.title,
      sourceUrl: original.sourceUrl,
      contentSummary: 'Revised November 2026 organic intake figure corrected from 506 TPD to 452 TPD.',
      publishedDate: '2026-12-24',
      retrievedAt: '2026-12-25T08:00:00Z',
      lastVerifiedDate: '2026-12-25',
      materialMetricChange: true,
      changeNote: 'Revised weighbridge sheet uploaded.',
    });
    expect(updated.status).toBe('updated_with_conflict');
    expect(updated.conflictDetected).toBe(true);
    expect(updated.document.version).toBe(2);
    expect(updated.document.previousChecksum).toBe(original.checksum);
    expect(updated.document.freshnessStatus).toBe(FRESHNESS_STATUS.CONFLICTING);
    expect(updated.document.versionHistory).toHaveLength(2);
    expect(updated.document.versionHistory[0].superseded).toBe(true);
    expect(updated.document.versionHistory[1].superseded).toBe(false);
  });

  it('reconciles disclosures with neutral deltas, unit mismatch guards, and no verdicts', () => {
    const rows = reconcileDisclosures(MSW_CONTRACT_DATASET);
    const conflictRow = rows.find(
      (r) => r.contractId === 'ctr-mh-pmc-2024-01' && r.reportingPeriodId === '2026-11' && r.metric === 'Average daily waste processed',
    );
    expect(conflictRow.status).toBe(FRESHNESS_STATUS.CONFLICTING);
    expect(conflictRow.deltaFromTarget).toBe(-4);
    expect(conflictRow.disclosureVsInspectionDelta).toBe(-64);
    expect(conflictRow.targetUnit).toBe('TPD');
    expect(conflictRow.provenance).toBe(PROVENANCE.DERIVED);
    expect(conflictRow).not.toHaveProperty('verdict');
    expect(conflictRow).not.toHaveProperty('isCompliant');

    const missingRow = rows.find(
      (r) => r.contractId === 'ctr-ka-bbmp-2023-02' && r.reportingPeriodId === '2026-11',
    );
    expect(missingRow.status).toBe(FRESHNESS_STATUS.MISSING);
    expect(missingRow.disclosedValue).toBeNull();

    // Unit mismatch must suppress arithmetic delta
    const mismatchDataset = structuredClone(MSW_CONTRACT_DATASET);
    const disc = mismatchDataset.performanceDisclosures.find((d) => d.id === 'disc-imc-2026-11');
    disc.metrics[0] = { ...disc.metrics[0], unit: 'MT/month' };
    const mismatchRows = reconcileDisclosures(mismatchDataset);
    const mismatchRow = mismatchRows.find(
      (r) => r.contractId === 'ctr-mp-imc-2023-03' && r.reportingPeriodId === '2026-11' && r.metric === 'Organic waste processed',
    );
    expect(mismatchRow.unitMismatch).toBe(true);
    expect(mismatchRow.deltaFromTarget).toBeNull();
  });
});
