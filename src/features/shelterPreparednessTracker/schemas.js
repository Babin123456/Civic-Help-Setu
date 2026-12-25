export const CURRENT_SCHEMA_VERSION = '1.0.0';
export const LEGACY_SCHEMA_VERSION = '0.9.0';

export const ENTITY_TYPES = Object.freeze([
  'authority',
  'location',
  'reportingPeriod',
  'facility',
  'document',
  'actionItem',
  'status',
]);

export const DATA_LAYERS = Object.freeze([
  'official',
  'derived',
  'community_submitted',
]);

export const DATA_LAYER_META = Object.freeze({
  official: Object.freeze({
    id: 'official',
    label: 'Official Disclosure',
    shortLabel: 'Official',
    description:
      'Sourced from published government portal records (.gov.in / .nic.in) with retrieval timestamps, semantic version, and checksum metadata.',
  }),
  derived: Object.freeze({
    id: 'derived',
    label: 'Derived Analysis',
    shortLabel: 'Derived',
    description:
      'System-computed summaries, staleness flags, conflict alerts, jurisdiction checks, timelines, and version diffs. Never an official finding.',
  }),
  community_submitted: Object.freeze({
    id: 'community_submitted',
    label: 'Community-Submitted',
    shortLabel: 'Community',
    description:
      'Sanitized public correction reports and observations awaiting editorial verification. Never alters official records directly.',
  }),
});

export const AUTHORITY_TYPES = Object.freeze([
  'state_dma',
  'district_dma',
  'municipal_corporation',
  'public_works',
  'fire_safety_department',
  'health_department',
  'nodal_relief_office',
]);

export const FACILITY_TYPES = Object.freeze([
  'cyclone_shelter',
  'flood_relief_shelter',
  'multipurpose_shelter',
  'school_designated_shelter',
  'community_hall_shelter',
  'urban_night_shelter',
]);

export const DOCUMENT_TYPES = Object.freeze([
  'preparedness_inspection',
  'corrective_action_plan',
  'follow_up_verification',
  'structural_audit_summary',
  'agency_completion_memo',
  'corrigendum',
  'withdrawal_notice',
  'jurisdiction_notification',
]);

export const REPORTING_PERIOD_SEASONS = Object.freeze([
  'pre_monsoon',
  'monsoon',
  'post_monsoon_cyclone',
  'heatwave',
  'winter',
  'annual',
]);

export const RECOMMENDATION_STATUSES = Object.freeze([
  'open',
  'in_progress',
  'agency_reported_complete',
  'deferred',
  'withdrawn',
]);

export const VERIFICATION_STATUSES = Object.freeze([
  'unverified',
  'pending_verification',
  'verified_closed',
  'reopened',
  'disputed',
  'unavailable',
]);

export const RETRIEVAL_STATUSES = Object.freeze([
  'active',
  'archived',
  'unavailable',
  'withdrawn',
  'superseded',
]);

export const ACTION_CATEGORIES = Object.freeze([
  'structural_safety',
  'fire_safety',
  'power_backup',
  'water_sanitation',
  'accessibility',
  'communications',
  'medical_supplies',
  'evacuation_route',
  'record_disclosure',
]);

export const ACTION_PRIORITIES = Object.freeze([
  'critical',
  'high',
  'medium',
  'routine',
]);

export const CHECKSUM_PATTERN = /^sha256:[0-9a-f]{64}$/;
export const SEMVER_PATTERN = /^\d+\.\d+\.\d+$/;
export const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
export const ISO_TIMESTAMP_PATTERN =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/;

// Canonical government domains accepted for official disclosures.
export const OFFICIAL_GOV_DOMAIN_SUFFIXES = Object.freeze([
  '.gov.in',
  '.nic.in',
]);

export const FORBIDDEN_PII_KEYS = Object.freeze([
  'aadhaar',
  'aadhaarNumber',
  'pan',
  'panNumber',
  'evacueeName',
  'residentName',
  'occupantName',
  'beneficiaryName',
  'complainantName',
  'reporterName',
  'homeAddress',
  'householdAddress',
  'personalPhone',
  'phoneNumber',
  'mobile',
  'email',
  'personalEmail',
  'medicalCondition',
  'disabilityDetail',
  'vulnerabilityNote',
  'familyMemberName',
  'bankAccount',
  'ifsc',
  'password',
  'token',
  'apiKey',
]);

export const FORBIDDEN_CERTIFICATION_KEYS = Object.freeze([
  'isCertifiedReady',
  'readinessCertificate',
  'officialCertification',
  'safetyScore',
  'readinessScore',
  'complianceGrade',
  'starRating',
  'legalEntitlement',
  'eligibilityDecision',
  'autoApproved',
  'transactionSubmitted',
  'passFailVerdict',
]);

