/**
 * Normalized data models for Public State Municipal Solid Waste (MSW)
 * Processing Contract Performance Disclosure Explorer (#5635).
 *
 * Design guarantees:
 * - Normalized entity collections: authorities, locations, assets (facilities/programmes),
 *   contracts, documents, reportingPeriods, performanceDisclosures, inspectionFindings,
 *   correctiveNotices, communityObservations, editorialReviews.
 * - Provenance separation: every material record carries provenance ('official' | 'derived' | 'community'),
 *   sourceUrl (where official), retrievedAt, lastVerifiedDate, and checksum metadata.
 * - Quantities ALWAYS retain numeric value (or null when missing), explicit unit, and reportingPeriodId.
 * - No unsupported performance verdicts (no pass/fail/compliant/non-compliant/certified/penalty verdict fields).
 */

export const SCHEMA_VERSION = '1.0.0';

export const PROVENANCE = Object.freeze({
  OFFICIAL: 'official',
  DERIVED: 'derived',
  COMMUNITY: 'community',
});

export const PROVENANCE_LABELS = Object.freeze({
  official: 'Official Record',
  derived: 'Derived Comparison',
  community: 'Community-Submitted',
});

export const FRESHNESS_STATUS = Object.freeze({
  CURRENT: 'current',
  STALE: 'stale',
  MISSING: 'missing',
  CONFLICTING: 'conflicting',
  UNVERIFIED: 'unverified',
});

export const FRESHNESS_LABELS = Object.freeze({
  current: 'Current',
  stale: 'Stale',
  missing: 'Missing',
  conflicting: 'Conflicting',
  unverified: 'Unverified',
});

export const FACILITY_TYPES = Object.freeze({
  COMPOSTING: 'composting',
  MRF: 'mrf',
  BIOMETHANATION: 'biomethanation',
  WTE: 'waste_to_energy',
  RDF: 'rdf',
  CD_WASTE: 'cd_waste',
  SANITARY_LANDFILL: 'sanitary_landfill',
  INTEGRATED: 'integrated_processing',
});

export const FACILITY_TYPE_LABELS = Object.freeze({
  composting: 'Aerobic Composting Plant',
  mrf: 'Material Recovery Facility (MRF)',
  biomethanation: 'Bio-Methanation / CBG Plant',
  waste_to_energy: 'Waste-to-Energy (WtE) Plant',
  rdf: 'Refuse Derived Fuel (RDF) Unit',
  cd_waste: 'C&D Waste Recycling Unit',
  sanitary_landfill: 'Engineered Sanitary Landfill',
  integrated_processing: 'Integrated MSW Processing Park',
});

export const DOCUMENT_TYPES = Object.freeze({
  CONTRACT_EXTRACT: 'contract_extract',
  ADDENDUM: 'contract_addendum',
  MONTHLY_DISCLOSURE: 'monthly_disclosure',
  INSPECTION_REPORT: 'inspection_report',
  CORRECTIVE_NOTICE: 'corrective_notice',
  CLOSURE_FILING: 'closure_filing',
  DERIVED_SUMMARY: 'derived_summary',
  COMMUNITY_REPORT: 'community_report',
});

export const DOCUMENT_TYPE_LABELS = Object.freeze({
  contract_extract: 'Contract / Scope Extract',
  contract_addendum: 'Contract Addendum',
  monthly_disclosure: 'Monthly Performance Disclosure',
  inspection_report: 'Inspection Finding Report',
  corrective_notice: 'Corrective / Show-Cause Notice',
  closure_filing: 'Reported Remediation Filing',
  derived_summary: 'Derived Reconciliation Note',
  community_report: 'Community Observation Record',
});

export const ALLOWED_UNITS = Object.freeze([
  'TPD',
  'MT/month',
  'MT',
  '%',
  'kWh/MT',
  'days',
  'MW',
  'm3/day',
  'mg/L',
]);

export const FORBIDDEN_VERDICT_KEYS = Object.freeze([
  'verdict',
  'complianceVerdict',
  'complianceStatus',
  'isCompliant',
  'passed',
  'failed',
  'certificationStatus',
  'certified',
  'legalEntitlement',
  'penaltyOwed',
  'rating',
  'grade',
  'performanceScore',
]);

