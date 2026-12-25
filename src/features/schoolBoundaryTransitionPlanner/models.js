/**
 * Normalized data models, provenance constants, freshness evaluation,
 * verdict/entitlement guards, and deterministic jurisdiction matching for
 * Public District Government School Boundary Change Notice & Family Transition Planner (#5634).
 *
 * Out of scope: No official certification, legal entitlement decision,
 * guaranteed seat assignment, or automatic government transaction.
 */

export const SCHEMA_VERSION = '1.0.0';

export const PROVENANCE_TYPES = Object.freeze(['official', 'derived', 'community']);

export const PROVENANCE_META = Object.freeze({
  official: Object.freeze({
    id: 'official',
    label: 'Official Order / Source',
    shortLabel: 'Official',
    description:
      'Linked directly to an HTTPS government education department portal, gazette, or district order with retrieval timestamp and checksum metadata.',
  }),
  derived: Object.freeze({
    id: 'derived',
    label: 'Derived Comparison',
    shortLabel: 'Derived',
    description:
      'Computed deterministically from matching official boundary records (e.g., school additions, removals, or timeline gaps). Never overrides an official order.',
  }),
  community: Object.freeze({
    id: 'community',
    label: 'Community-Submitted Note',
    shortLabel: 'Community',
    description:
      'Unverified local observation submitted by families or volunteers. Strictly separated from official orders and never merged into official school lists.',
  }),
});

export const DATA_STATES = Object.freeze([
  'current',
  'stale',
  'missing',
  'conflicting',
  'unverified',
]);

export const DATA_STATE_META = Object.freeze({
  current: Object.freeze({
    id: 'current',
    label: 'Current',
    description: 'Verified within the freshness window against the linked official source.',
  }),
  stale: Object.freeze({
    id: 'stale',
    label: 'Stale — Re-verify',
    description: 'Last verified date exceeds the freshness threshold; check the authority portal.',
  }),
  missing: Object.freeze({
    id: 'missing',
    label: 'Missing Data',
    description: 'Required annex, checksum, affected school list, or effective date is absent.',
  }),
  conflicting: Object.freeze({
    id: 'conflicting',
    label: 'Conflicting Records',
    description: 'Two official records disagree on ward/habitation coverage, school list, or effective year.',
  }),
  unverified: Object.freeze({
    id: 'unverified',
    label: 'Unverified',
    description: 'Awaiting editorial verification against a primary official document.',
  }),
});

export const AUTHORITY_TYPES = Object.freeze([
  'state_education_dept',
  'district_education_office',
  'block_education_office',
  'municipal_education_board',
  'cluster_resource_centre',
]);

export const ASSET_TYPES = Object.freeze([
  'government_school',
  'catchment_zone',
  'transport_route_programme',
  'admission_programme',
]);

export const SCHOOL_STAGES = Object.freeze([
  'primary_1_5',
  'upper_primary_6_8',
  'elementary_1_8',
  'secondary_9_10',
  'senior_secondary_11_12',
  'composite_1_12',
]);

export const DOCUMENT_TYPES = Object.freeze([
  'boundary_order',
  'corrigendum',
  'catchment_map_annex',
  'affected_school_list',
  'draft_proposal',
  'admission_circular',
  'transport_advisory',
]);

export const NOTICE_CHANGE_TYPES = Object.freeze([
  'catchment_redrawn',
  'school_merger',
  'school_upgrade',
  'cluster_reassignment',
  'habitation_transfer',
  'transport_zone_revision',
]);

export const NOTICE_STATUSES = Object.freeze([
  'draft_consultation',
  'issued',
  'corrigendum_issued',
  'superseded',
  'stayed_under_review',
]);

export const REPORTING_PERIOD_STATUSES = Object.freeze([
  'active',
  'upcoming',
  'historical',
  'transition_window',
]);

export const EDITORIAL_STATUSES = Object.freeze([
  'pending_review',
  'approved_public',
  'contradiction_flagged',
  'held_sensitive',
  'referred_to_authority',
  'withdrawn',
]);

export const MAPPING_CHANGE_TYPES = Object.freeze([
  'retained',
  'added',
  'removed',
  'reassigned',
  'grade_band_changed',
  'disputed',
]);

export const DEFAULT_STALE_AFTER_DAYS = 90;

/**
 * Keys forbidden on any ingested or exported record because this planner
 * must never issue certifications, legal entitlement decisions, or admission verdicts.
 */
