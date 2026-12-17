import { describe, it, expect } from 'vitest';
import {
  MODULE_METADATA,
  WORKFLOW_STAGES,
  redactSensitiveText,
  containsSensitivePII,
  validateRecordInput,
  normalizeGuidanceRecord,
  evaluateFreshness,
  buildChecklist,
  computeChecklistProgress,
  filterRecords,
  aggregateMetrics,
  createInMemoryStore,
} from './civicService3583Module.js';

describe('Public Ration Shop Denial Evidence Builder and Entitlement Recovery Tracker (#3583)', () => {
  it('exposes accurate module metadata without collecting PII', () => {
    expect(MODULE_METADATA.issueNumber).toBe(3583);
    expect(MODULE_METADATA.domain).toBe('civic-governance');
    expect(MODULE_METADATA.collectsSensitivePII).toBe(false);
    expect(WORKFLOW_STAGES.length).toBe(5);
  });

  it('redacts Aadhaar, PAN, phone, email, and bank account numbers', () => {
    const raw = 'Call 9876543210 or email user@example.com with 1234 5678 9012 and ABCDE1234F';
    const clean = redactSensitiveText(raw);
    expect(clean).not.toContain('9876543210');
    expect(clean).not.toContain('user@example.com');
    expect(clean).not.toContain('1234 5678 9012');
    expect(clean).not.toContain('ABCDE1234F');
  });

  it('detects sensitive PII in text', () => {
    expect(containsSensitivePII('My Aadhaar is 1234-5678-9012')).toBe(true);
    expect(containsSensitivePII('General civic guidance')).toBe(false);
    expect(containsSensitivePII('')).toBe(false);
  });

  it('validates record inputs and rejects missing fields or PII', () => {
    const bad = validateRecordInput({ jurisdiction: '', summary: 'hi' });
    expect(bad.valid).toBe(false);
    expect(bad.errors.length).toBeGreaterThanOrEqual(2);

    const pii = validateRecordInput({
      jurisdiction: 'State',
      summary: 'Contact 9876543210 for help',
    });
    expect(pii.valid).toBe(false);

    const badUrl = validateRecordInput({
      jurisdiction: 'State',
      summary: 'Valid summary text',
      sourceUrl: 'ftp://invalid.example.com',
    });
    expect(badUrl.valid).toBe(false);

    const good = validateRecordInput({
      jurisdiction: 'National',
      summary: 'Official portal guidance verified.',
      sourceUrl: 'https://www.india.gov.in/',
    });
    expect(good.valid).toBe(true);
  });

  it('normalizes valid guidance records and throws on invalid ones', () => {
    const rec = normalizeGuidanceRecord({
      id: 'rec-1',
      jurisdiction: '  National  ',
      summary: 'Verified official workflow steps.',
      isOfficial: true,
      status: 'verified',
    });
    expect(rec.id).toBe('rec-1');
    expect(rec.jurisdiction).toBe('National');
    expect(rec.isOfficial).toBe(true);
    expect(() => normalizeGuidanceRecord({})).toThrow();
  });

  it('evaluates source freshness across fresh, aging, stale, and unknown states', () => {
    const ref = new Date('2026-12-18T00:00:00Z');
    expect(evaluateFreshness('2026-12-01', ref).state).toBe('fresh');
    expect(evaluateFreshness('2026-10-15', ref).state).toBe('aging');
    expect(evaluateFreshness('2026-01-01', ref).state).toBe('stale');
    expect(evaluateFreshness('2027-01-01', ref).state).toBe('future-dated');
    expect(evaluateFreshness(null, ref).state).toBe('unknown');
    expect(evaluateFreshness('not-a-date', ref).state).toBe('unknown');
  });

  it('builds checklist and computes progress accurately', () => {
    const list = buildChecklist([{ id: 'chk-jurisdiction', verified: true }]);
    const progress = computeChecklistProgress(list);
    expect(progress.total).toBe(5);
    expect(progress.completed).toBe(1);
    expect(progress.mandatoryRemaining).toBe(3);
    expect(progress.percent).toBe(20);
    expect(computeChecklistProgress([]).percent).toBe(0);
  });

  it('filters records by jurisdiction, status, official flag, and query', () => {
    const records = [
      normalizeGuidanceRecord({ id: '1', jurisdiction: 'Delhi', summary: 'Delhi portal steps', isOfficial: true, status: 'verified' }),
      normalizeGuidanceRecord({ id: '2', jurisdiction: 'Bihar', summary: 'Bihar office route', isOfficial: false, status: 'unverified' }),
    ];
    expect(filterRecords(records, { jurisdiction: 'delhi' })).toHaveLength(1);
    expect(filterRecords(records, { status: 'unverified' })).toHaveLength(1);
    expect(filterRecords(records, { isOfficial: true })).toHaveLength(1);
    expect(filterRecords(records, { query: 'portal' })).toHaveLength(1);
  });

  it('aggregates metrics across official and community records', () => {
    const records = [
      normalizeGuidanceRecord({ id: '1', jurisdiction: 'Delhi', summary: 'Official rule', isOfficial: true, status: 'verified' }),
      normalizeGuidanceRecord({ id: '2', jurisdiction: 'Bihar', summary: 'Community note', isOfficial: false, status: 'stale' }),
    ];
    const metrics = aggregateMetrics(records);
    expect(metrics.total).toBe(2);
    expect(metrics.officialCount).toBe(1);
    expect(metrics.communityCount).toBe(1);
    expect(metrics.byStatus.verified).toBe(1);
    expect(metrics.byStatus.stale).toBe(1);
  });

  it('supports CRUD operations in the in-memory store', () => {
    const store = createInMemoryStore([
      { id: 's1', jurisdiction: 'National', summary: 'Initial official record', isOfficial: true, status: 'verified' },
    ]);
    expect(store.count()).toBe(1);
    expect(store.get('s1')?.jurisdiction).toBe('National');
    store.upsert({ id: 's2', jurisdiction: 'State', summary: 'Secondary record', isOfficial: false });
    expect(store.count()).toBe(2);
    expect(store.remove('s1')).toBe(true);
    expect(store.get('s1')).toBeNull();
  });
});
