export const TRACKER_SCHEMA_VERSION = '1.0.0';
export const LEGACY_SCHEMA_VERSION = '0.9.0';

export const ENTITY_KINDS = Object.freeze([
  'authority',
  'location',
  'reportingPeriod',
  'asset',
  'document',
  'actionPlan',
  'statusSummary',
]);

export const DATA_ORIGINS = Object.freeze([
  'official',
  'derived',
  'community_submitted',
]);

export const DATA_ORIGIN_INFO = Object.freeze({
  official: Object.freeze({
    id: 'official',
    label: 'Official Disclosure',
    badge: 'OFFICIAL',
    summary:
      'Published by a government portal (.gov.in / .nic.in) with retrieval timestamp, version, and checksum metadata.',
  }),
  derived: Object.freeze({
    id: 'derived',
    label: 'Derived Analysis',
    badge: 'DERIVED',
    summary:
      'Computed staleness flags, conflict alerts, jurisdiction checks, timelines, diffs, and factual counts. Not an official finding.',
  }),
  community_submitted: Object.freeze({
    id: 'community_submitted',
    label: 'Community-Submitted',
    badge: 'COMMUNITY',
    summary:
      'Sanitized public correction reports and sensitive-disclosure flags awaiting editorial review. Does not alter official records.',
  }),
});

export const AUTHORITY_CATEGORIES = Object.freeze([
  'state_dma',
  'district_dma',
  'municipal_body',
  'public_works',
  'fire_services',
  'health_authority',
  'relief_commissioner',
]);

export const ASSET_TYPES = Object.freeze([
  'cyclone_shelter',
  'flood_shelter',
  'multipurpose_shelter',
  'school_shelter_programme',
  'community_relief_hall',
  'urban_night_shelter',
]);

export const DOCUMENT_KINDS = Object.freeze([
  'inspection_record',
  'corrective_action_plan',
  'follow_up_verification',
  'agency_completion_report',
  'structural_audit_summary',
  'corrigendum',
  'withdrawal_notice',
  'jurisdiction_order',
]);

export const PERIOD_CYCLES = Object.freeze([
  'pre_monsoon',
  'monsoon',
  'post_monsoon',
  'heatwave',
  'winter',
  'annual',
]);

export const RECOMMENDATION_STATES = Object.freeze([
  'open',
  'in_progress',
  'agency_reported_complete',
  'deferred',
  'withdrawn',
]);

export const VERIFICATION_STATES = Object.freeze([
  'unverified',
  'awaiting_verification',
  'verified_closed',
  'reopened',
  'disputed',
  'unavailable',
]);

export const RETRIEVAL_STATES = Object.freeze([
  'active',
  'archived',
  'unavailable',
  'withdrawn',
  'superseded',
]);

export const ACTION_DOMAINS = Object.freeze([
  'structural_integrity',
  'fire_safety',
  'backup_power',
  'water_sanitation',
  'accessibility',
  'communications',
  'medical_readiness',
  'evacuation_access',
  'public_disclosure',
]);

export const ACTION_SEVERITIES = Object.freeze(['critical', 'high', 'medium', 'low']);

export const FORBIDDEN_PII_KEYS = Object.freeze([
  'evacueeName',
  'residentName',
  'occupantName',
  'beneficiaryName',
  'complainantName',
  'reviewerName',
  'contactPhone',
  'mobileNumber',
  'phoneNumber',
  'emailAddress',
  'homeAddress',
  'householdAddress',
  'aadhaar',
  'aadhaarNumber',
  'panNumber',
  'medicalCondition',
  'disabilityDetail',
  'familyMembers',
  'occupantList',
  'beneficiaryId',
]);

export const FORBIDDEN_CERTIFICATION_KEYS = Object.freeze([
  'isCertifiedReady',
  'officialCertification',
  'readinessCertificate',
  'readinessScore',
  'safetyScore',
  'safetyGrade',
  'facilityRating',
  'complianceCertified',
  'entitlementDecision',
  'legalApproval',
  'automaticTransaction',
]);

const SHA256_ROUND_CONSTANTS = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rightRotate(value, amount) {
  return (value >>> amount) | (value << (32 - amount));
}

function encodeUtf8Bytes(input) {
  const str = String(input ?? '');
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str);
  }
  const bytes = [];
  for (let i = 0; i < str.length; i += 1) {
    let code = str.charCodeAt(i);
    if (code < 0x80) {
      bytes.push(code);
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code < 0xd800 || code >= 0xe000) {
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    } else {
      i += 1;
      const next = str.charCodeAt(i);
      code = 0x10000 + (((code & 0x3ff) << 10) | (next & 0x3ff));
      bytes.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 0x3f),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f)
      );
    }
  }
  return Uint8Array.from(bytes);
}

/**
 * Pure synchronous FIPS 180-4 SHA-256 digest (`sha256:<64 lowercase hex>`).
 * Works identically across Node, SSR, jsdom, and browser runtimes.
 */