export const FORBIDDEN_VERDICT_KEYS = Object.freeze([
  'verdict',
  'entitled',
  'isEntitled',
  'entitlementDecision',
  'legalDecision',
  'legallyBinding',
  'certified',
  'isCertified',
  'officialCertification',
  'guaranteedSeat',
  'admissionGranted',
  'seatApproved',
  'finalAssignment',
  'bindingAllocation',
  'complianceVerdict',
  'approvedForAdmission',
  'rejectedForAdmission',
]);

/**
 * Phrases disallowed in summary / note fields that imply binding entitlement
 * or certification outcomes.
 */
export const FORBIDDEN_VERDICT_PATTERNS = Object.freeze([
  /\bguaranteed\s+(?:admission|seat|placement)\b/i,
  /\blegally\s+(?:binding|entitled|certified)\b/i,
  /\bofficially\s+certified\s+by\s+(?:civic|this\s+app|planner)\b/i,
  /\badmission\s+is\s+(?:granted|confirmed|approved|denied)\b/i,
  /\bfinal\s+entitlement\s+decision\b/i,
]);

export const ACADEMIC_YEAR_REGEX = /^(\d{4})-(\d{2})$/;
export const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
export const SHA256_HEX_REGEX = /^[a-f0-9]{64}$/;

/**
 * Validate HTTPS URL syntax without permitting javascript:, data:, or plain HTTP.
 */