export const PROHIBITED_VERDICT_PATTERNS = Object.freeze([
  /\b(officially\s+compliant|fully\s+compliant|non-compliant|legally\s+liable)\b/i,
  /\b(certified\s+safe|certified\s+compliant|government\s+certified)\b/i,
  /\b(breach\s+proven|fraud\s+confirmed|guilty\s+of|penalty\s+owed)\b/i,
  /\b(verdict\s*:\s*(pass|fail)|performance\s+score\s*:\s*\d+)/i,
]);

export function hasUnsupportedVerdictText(text) {
  if (typeof text !== 'string' || text.trim() === '') return false;
  return PROHIBITED_VERDICT_PATTERNS.some((pattern) => pattern.test(text));
}

export function findForbiddenVerdictKeys(obj) {
  if (!obj || typeof obj !== 'object') return [];
  const forbiddenSet = new Set(FORBIDDEN_VERDICT_KEYS);
  const found = [];
  for (const key of Object.keys(obj)) {
    if (forbiddenSet.has(key)) {
      found.push(key);
    }
  }
  return found;
}

export function isValidIsoDate(value) {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2}))?$/.test(trimmed)) {
    return false;
  }
  const time = Date.parse(trimmed);
  return Number.isFinite(time);
}

export function isSafeHttpsUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isValidReportingPeriodId(value) {
  return typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

export function daysBetweenIsoDates(fromIso, toIso) {
  const start = Date.parse(fromIso);
  const end = Date.parse(toIso);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  return Math.floor((end - start) / (1000 * 60 * 60 * 24));
}

/**
 * Pure-JS fallback for creating a normalized quantity object.
 * Value may be null when a reported figure is missing; unit and metric are always preserved.
 */
export function createQuantity({ value, unit, metric, basis = 'reported', reportingPeriodId = null }) {
  if (typeof metric !== 'string' || !metric.trim()) {
    throw new Error('Quantity requires a non-empty metric label.');
  }
  if (!ALLOWED_UNITS.includes(unit)) {
    throw new Error(`Unsupported quantity unit: "${unit}". Allowed: ${ALLOWED_UNITS.join(', ')}`);
  }
  if (value !== null && (typeof value !== 'number' || !Number.isFinite(value))) {
    throw new Error(`Quantity value for "${metric}" must be a finite number or null.`);
  }
  if (reportingPeriodId !== null && !isValidReportingPeriodId(reportingPeriodId)) {
    throw new Error(`Invalid reportingPeriodId "${reportingPeriodId}". Expected YYYY-MM.`);
  }
  return Object.freeze({
    value,
    unit,
    metric: metric.trim(),
    basis,
    reportingPeriodId,
  });
}

export function formatQuantity(quantity) {
  if (!quantity) return 'Not available';
  if (quantity.value === null || quantity.value === undefined) {
    return `Missing (${quantity.unit})`;
  }
  const formattedValue = Number.isInteger(quantity.value)
    ? quantity.value.toLocaleString('en-IN')
    : quantity.value.toLocaleString('en-IN', { maximumFractionDigits: 2 });
  return `${formattedValue} ${quantity.unit}`;
}

export function normalizeJurisdictionPart(value) {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function buildJurisdictionKey({ stateCode, state, district, ulbCode, zone = '', ward = '' }) {
  const s = normalizeJurisdictionPart(stateCode || state);
  const d = normalizeJurisdictionPart(district);
  const u = normalizeJurisdictionPart(ulbCode);
  const z = normalizeJurisdictionPart(zone);
  const w = normalizeJurisdictionPart(ward);
  return [s, d, u, z, w].filter(Boolean).join('/');
}

/**
 * Normalizes a location record with deterministic jurisdiction matching keys.
 */
export function normalizeLocation(location) {
  const stateCode = String(location.stateCode || '').trim().toUpperCase();
  const state = String(location.state || '').trim();
  const district = String(location.district || '').trim();
  const ulbCode = String(location.ulbCode || '').trim().toUpperCase();
  const ulbName = String(location.ulbName || '').trim();
  const zone = String(location.zone || '').trim();
  const wards = Array.isArray(location.wards)
    ? location.wards.map((w) => String(w).trim()).filter(Boolean)
    : [];
  return {
    id: String(location.id || '').trim(),
    stateCode,
    state,
    district,
    ulbCode,
    ulbName,
    zone,
    wards,
    locality: String(location.locality || '').trim(),
    jurisdictionKey: buildJurisdictionKey({ stateCode, state, district, ulbCode, zone }),
  };
}

/**
 * Matches a location against a jurisdiction filter object.
 * Supports exact/normalized state, stateCode, district, ulbCode, zone, or ward matching.
 */
export function matchJurisdiction(location, query = {}) {
  if (!location) return false;
  if (query.state) {
    const qState = normalizeJurisdictionPart(query.state);
    const lState = normalizeJurisdictionPart(location.state);
    const lCode = normalizeJurisdictionPart(location.stateCode);
    if (qState !== lState && qState !== lCode) return false;
  }
  if (query.district) {
    const qDist = normalizeJurisdictionPart(query.district);
    if (qDist !== normalizeJurisdictionPart(location.district)) return false;
  }
  if (query.ulbCode) {
    const qUlb = normalizeJurisdictionPart(query.ulbCode);
    if (
      qUlb !== normalizeJurisdictionPart(location.ulbCode) &&
      qUlb !== normalizeJurisdictionPart(location.ulbName)
    ) {
      return false;
    }
  }
  if (query.zone) {
    const qZone = normalizeJurisdictionPart(query.zone);
    if (!normalizeJurisdictionPart(location.zone).includes(qZone)) return false;
  }
  if (query.ward) {
    const qWard = normalizeJurisdictionPart(query.ward);
    const wards = Array.isArray(location.wards) ? location.wards : [];
    const matched = wards.some((w) => {
      const n = normalizeJurisdictionPart(w);
      return n === qWard || n === `ward-${qWard}` || `ward-${n}` === qWard;
    });
    if (!matched) return false;
  }
  return true;
}

/**
 * Determines record freshness from lastVerifiedDate, referenceDate, staleAfterDays, and flags.
 */
export function computeFreshnessStatus({
  hasValue = true,
  hasConflict = false,
  isVerified = true,
  lastVerifiedDate = null,
  referenceDate = '2026-12-25',
  staleAfterDays = 45,
}) {
  if (!hasValue) return FRESHNESS_STATUS.MISSING;
  if (hasConflict) return FRESHNESS_STATUS.CONFLICTING;
  if (!isVerified || !lastVerifiedDate || !isValidIsoDate(lastVerifiedDate)) {
    return FRESHNESS_STATUS.UNVERIFIED;
  }
  const ageDays = daysBetweenIsoDates(lastVerifiedDate, referenceDate);
  if (ageDays === null) return FRESHNESS_STATUS.UNVERIFIED;
  if (ageDays > staleAfterDays) return FRESHNESS_STATUS.STALE;
  return FRESHNESS_STATUS.CURRENT;
}

export function createNormalizedDataset(raw = {}) {
  return {
    schemaVersion: SCHEMA_VERSION,
    asOfDate: raw.asOfDate || '2026-12-25',
    authorities: Array.isArray(raw.authorities) ? raw.authorities : [],
    locations: Array.isArray(raw.locations) ? raw.locations.map(normalizeLocation) : [],
    assets: Array.isArray(raw.assets) ? raw.assets : [],
    contracts: Array.isArray(raw.contracts) ? raw.contracts : [],
    documents: Array.isArray(raw.documents) ? raw.documents : [],
    reportingPeriods: Array.isArray(raw.reportingPeriods) ? raw.reportingPeriods : [],
    performanceDisclosures: Array.isArray(raw.performanceDisclosures)
      ? raw.performanceDisclosures
      : [],
    inspectionFindings: Array.isArray(raw.inspectionFindings) ? raw.inspectionFindings : [],
    correctiveNotices: Array.isArray(raw.correctiveNotices) ? raw.correctiveNotices : [],
    communityObservations: Array.isArray(raw.communityObservations)
      ? raw.communityObservations
      : [],
    editorialReviews: Array.isArray(raw.editorialReviews) ? raw.editorialReviews : [],
    correctionRequests: Array.isArray(raw.correctionRequests) ? raw.correctionRequests : [],
  };
}

export function indexById(records = []) {
  const map = new Map();
  for (const record of records) {
    if (record && typeof record.id === 'string' && record.id) {
      map.set(record.id, record);
    }
  }
  return map;
}
