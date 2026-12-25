import { describe, expect, it } from 'vitest';
import { INITIAL_DATASET } from './dataset.js';
import {
  buildJurisdictionKey,
  computeDataState,
  findForbiddenVerdictKeys,
  findForbiddenVerdictPhrases,
  isValidAcademicYear,
  isValidHttpsUrl,
  isValidIsoDate,
  matchJurisdiction,
} from './models.js';

describe('models & validation helpers', () => {
  it('validates academic years accurately', () => {
    expect(isValidAcademicYear('2026-27')).toBe(true);
    expect(isValidAcademicYear('2027-28')).toBe(true);
    expect(isValidAcademicYear('2026-28')).toBe(false);
    expect(isValidAcademicYear('2026')).toBe(false);
  });

  it('enforces HTTPS-only URLs and valid ISO dates', () => {
    expect(isValidHttpsUrl('https://education.maharashtra.gov.in/')).toBe(true);
    expect(isValidHttpsUrl('http://education.maharashtra.gov.in/')).toBe(false);
    expect(isValidHttpsUrl('javascript:alert(1)')).toBe(false);
    expect(isValidIsoDate('2026-12-25')).toBe(true);
    expect(isValidIsoDate('2026-02-30')).toBe(false);
  });

  it('builds deterministic hierarchical jurisdiction keys', () => {
    expect(
      buildJurisdictionKey({
        stateCode: 'MH',
        district: 'Pune',
        block: 'Haveli',
        ward: 'Ward 14 — Kharadi East',
      })
    ).toBe('mh/pune/haveli/ward-14-kharadi-east');
  });

  it('computes current, stale, missing, conflicting, and unverified data states', () => {
    const ref = { referenceDate: '2026-12-25', staleAfterDays: 90 };
    expect(computeDataState({ lastVerifiedDate: '2026-12-10', provenance: 'official' }, ref)).toBe('current');
    expect(computeDataState({ lastVerifiedDate: '2026-08-18', provenance: 'official' }, ref)).toBe('stale');
    expect(computeDataState({ missingFields: ['annex'], lastVerifiedDate: '2026-12-10' }, ref)).toBe('missing');
    expect(computeDataState({ hasConflict: true, lastVerifiedDate: '2026-12-10' }, ref)).toBe('conflicting');
    expect(computeDataState({ provenance: 'community', lastVerifiedDate: '2026-12-10' }, ref)).toBe('unverified');
  });

  it('detects forbidden entitlement/verdict keys and phrasing', () => {
    expect(findForbiddenVerdictKeys({ nested: { guaranteedSeat: true } })).toEqual([
      'nested.guaranteedSeat',
    ]);
    expect(findForbiddenVerdictPhrases('Your child has guaranteed admission here.')).toHaveLength(1);
    expect(findForbiddenVerdictPhrases('Informational extract linked to official order.')).toHaveLength(0);
  });
});

describe('jurisdiction matching & authority referral', () => {
  it('matches an exact ward list without forcing conflict referral when clean', () => {
    const res = matchJurisdiction(
      {
        stateCode: 'MH',
        district: 'Pune',
        block: 'Haveli',
        ward: 'ward-14',
        habitation: 'EON Link Road Pocket',
      },
      INITIAL_DATASET
    );
    expect(res.status).toBe('matched_with_order_link');
    expect(res.referralRequired).toBe(false);
    expect(res.matches[0].jurisdictionKey).toBe('mh/pune/haveli/ward-14-kharadi-east');
    expect(res.matches[0].enquiryContacts.length).toBeGreaterThan(0);
  });

  it('forces authority referral when street/house address-level detail is supplied', () => {
    const res = matchJurisdiction(
      {
        stateCode: 'MH',
        district: 'Pune',
        block: 'Haveli',
        ward: 'ward-14',
        addressLine: 'Lane 3 near water tank',
      },
      INITIAL_DATASET
    );
    expect(res.status).toBe('uncertain_refer_authority');
    expect(res.referralRequired).toBe(true);
    expect(res.matches[0].referralReasons.some((r) => /Street\/house-number/i.test(r))).toBe(true);
  });

  it('forces authority referral on conflicting Bengaluru North-3 orders', () => {
    const res = matchJurisdiction(
      { stateCode: 'KA', district: 'Bengaluru Urban', block: 'North-3', ward: 'ward-192' },
      INITIAL_DATASET
    );
    expect(res.status).toBe('uncertain_refer_authority');
    expect(res.referralRequired).toBe(true);
    expect(res.matches[0].referralReasons.some((r) => /conflicting/i.test(r))).toBe(true);
  });

  it('forces authority referral on missing annex or stale notice', () => {
    const missingRes = matchJurisdiction(
      { stateCode: 'UP', district: 'Lucknow', block: 'Mohanlalganj', ward: 'cluster-4' },
      INITIAL_DATASET
    );
    expect(missingRes.referralRequired).toBe(true);

    const staleRes = matchJurisdiction(
      { stateCode: 'TN', district: 'Chennai', ward: 'div-101' },
      INITIAL_DATASET
    );
    expect(staleRes.referralRequired).toBe(true);
  });

  it('returns fallback authority guidance when no matching location exists', () => {
    const res = matchJurisdiction({ stateCode: 'MH', district: 'Satara' }, INITIAL_DATASET);
    expect(res.status).toBe('no_match_refer_authority');
    expect(res.referralRequired).toBe(true);
    expect(res.referralAuthority?.stateCode).toBe('MH');
  });
});