export function isValidHttpsUrl(url) {
  if (typeof url !== 'string' || !url.trim()) return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

/**
 * Validate academic year format (e.g., "2026-27") where end two digits equal start + 1 mod 100.
 */
export function isValidAcademicYear(value) {
  if (typeof value !== 'string') return false;
  const match = ACADEMIC_YEAR_REGEX.exec(value.trim());
  if (!match) return false;
  const startYear = Number(match[1]);
  const endShort = Number(match[2]);
  return startYear >= 2000 && startYear <= 2100 && endShort === (startYear + 1) % 100;
}

/**
 * Validate ISO calendar date (YYYY-MM-DD) or full ISO timestamp.
 */
export function isValidIsoDate(value) {
  if (typeof value !== 'string' || !value.trim()) return false;
  const trimmed = value.trim();
  if (!ISO_DATE_REGEX.test(trimmed)) return false;
  const date = new Date(`${trimmed}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === trimmed;
}

export function isValidIsoTimestamp(value) {
  if (typeof value !== 'string' || !value.trim()) return false;
  const parsed = Date.parse(value.trim());
  return !Number.isNaN(parsed);
}

/**
 * Normalize a path segment into a deterministic lowercase slug.
 */
export function slugifySegment(value) {
  if (typeof value !== 'string') return '';
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Build a deterministic hierarchical jurisdiction key:
 * stateCode / district / blockOrZone / wardOrCluster
 */
export function buildJurisdictionKey({ stateCode, district, block, ward }) {
  const parts = [stateCode, district, block, ward]
    .map((part) => slugifySegment(part || ''))
    .filter(Boolean);
  return parts.join('/');
}

/**
 * Compute days between an ISO date/timestamp and a reference date.
 */
export function daysSince(dateValue, referenceDate = new Date().toISOString().slice(0, 10)) {
  if (!dateValue) return null;
  const normalizedTarget = ISO_DATE_REGEX.test(String(dateValue).trim())
    ? `${String(dateValue).trim()}T00:00:00Z`
    : String(dateValue).trim();
  const normalizedRef = ISO_DATE_REGEX.test(String(referenceDate).trim())
    ? `${String(referenceDate).trim()}T00:00:00Z`
    : String(referenceDate).trim();
  const targetMs = Date.parse(normalizedTarget);
  const refMs = Date.parse(normalizedRef);
  if (Number.isNaN(targetMs) || Number.isNaN(refMs)) return null;
  return Math.floor((refMs - targetMs) / (1000 * 60 * 60 * 24));
}

/**
 * Compute a record's effective data state respecting explicit conflicts,
 * missing fields, unverified status, and freshness threshold.
 */
export function computeDataState(record, options = {}) {
  const {
    referenceDate = new Date().toISOString().slice(0, 10),
    staleAfterDays = DEFAULT_STALE_AFTER_DAYS,
  } = options;

  if (!record || typeof record !== 'object') return 'missing';
  if (record.hasConflict || record.conflictIds?.length > 0 || record.dataState === 'conflicting') {
    return 'conflicting';
  }
  if (record.dataState === 'missing' || record.missingFields?.length > 0) {
    return 'missing';
  }
  if (record.provenance === 'community' || record.dataState === 'unverified') {
    return 'unverified';
  }
  if (!record.lastVerifiedDate || !isValidIsoDate(record.lastVerifiedDate)) {
    return 'missing';
  }
  const ageDays = daysSince(record.lastVerifiedDate, referenceDate);
  if (ageDays === null) return 'missing';
  if (ageDays > staleAfterDays) return 'stale';
  return 'current';
}

/**
 * Scan an object recursively for forbidden verdict/entitlement keys.
 */
export function findForbiddenVerdictKeys(obj, path = '') {
  const hits = [];
  if (!obj || typeof obj !== 'object') return hits;
  if (Array.isArray(obj)) {
    obj.forEach((item, index) => {
      hits.push(...findForbiddenVerdictKeys(item, `${path}[${index}]`));
    });
    return hits;
  }
  for (const [key, value] of Object.entries(obj)) {
    const nextPath = path ? `${path}.${key}` : key;
    if (FORBIDDEN_VERDICT_KEYS.includes(key)) {
      hits.push(nextPath);
    }
    if (value && typeof value === 'object') {
      hits.push(...findForbiddenVerdictKeys(value, nextPath));
    }
  }
  return hits;
}

/**
 * Check a string for prohibited entitlement/certification phrasing.
 */
export function findForbiddenVerdictPhrases(text) {
  if (typeof text !== 'string' || !text.trim()) return [];
  return FORBIDDEN_VERDICT_PATTERNS.filter((regex) => regex.test(text)).map((regex) => regex.source);
}

/**
 * Match a family query against normalized locations and linked boundary notices.
 *
 * Acceptance criterion: Any uncertain, partial, conflicting, missing, or
 * street/house-address-level applicability MUST explicitly refer the user
 * to the competent education authority rather than asserting assignment.
 */
export function matchJurisdiction(query, dataset) {
  const {
    stateCode = '',
    district = '',
    block = '',
    ward = '',
    habitation = '',
    addressLine = '',
  } = query || {};

  const normState = slugifySegment(stateCode);
  const normDistrict = slugifySegment(district);
  const normBlock = slugifySegment(block);
  const normWard = slugifySegment(ward);
  const normHabitation = habitation.trim().toLowerCase();
  const hasAddressLevelDetail = Boolean(addressLine && addressLine.trim().length > 0);

  const locations = Array.isArray(dataset?.locations) ? dataset.locations : [];
  const notices = Array.isArray(dataset?.boundaryNotices) ? dataset.boundaryNotices : [];
  const authoritiesById = new Map((dataset?.authorities || []).map((a) => [a.id, a]));
  const contactsByAuthority = new Map();
  for (const contact of dataset?.enquiryContacts || []) {
    if (!contactsByAuthority.has(contact.authorityId)) {
      contactsByAuthority.set(contact.authorityId, []);
    }
    contactsByAuthority.get(contact.authorityId).push(contact);
  }

  const scoredMatches = [];
  for (const loc of locations) {
    if (normState && slugifySegment(loc.stateCode) !== normState) continue;
    if (normDistrict && slugifySegment(loc.district) !== normDistrict) continue;
    if (normBlock && slugifySegment(loc.block) !== normBlock) continue;

    let matchLevel = 'district';
    let confidence = 'partial';
    const reasons = [];

    const locWardSlug = slugifySegment(loc.ward);
    const wardListSlugs = (loc.wardAliases || []).map(slugifySegment);
    const habListLower = (loc.habitations || []).map((h) => h.toLowerCase());

    if (normWard) {
      const wardExact = locWardSlug === normWard || wardListSlugs.includes(normWard);
      if (!wardExact) continue;
      matchLevel = 'ward';
      confidence = 'matched_zone';
      reasons.push(`Ward/cluster matches ${loc.ward}`);
    } else if (normBlock) {
      matchLevel = 'block';
      confidence = 'partial';
      reasons.push(`Block/zone matches ${loc.block}; ward not specified`);
    } else if (normDistrict) {
      matchLevel = 'district';
      confidence = 'partial';
      reasons.push(`District matches ${loc.district}; block and ward not specified`);
    } else {
      matchLevel = 'state';
      confidence = 'partial';
      reasons.push(`State matches ${loc.state}`);
    }

    if (normHabitation) {
      const habMatch = habListLower.some((h) => h.includes(normHabitation) || normHabitation.includes(h));
      if (habMatch) {
        matchLevel = 'habitation';
        confidence = loc.boundaryPrecision === 'exact_ward_list' ? 'matched_zone' : 'uncertain';
        reasons.push(`Habitation "${habitation.trim()}" appears in linked locality list`);
      } else {
        confidence = 'uncertain';
        reasons.push(
          `Habitation "${habitation.trim()}" is not explicitly enumerated in our published order extract`
        );
      }
    }

    const linkedNotices = notices.filter((n) => (n.affectedLocationIds || []).includes(loc.id));
    const hasConflictingNotice = linkedNotices.some(
      (n) => n.hasConflict || (n.conflictIds && n.conflictIds.length > 0) || n.dataState === 'conflicting'
    );
    const hasMissingNotice = linkedNotices.some(
      (n) => n.dataState === 'missing' || (n.missingFields && n.missingFields.length > 0)
    );
    const hasStaleNotice = linkedNotices.some((n) => n.dataState === 'stale');

    const referralReasons = [];
    if (hasAddressLevelDetail) {
      referralReasons.push(
        'Street/house-number boundary applicability cannot be determined by this planner and must be verified with the education authority.'
      );
    }
    if (confidence === 'uncertain' || confidence === 'partial') {
      referralReasons.push(
        'Query does not uniquely resolve to an officially enumerated catchment habitation.'
      );
    }
    if (loc.boundaryPrecision !== 'exact_ward_list') {
      referralReasons.push(
        'Official order specifies approximate or overlapping catchment descriptions requiring officer confirmation.'
      );
    }
    if (hasConflictingNotice) {
      referralReasons.push(
        'One or more linked boundary orders are flagged as conflicting; rely on the competent authority for written clarification.'
      );
    }
    if (hasMissingNotice) {
      referralReasons.push(
        'An affected-school annex or official document extract is missing for this jurisdiction.'
      );
    }
    if (hasStaleNotice) {
      referralReasons.push(
        'Linked notice metadata is past the freshness threshold; verify if a newer corrigendum was issued.'
      );
    }

    const referralRequired = referralReasons.length > 0;
    const authority = authoritiesById.get(loc.authorityId) || null;
    const contacts = authority ? contactsByAuthority.get(authority.id) || [] : [];

    scoredMatches.push({
      location: loc,
      matchLevel,
      confidence: referralRequired ? 'uncertain_refer_authority' : confidence,
      referralRequired,
      reasons,
      referralReasons,
      linkedNoticeIds: linkedNotices.map((n) => n.id),
      authority,
      enquiryContacts: contacts,
      jurisdictionKey: loc.jurisdictionKey,
      disclaimer:
        'Informational jurisdiction lookup only. Not an admission entitlement or official school assignment certificate.',
    });
  }

  const levelRank = { habitation: 4, ward: 3, block: 2, district: 1, state: 0 };
  scoredMatches.sort((a, b) => levelRank[b.matchLevel] - levelRank[a.matchLevel]);

  if (scoredMatches.length === 0) {
    const fallbackAuthority = normState
      ? (dataset?.authorities || []).find((a) => slugifySegment(a.stateCode) === normState) || null
      : null;
    const fallbackContacts = fallbackAuthority
      ? contactsByAuthority.get(fallbackAuthority.id) || []
      : [];
    return {
      status: 'no_match_refer_authority',
      referralRequired: true,
      hasAddressLevelDetail,
      matches: [],
      referralAuthority: fallbackAuthority,
      referralContacts: fallbackContacts,
      message:
        'No matching boundary order extract was found for the entered details. Refer directly to your District or Block Education Office (DEO/BEO) for official catchment confirmation.',
    };
  }

  const anyReferral = scoredMatches.some((m) => m.referralRequired);
  return {
    status: anyReferral ? 'uncertain_refer_authority' : 'matched_with_order_link',
    referralRequired: anyReferral,
    hasAddressLevelDetail,
    matches: scoredMatches,
    referralAuthority: scoredMatches[0].authority,
    referralContacts: scoredMatches[0].enquiryContacts,
    message: anyReferral
      ? 'Boundary applicability requires direct verification with the listed education authority before admission or transport commitments.'
      : 'Matched to published official boundary order extracts. Always re-confirm exact address-level eligibility with the school or education authority.',
  };
}