export function computeSha256Checksum(content) {
  const bytes = encodeUtf8Bytes(content);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;

  const view = new DataView(padded.buffer);
  const highBits = Math.floor(bitLen / 0x100000000);
  const lowBits = bitLen >>> 0;
  view.setUint32(paddedLen - 8, highBits, false);
  view.setUint32(paddedLen - 4, lowBits, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 = rightRotate(w[i - 15], 7) ^ rightRotate(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rightRotate(w[i - 2], 17) ^ rightRotate(w[i - 2], 19) ^ (w[i - 2] >>> 10);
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
      const s1 = rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + s1 + ch + SHA256_ROUND_CONSTANTS[i] + w[i]) >>> 0;
      const s0 = rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22);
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
    .map((word) => word.toString(16).padStart(8, '0'))
    .join('');
  return `sha256:${hex}`;
}

export function isValidSha256Checksum(value) {
  return typeof value === 'string' && /^sha256:[0-9a-f]{64}$/.test(value.trim());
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

export function isOfficialGovDomainUrl(rawUrl) {
  if (!isSafeHttpsUrl(rawUrl)) return false;
  try {
    const host = new URL(rawUrl.trim()).hostname.toLowerCase();
    return (
      host === 'gov.in' ||
      host.endsWith('.gov.in') ||
      host === 'nic.in' ||
      host.endsWith('.nic.in')
    );
  } catch {
    return false;
  }
}

export function isValidIsoDate(value) {
  if (typeof value !== 'string' || !value.trim()) return false;
  const trimmed = value.trim();
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/;
  const isoTimestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;
  if (!dateOnly.test(trimmed) && !isoTimestamp.test(trimmed)) return false;
  const parsed = Date.parse(trimmed);
  if (Number.isNaN(parsed)) return false;
  if (dateOnly.test(trimmed)) {
    const [y, m, d] = trimmed.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return (
      dt.getUTCFullYear() === y &&
      dt.getUTCMonth() === m - 1 &&
      dt.getUTCDate() === d
    );
  }
  return true;
}

export function isValidSemver(version) {
  return typeof version === 'string' && /^\d+\.\d+\.\d+$/.test(version.trim());
}

export function compareSemver(a, b) {
  if (!isValidSemver(a) || !isValidSemver(b)) return Number.NaN;
  const pa = a.trim().split('.').map(Number);
  const pb = b.trim().split('.').map(Number);
  for (let i = 0; i < 3; i += 1) {
    if (pa[i] > pb[i]) return 1;
    if (pa[i] < pb[i]) return -1;
  }
  return 0;
}

function stableSerialize(value) {
  if (value === null || value === undefined) return String(value);
  if (Array.isArray(value)) return `[${value.map(stableSerialize).join(',')}]`;
  if (typeof value === 'object') {
    const keys = Object.keys(value).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${stableSerialize(value[k])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

/**
 * Computes deterministic field-level differences between two record revisions,
 * including nested `provenance.*` metadata, ignoring `revisionHistory`.
 */
export function computeRevisionDiff(previousRecord, nextRecord) {
  if (!previousRecord || !nextRecord) return [];
  const diffs = [];
  const skip = new Set(['revisionHistory', 'migratedFromVersion']);

  const prevKeys = Object.keys(previousRecord).filter((k) => !skip.has(k));
  const nextKeys = Object.keys(nextRecord).filter((k) => !skip.has(k));
  const allKeys = Array.from(new Set([...prevKeys, ...nextKeys])).sort();

  for (const key of allKeys) {
    const prevVal = previousRecord[key];
    const nextVal = nextRecord[key];
    if (
      key === 'provenance' &&
      prevVal &&
      nextVal &&
      typeof prevVal === 'object' &&
      typeof nextVal === 'object'
    ) {
      const pKeys = Array.from(
        new Set([...Object.keys(prevVal), ...Object.keys(nextVal)])
      ).sort();
      for (const pk of pKeys) {
        if (stableSerialize(prevVal[pk]) !== stableSerialize(nextVal[pk])) {
          diffs.push({
            field: `provenance.${pk}`,
            before: prevVal[pk] ?? null,
            after: nextVal[pk] ?? null,
          });
        }
      }
      continue;
    }
    if (stableSerialize(prevVal) !== stableSerialize(nextVal)) {
      diffs.push({
        field: key,
        before: prevVal ?? null,
        after: nextVal ?? null,
      });
    }
  }
  return diffs;
}

/**
 * Forward-migrates legacy v0.9.0 records to v1.0.0 without ever inferring
 * verified closure from a collapsed legacy status field.
 */
export function migrateLegacyRecord(rawRecord) {
  if (!rawRecord || typeof rawRecord !== 'object') return rawRecord;
  if (rawRecord.schemaVersion === TRACKER_SCHEMA_VERSION && rawRecord.provenance) {
    return rawRecord;
  }

  const migrated = { ...rawRecord };
  const fromVersion = rawRecord.schemaVersion || LEGACY_SCHEMA_VERSION;
  migrated.schemaVersion = TRACKER_SCHEMA_VERSION;
  migrated.migratedFromVersion = fromVersion;

  if (!migrated.dataOrigin && migrated.layer) {
    migrated.dataOrigin =
      migrated.layer === 'public_submission' ? 'community_submitted' : migrated.layer;
    delete migrated.layer;
  }
  if (!migrated.dataOrigin) {
    migrated.dataOrigin = 'official';
  }
  migrated.isOfficialFinding = migrated.dataOrigin === 'official';

  if (!migrated.provenance) {
    migrated.provenance = {
      sourceName: rawRecord.sourceName || 'Legacy Record Source',
      sourceUrl: rawRecord.sourceUrl || '',
      publishedAt: rawRecord.publishedAt || null,
      retrievedAt: rawRecord.retrievedAt || null,
      lastVerifiedAt: rawRecord.lastVerifiedAt || rawRecord.verifiedAt || null,
      documentVersion: rawRecord.documentVersion || '0.9.0',
      retrievalStatus: rawRecord.retrievalStatus || 'active',
      supersededBy: rawRecord.supersededBy || null,
      checksum: rawRecord.checksum || null,
    };
    delete migrated.sourceName;
    delete migrated.sourceUrl;
    delete migrated.publishedAt;
    delete migrated.retrievedAt;
    delete migrated.verifiedAt;
    delete migrated.documentVersion;
    delete migrated.retrievalStatus;
    delete migrated.supersededBy;
    delete migrated.checksum;
  }

  if (migrated.entityKind === 'actionPlan' || rawRecord.entityType === 'actionItem') {
    migrated.entityKind = 'actionPlan';
    const legacyState = String(rawRecord.status || '').toLowerCase();
    if (!migrated.recommendationState) {
      if (legacyState === 'closed' || legacyState === 'completed' || legacyState === 'done') {
        migrated.recommendationState = 'agency_reported_complete';
      } else if (legacyState === 'in_progress') {
        migrated.recommendationState = 'in_progress';
      } else if (legacyState === 'deferred') {
        migrated.recommendationState = 'deferred';
      } else if (legacyState === 'withdrawn') {
        migrated.recommendationState = 'withdrawn';
      } else {
        migrated.recommendationState = 'open';
      }
    }
    // Never infer verified closure from legacy collapsed status strings.
    if (!migrated.verificationState) {
      migrated.verificationState = 'unverified';
    }
    if (!Array.isArray(migrated.followUpDocumentIds)) {
      migrated.followUpDocumentIds = [];
    }
    migrated.verifiedClosedAt = null;
    delete migrated.status;
  }

  if (!Array.isArray(migrated.revisionHistory)) {
    migrated.revisionHistory = [];
  }

  return migrated;
}

function norm(value) {
  return String(value ?? '').trim().toLowerCase();
}

/**
 * Matches authority jurisdiction scope against a facility location and
 * optional reporting jurisdiction code.
 */
export function matchAuthorityJurisdiction(authority, location, asset) {
  if (!authority || !location) {
    return {
      status: 'incomplete',
      matched: false,
      label: 'Incomplete Jurisdiction Data',
      detail: 'Missing authority or location reference.',
    };
  }

  const level = norm(authority.jurisdictionLevel);
  const authState = norm(authority.state);
  const locState = norm(location.state);
  const locDistrict = norm(location.district);
  const districts = Array.isArray(authority.districts)
    ? authority.districts.map(norm)
    : [];

  if (level !== 'national' && authState !== 'national' && authState !== locState) {
    return {
      status: 'state_mismatch',
      matched: false,
      label: 'State Jurisdiction Mismatch',
      detail: `Authority ${authority.name} covers ${authority.state}, not ${location.state}.`,
    };
  }

  const coversAllDistricts =
    level === 'national' || level === 'state' || districts.includes('*');
  if (!coversAllDistricts && !districts.includes(locDistrict)) {
    return {
      status: 'district_mismatch',
      matched: false,
      label: 'District Jurisdiction Mismatch',
      detail: `Authority ${authority.name} does not list district ${location.district}.`,
    };
  }

  if (
    asset?.reportingJurisdictionCode &&
    location.administrativeCode &&
    norm(asset.reportingJurisdictionCode) !== norm(location.administrativeCode)
  ) {
    return {
      status: 'code_mismatch',
      matched: false,
      label: 'Administrative Code Mismatch',
      detail: `Asset code ${asset.reportingJurisdictionCode} differs from location code ${location.administrativeCode}.`,
    };
  }

  return {
    status: 'matched',
    matched: true,
    label: 'Jurisdiction Matched',
    detail: `${authority.name} jurisdiction covers ${location.district}, ${location.state}.`,
  };
}
