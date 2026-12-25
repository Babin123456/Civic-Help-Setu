import { describe, expect, it } from 'vitest';
import {
  FRESHNESS_STATUS,
  computeFreshnessStatus,
  createQuantity,
  findForbiddenVerdictKeys,
  formatQuantity,
  hasUnsupportedVerdictText,
  isSafeHttpsUrl,
  isValidReportingPeriodId,
  matchJurisdiction,
  normalizeLocation,
} from './models.js';
import { MSW_CONTRACT_DATASET } from './dataset.js';

describe('MSW contract explorer data models (#5635)', () => {
  it('enforces units, numeric values, and YYYY-MM periods on quantities', () => {
    const qty = createQuantity({
      value: 446.5,
      unit: 'TPD',
      metric: 'Average daily waste processed',
      reportingPeriodId: '2026-11',
    });
    expect(qty.value).toBe(446.5);
    expect(qty.unit).toBe('TPD');
    expect(qty.reportingPeriodId).toBe('2026-11');
    expect(formatQuantity(qty)).toBe('446.5 TPD');

    const missing = createQuantity({
      value: null,
      unit: 'MT/month',
      metric: 'Monthly compost output',
      reportingPeriodId: '2026-11',
    });
    expect(formatQuantity(missing)).toBe('Missing (MT/month)');

    expect(() => createQuantity({ value: 10, unit: 'tons-unknown', metric: 'Bad unit' })).toThrow(/Unsupported quantity unit/);
    expect(() => createQuantity({ value: 'abc', unit: 'TPD', metric: 'Bad value' })).toThrow(/finite number/);
    expect(() => createQuantity({ value: 10, unit: 'TPD', metric: 'Bad period', reportingPeriodId: '2026-13' })).toThrow(/Invalid reportingPeriodId/);
  });

  it('detects unsupported verdict keys and verdict phrasing', () => {
    expect(findForbiddenVerdictKeys({ id: 'x', complianceVerdict: 'pass', rating: 4 })).toEqual([
      'complianceVerdict',
      'rating',
    ]);
    expect(hasUnsupportedVerdictText('Facility is officially compliant with SWM Rules.')).toBe(true);
    expect(hasUnsupportedVerdictText('Disclosed throughput was 446 TPD vs 382 TPD observed.')).toBe(false);
  });

  it('normalizes and matches jurisdictions across state, district, ULB, zone, and ward', () => {
    const loc = normalizeLocation({
      id: 'loc-test',
      stateCode: 'mh',
      state: 'Maharashtra',
      district: 'Pune',
      ulbCode: 'pmc',
      ulbName: 'Pune Municipal Corporation',
      zone: 'Zone 4 East',
      wards: ['Ward 14', 'Ward 22'],
      locality: 'East Corridor',
    });

    expect(loc.jurisdictionKey).toBe('mh/pune/pmc/zone-4-east');
    expect(matchJurisdiction(loc, { state: 'MH' })).toBe(true);
    expect(matchJurisdiction(loc, { state: 'maharashtra', district: 'pune', ward: '14' })).toBe(true);
    expect(matchJurisdiction(loc, { ulbCode: 'PMC', ward: 'Ward 22' })).toBe(true);
    expect(matchJurisdiction(loc, { state: 'Karnataka' })).toBe(false);
    expect(matchJurisdiction(loc, { ward: 'Ward 99' })).toBe(false);
  });

  it('computes missing, conflicting, unverified, stale, and current freshness statuses', () => {
    expect(computeFreshnessStatus({ hasValue: false })).toBe(FRESHNESS_STATUS.MISSING);
    expect(computeFreshnessStatus({ hasValue: true, hasConflict: true })).toBe(FRESHNESS_STATUS.CONFLICTING);
    expect(computeFreshnessStatus({ hasValue: true, isVerified: false })).toBe(FRESHNESS_STATUS.UNVERIFIED);
    expect(
      computeFreshnessStatus({
        hasValue: true,
        isVerified: true,
        lastVerifiedDate: '2026-10-01',
        referenceDate: '2026-12-25',
        staleAfterDays: 45,
      }),
    ).toBe(FRESHNESS_STATUS.STALE);
    expect(
      computeFreshnessStatus({
        hasValue: true,
        isVerified: true,
        lastVerifiedDate: '2026-12-10',
        referenceDate: '2026-12-25',
        staleAfterDays: 45,
      }),
    ).toBe(FRESHNESS_STATUS.CURRENT);
  });

  it('validates HTTPS URLs and YYYY-MM reporting period IDs', () => {
    expect(isSafeHttpsUrl('https://mohua.gov.in/')).toBe(true);
    expect(isSafeHttpsUrl('http://mohua.gov.in/')).toBe(false);
    expect(isSafeHttpsUrl('javascript:alert(1)')).toBe(false);
    expect(isValidReportingPeriodId('2026-09')).toBe(true);
    expect(isValidReportingPeriodId('2026-00')).toBe(false);
  });

  it('maintains normalized collections with separated official and community data', () => {
    expect(MSW_CONTRACT_DATASET.authorities.length).toBeGreaterThanOrEqual(4);
    expect(MSW_CONTRACT_DATASET.contracts.length).toBeGreaterThanOrEqual(4);
    expect(MSW_CONTRACT_DATASET.locations.length).toBeGreaterThanOrEqual(4);
    expect(MSW_CONTRACT_DATASET.assets.length).toBeGreaterThanOrEqual(4);
    expect(MSW_CONTRACT_DATASET.performanceDisclosures.every((d) => d.provenance === 'official')).toBe(true);
    expect(MSW_CONTRACT_DATASET.communityObservations.every((c) => c.provenance === 'community')).toBe(true);
  });
});