// Compact deterministic SHA-256 over UTF-8 strings (FIPS 180-4) so checksum
// verification works synchronously across Node, SSR, jsdom, and browsers.
const SHA256_K = Object.freeze([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
  0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
  0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
  0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
  0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
  0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr(value, shift) {
  return (value >>> shift) | (value << (32 - shift));
}

function encodeUtf8Bytes(input) {
  const str = String(input);
  const bytes = [];
  for (let i = 0; i < str.length; i += 1) {
    let code = str.charCodeAt(i);
    if (code < 0x80) {
      bytes.push(code);
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < str.length) {
      const next = str.charCodeAt(i + 1);
      code = 0x10000 + (((code & 0x3ff) << 10) | (next & 0x3ff));
      bytes.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 0x3f),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f)
      );
      i += 1;
    } else {
      bytes.push(
        0xe0 | (code >> 12),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f)
      );
    }
  }
  return bytes;
}

export function computeSha256Checksum(input) {
  const bytes = encodeUtf8Bytes(input);
  const bitLen = bytes.length * 8;
  bytes.push(0x80);
  while (bytes.length % 64 !== 56) {
    bytes.push(0);
  }
  const highBits = Math.floor(bitLen / 0x100000000);
  const lowBits = bitLen >>> 0;
  for (let i = 3; i >= 0; i -= 1) {
    bytes.push((highBits >>> (i * 8)) & 0xff);
  }
  for (let i = 3; i >= 0; i -= 1) {
    bytes.push((lowBits >>> (i * 8)) & 0xff);
  }

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  for (let offset = 0; offset < bytes.length; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      const idx = offset + i * 4;
      w[i] =
        ((bytes[idx] << 24) |
          (bytes[idx + 1] << 16) |
          (bytes[idx + 2] << 8) |
          bytes[idx + 3]) >>>
        0;
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i += 1) {
      const s1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + s1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const s0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (s0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  const hex = [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((val) => val.toString(16).padStart(8, '0'))
    .join('');
  return `sha256:${hex}`;
}

export function canonicalStableStringify(value) {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalStableStringify(item)).join(',')}]`;
  }
  const keys = Object.keys(value).sort();
  return `{${keys
    .map((key) => `${JSON.stringify(key)}:${canonicalStableStringify(value[key])}`)
    .join(',')}}`;
}

export function computeRecordChecksum(record, excludedKeys = []) {
  const omit = new Set([
    'checksum',
    'contentChecksum',
    'archivedHistory',
    ...excludedKeys,
  ]);
  const payload = {};
  for (const key of Object.keys(record || {})) {
    if (omit.has(key)) continue;
    payload[key] = record[key];
  }
  return computeSha256Checksum(canonicalStableStringify(payload));
}

export function isValidChecksum(value) {
  return typeof value === 'string' && CHECKSUM_PATTERN.test(value);
}

export function isOfficialGovUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return false;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return OFFICIAL_GOV_DOMAIN_SUFFIXES.some((suffix) => host.endsWith(suffix));
  } catch {
    return false;
  }
}

export function isSafeHttpsUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return false;
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isValidIsoDateOrTimestamp(value) {
  if (typeof value !== 'string') return false;
  if (!ISO_DATE_PATTERN.test(value) && !ISO_TIMESTAMP_PATTERN.test(value)) {
    return false;
  }
  const ms = Date.parse(value);
  return Number.isFinite(ms);
}

export function compareSemver(a, b) {
  if (!SEMVER_PATTERN.test(String(a || '')) || !SEMVER_PATTERN.test(String(b || ''))) {
    return NaN;
  }
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i += 1) {
    if (pa[i] !== pb[i]) return pa[i] > pb[i] ? 1 : -1;
  }
  return 0;
}

export function normalizeJurisdictionValue(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function matchJurisdiction(authority, location, facility = null) {
  if (!authority || !location) {
    return {
      status: 'incomplete',
      matched: false,
      scope: 'unknown',
      reason: 'Missing authority or location reference for jurisdiction matching.',
    };
  }

  const authState = normalizeJurisdictionValue(authority.state);
  const locState = normalizeJurisdictionValue(location.state);
  const authDistricts = Array.isArray(authority.districts)
    ? authority.districts.map(normalizeJurisdictionValue).filter(Boolean)
    : [];
  const locDistrict = normalizeJurisdictionValue(location.district);
  const isNational = authState === 'national' || authState === 'all india';

  if (!isNational && authState && locState && authState !== locState) {
    return {
      status: 'state_mismatch',
      matched: false,
      scope: authority.jurisdictionLevel || 'state',
      reason: `Authority state "${authority.state}" does not match facility location state "${location.state}".`,
    };
  }

  if (
    facility &&
    facility.reportingJurisdictionCode &&
    location.administrativeCode &&
    normalizeJurisdictionValue(facility.reportingJurisdictionCode) !==
      normalizeJurisdictionValue(location.administrativeCode)
  ) {
    return {
      status: 'code_mismatch',
      matched: false,
      scope: 'administrative_code',
      reason: `Facility jurisdiction code "${facility.reportingJurisdictionCode}" differs from location administrative code "${location.administrativeCode}".`,
    };
  }

  if (
    authDistricts.length > 0 &&
    !authDistricts.includes('*') &&
    locDistrict &&
    !authDistricts.includes(locDistrict)
  ) {
    return {
      status: 'district_mismatch',
      matched: false,
      scope: authority.jurisdictionLevel || 'district',
      reason: `District "${location.district}" is outside authority "${authority.name}" coverage (${authority.districts.join(', ')}).`,
    };
  }

  return {
    status: 'matched',
    matched: true,
    scope: isNational
      ? 'national'
      : authDistricts.length > 0 && !authDistricts.includes('*')
        ? 'district'
        : 'state',
    reason: isNational
      ? `National authority "${authority.name}" covers ${location.district}, ${location.state}.`
      : `Authority "${authority.name}" jurisdiction matches ${location.district}, ${location.state}.`,
  };
}

export function migrateRecordToCurrentVersion(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('Cannot migrate non-object record.');
  }
  if (input.schemaVersion === CURRENT_SCHEMA_VERSION) {
    return { ...input };
  }
  if (input.schemaVersion !== LEGACY_SCHEMA_VERSION) {
    throw new Error(`Unsupported schemaVersion "${input.schemaVersion}".`);
  }

  const migrated = { ...input };
  migrated.schemaVersion = CURRENT_SCHEMA_VERSION;
  migrated.migratedFromVersion = LEGACY_SCHEMA_VERSION;

  if (!migrated.dataLayer && migrated.layer) {
    const legacyLayer = String(migrated.layer).toLowerCase();
    migrated.dataLayer =
      legacyLayer === 'community' || legacyLayer === 'public_submission'
        ? 'community_submitted'
        : legacyLayer === 'derived'
          ? 'derived'
          : 'official';
    delete migrated.layer;
  }

  if (!migrated.provenance) {
    migrated.provenance = {
      sourceName: migrated.sourceName || 'Unknown Legacy Source',
      sourceUrl: migrated.sourceUrl || '',
      publishedAt: migrated.publishedAt || null,
      retrievedAt: migrated.retrievedAt || null,
      lastVerifiedAt: migrated.lastVerifiedAt || migrated.verifiedAt || null,
      documentVersion: migrated.documentVersion || '1.0.0',
      retrievalStatus: migrated.retrievalStatus || 'active',
      supersededBy: migrated.supersededBy || null,
      checksum: isValidChecksum(migrated.checksum) ? migrated.checksum : null,
    };
    delete migrated.sourceName;
    delete migrated.sourceUrl;
    delete migrated.publishedAt;
    delete migrated.retrievedAt;
    delete migrated.verifiedAt;
    delete migrated.lastVerifiedAt;
    delete migrated.documentVersion;
    delete migrated.retrievalStatus;
    delete migrated.supersededBy;
    delete migrated.checksum;
  }

  // Critical safety rule: never infer verified closure from legacy combined status.
  if (migrated.entityType === 'actionItem') {
    const legacyStatus = String(migrated.status || 'open').toLowerCase();
    if (legacyStatus === 'closed' || legacyStatus === 'complete' || legacyStatus === 'done') {
      migrated.recommendationStatus = 'agency_reported_complete';
      migrated.verificationStatus = 'unverified';
    } else if (legacyStatus === 'in_progress') {
      migrated.recommendationStatus = 'in_progress';
      migrated.verificationStatus = 'unverified';
    } else {
      migrated.recommendationStatus = 'open';
      migrated.verificationStatus = 'unverified';
    }
    delete migrated.status;
    migrated.followUpDocumentIds = Array.isArray(migrated.followUpDocumentIds)
      ? migrated.followUpDocumentIds
      : [];
    migrated.verifiedClosedAt = null;
  }

  if (migrated.dataLayer !== 'official') {
    migrated.isOfficialFinding = false;
  } else if (typeof migrated.isOfficialFinding !== 'boolean') {
    migrated.isOfficialFinding = true;
  }

  if (!Array.isArray(migrated.archivedHistory)) {
    migrated.archivedHistory = [];
  }

  return migrated;
}

export function diffRecordVersions(previousRecord, nextRecord) {
  const diffs = [];
  const ignored = new Set(['archivedHistory']);

  function walk(prefix, prev, next) {
    if (Object.is(prev, next)) return;
    const prevIsObj = prev !== null && typeof prev === 'object' && !Array.isArray(prev);
    const nextIsObj = next !== null && typeof next === 'object' && !Array.isArray(next);

    if (prevIsObj && nextIsObj) {
      const keys = new Set([...Object.keys(prev), ...Object.keys(next)]);
      for (const key of Array.from(keys).sort()) {
        if (!prefix && ignored.has(key)) continue;
        walk(prefix ? `${prefix}.${key}` : key, prev[key], next[key]);
      }
      return;
    }

    if (Array.isArray(prev) && Array.isArray(next)) {
      if (canonicalStableStringify(prev) === canonicalStableStringify(next)) return;
    }

    diffs.push({
      field: prefix,
      before: prev === undefined ? null : prev,
      after: next === undefined ? null : next,
    });
  }

  walk('', previousRecord || {}, nextRecord || {});
  return diffs;
}
