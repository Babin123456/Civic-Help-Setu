export const SCHEMA_VERSION = '1.0.0';
export const LEGACY_SCHEMA_VERSION = '0.9.0';
export const SUPPORTED_SCHEMA_VERSIONS = Object.freeze([LEGACY_SCHEMA_VERSION, SCHEMA_VERSION]);

export const ENTITY_TYPES = Object.freeze([
  'authority',
  'service',
  'project',
  'location',
  'document',
  'status',
]);

export const DATA_LAYERS = Object.freeze([
  'official',
  'derived',
  'public_submission',
]);

export const WORK_NOTICE_STAGES = Object.freeze([
  'not_published',
  'planned',
  'active',
  'suspended',
  'completed',
  'unavailable',
]);

export const SERVICE_DIVERSION_STAGES = Object.freeze([
  'none_published',
  'planned_diversion',
  'active_diversion',
  'lifted',
  'unavailable',
]);

export const PASSENGER_INFO_STAGES = Object.freeze([
  'not_published',
  'advisory_issued',
  'updated_notice',
  'restored',
  'unavailable',
]);

export const DOCUMENT_TYPES = Object.freeze([
  'asset_inventory',
  'maintenance_contract',
  'work_notice',
  'service_diversion_notice',
  'passenger_info_update',
  'corrigendum',
  'withdrawal_notice',
]);

export const RETRIEVAL_STATUSES = Object.freeze([
  'available',
  'unavailable',
  'withdrawn',
  'archived',
]);

export const SOURCE_HEALTH_STATES = Object.freeze([
  'healthy',
  'review_due_soon',
  'stale',
  'conflicting',
  'unavailable',
  'missing_provenance',
]);

export const CORRECTION_STATUSES = Object.freeze([
  'submitted',
  'under_review',
  'needs_evidence',
  'verified_for_draft',
  'rejected',
]);

export const CORRECTION_CATEGORIES = Object.freeze([
  'missing_notice',
  'outdated_diversion',
  'broken_source_link',
  'asset_inventory_mismatch',
  'amenity_impact_update',
  'wrong_route_mapping',
  'duplicate_record',
]);

export const ASSET_CATEGORIES = Object.freeze([
  'boarding_bay',
  'passenger_shelter',
  'accessible_ramp',
  'workshop_pit',
  'ev_charging_unit',
  'depot_amenities',
  'fuel_station',
  'signage_display',
]);

export const IMPACT_TYPES = Object.freeze([
  'route_diversion',
  'bay_relocation',
  'shelter_closure',
  'accessibility_impact',
  'amenity_outage',
  'fleet_staging_change',
  'no_passenger_impact',
]);

export const FORBIDDEN_PII_KEYS = Object.freeze([
  'phone',
  'mobile',
  'email',
  'aadhaar',
  'aadhaarNumber',
  'pan',
  'panNumber',
  'passport',
  'driverLicense',
  'drivingLicense',
  'employeeId',
  'staffName',
  'driverName',
  'conductorName',
  'passengerName',
  'complainantName',
  'submitterName',
  'submitterEmail',
  'submitterPhone',
  'contractorOwnerPhone',
  'contractorOwnerEmail',
  'bankAccount',
  'ifsc',
  'homeAddress',
  'dob',
  'dateOfBirth',
  'personalVehicleNumber',
]);

export const FORBIDDEN_OUT_OF_SCOPE_KEYS = Object.freeze([
  'accreditationStatus',
  'accreditationScore',
  'complianceCertification',
  'isCertified',
  'legalDecision',
  'courtRuling',
  'penaltyOrder',
  'automatedTransaction',
  'autoSubmitted',
  'liveOperationalStatus',
  'realTimeBusLocation',
  'liveBusEta',
  'liveArrivalMinutes',
  'liveTelemetryFeed',
  'starRating',
  'safetyRating',
  'depotRank',
  'performanceScore',
  'overallGrade',
]);

export const STAGE_LABELS = Object.freeze({
  not_published: 'Not published',
  planned: 'Planned work',
  active: 'Active work',
  suspended: 'Suspended',
  completed: 'Completed',
  unavailable: 'Unavailable',
  none_published: 'No diversion published',
  planned_diversion: 'Planned diversion',
  active_diversion: 'Active diversion',
  lifted: 'Diversion lifted',
  advisory_issued: 'Advisory issued',
  updated_notice: 'Updated notice',
  restored: 'Normal info restored',
});

export const HEALTH_LABELS = Object.freeze({
  healthy: 'Healthy',
  review_due_soon: 'Review due soon',
  stale: 'Stale (>180 days)',
  conflicting: 'Conflicting sources',
  unavailable: 'Unavailable',
  missing_provenance: 'Missing provenance',
});

export const DATA_LAYER_LABELS = Object.freeze({
  official: 'Official Record',
  derived: 'Derived Analysis',
  public_submission: 'Public Submission',
});

export const DOCUMENT_TYPE_LABELS = Object.freeze({
  asset_inventory: 'Depot Asset Inventory',
  maintenance_contract: 'Maintenance Contract',
  work_notice: 'Work Notice',
  service_diversion_notice: 'Service Diversion Notice',
  passenger_info_update: 'Passenger Info Update',
  corrigendum: 'Corrigendum',
  withdrawal_notice: 'Withdrawal Notice',
});

const SEMVER_RE = /^\d+\.\d+\.\d+$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2}))?$/;

const OFFICIAL_DOMAIN_SUFFIXES = Object.freeze(['.gov.in', '.nic.in']);

export function isValidSemver(value) {
  return typeof value === 'string' && SEMVER_RE.test(value.trim());
}

export function compareSemver(a, b) {
  if (!isValidSemver(a) || !isValidSemver(b)) return 0;
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i += 1) {
    if (pa[i] !== pb[i]) return pa[i] - pb[i];
  }
  return 0;
}

export function isValidIsoDate(value) {
  if (typeof value !== 'string' || !ISO_DATE_RE.test(value.trim())) return false;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed);
}

export function parseTimestamp(value) {
  if (!isValidIsoDate(value)) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function validateOfficialUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return { valid: false, reason: 'URL is missing.' };
  }
  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { valid: false, reason: 'URL is malformed.' };
  }
  if (parsed.protocol !== 'https:') {
    return { valid: false, reason: 'Official source URL must use HTTPS.' };
  }
  if (parsed.username || parsed.password) {
    return { valid: false, reason: 'URL must not contain embedded credentials.' };
  }
  const hostname = parsed.hostname.toLowerCase();
  if (!hostname || /^\d{1,3}(\.\d{1,3}){3}$/.test(hostname)) {
    return { valid: false, reason: 'Official source URL must use a valid domain name.' };
  }
  const allowed = OFFICIAL_DOMAIN_SUFFIXES.some(
    (suffix) => hostname.endsWith(suffix) && hostname.length > suffix.length,
  );
  if (!allowed) {
    return {
      valid: false,
      reason: 'Official source URL must belong to a .gov.in or .nic.in domain.',
    };
  }
  return { valid: true, url: parsed.toString(), hostname };
}

export function isHttpsUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return false;
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'https:' && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

export function hasPassengerImpact(project) {
  if (!project || typeof project !== 'object') return false;
  const routes = Array.isArray(project.affectedRoutes) ? project.affectedRoutes : [];
  if (routes.length > 0) return true;
  if (
    project.serviceDiversionStage === 'planned_diversion' ||
    project.serviceDiversionStage === 'active_diversion'
  ) {
    return true;
  }
  const impacts = Array.isArray(project.impactTypes) ? project.impactTypes : [];
  return impacts.some((item) => item && item !== 'no_passenger_impact');
}

function normalizeLegacyWorkStage(legacyStage) {
  const normalized = String(legacyStage || '').trim().toLowerCase();
  if (normalized === 'planned' || normalized === 'scheduled') return 'planned';
  if (normalized === 'active' || normalized === 'in_progress' || normalized === 'ongoing') {
    return 'active';
  }
  if (normalized === 'suspended' || normalized === 'paused') return 'suspended';
  if (normalized === 'completed' || normalized === 'closed') return 'completed';
  if (normalized === 'unavailable' || normalized === 'missing') return 'unavailable';
  return 'not_published';
}

function cloneDeep(value) {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(cloneDeep);
  const copy = {};
  for (const [k, v] of Object.entries(value)) {
    copy[k] = cloneDeep(v);
  }
  return copy;
}

export function migrateRecordToCurrentVersion(record) {
  if (!record || typeof record !== 'object') {
    throw new Error('Cannot migrate a non-object record.');
  }
  const currentVersion = record.schemaVersion;
  if (currentVersion === SCHEMA_VERSION) {
    return { record: cloneDeep(record), migrated: false };
  }
  if (currentVersion !== LEGACY_SCHEMA_VERSION) {
    throw new Error(`Unsupported schemaVersion for migration: ${String(currentVersion)}`);
  }

  const migrated = cloneDeep(record);
  migrated.schemaVersion = SCHEMA_VERSION;
  migrated.migratedFromVersion = LEGACY_SCHEMA_VERSION;

  if (!migrated.dataLayer && migrated.layer) {
    migrated.dataLayer = migrated.layer;
    delete migrated.layer;
  }
  if (!migrated.dataLayer) {
    migrated.dataLayer = migrated.entityType === 'status' ? 'derived' : 'official';
  }

  if (!migrated.provenance || typeof migrated.provenance !== 'object') {
    migrated.provenance = {
      sourceName: migrated.sourceName || '',
      sourceUrl: migrated.sourceUrl || '',
      publishedAt: migrated.publishedAt || '',
      retrievedAt: migrated.retrievedAt || '',
      reviewedAt: migrated.reviewedAt || migrated.publishedAt || '',
      documentVersion: isValidSemver(migrated.documentVersion)
        ? migrated.documentVersion
        : '1.0.0',
      retrievalStatus: RETRIEVAL_STATUSES.includes(migrated.retrievalStatus)
        ? migrated.retrievalStatus
        : 'available',
      supersededBy: migrated.supersededBy || null,
    };
    delete migrated.sourceName;
    delete migrated.sourceUrl;
    delete migrated.publishedAt;
    delete migrated.retrievedAt;
    delete migrated.reviewedAt;
    delete migrated.documentVersion;
    delete migrated.retrievalStatus;
    delete migrated.supersededBy;
  }

  if (migrated.entityType === 'project') {
    if (!migrated.workNoticeStage) {
      migrated.workNoticeStage = normalizeLegacyWorkStage(migrated.stage || migrated.phase);
    }
    if (!migrated.serviceDiversionStage) {
      // Never infer active diversion from legacy collapsed work phase.
      migrated.serviceDiversionStage = migrated.hasDiversion ? 'unavailable' : 'none_published';
    }
    if (!migrated.passengerInfoStage) {
      migrated.passengerInfoStage = 'not_published';
    }
    delete migrated.stage;
    delete migrated.phase;
    delete migrated.hasDiversion;
    if (!migrated.depotAssetInventory) {
      migrated.depotAssetInventory = {
        assetTag: migrated.assetTag || 'UNSPECIFIED',
        assetCategory: migrated.assetCategory || 'boarding_bay',
        assetSummary: migrated.assetSummary || 'Asset inventory details pending migration review.',
        unitCount: Number.isFinite(migrated.unitCount) ? migrated.unitCount : 0,
      };
    }
    if (!migrated.maintenanceContract) {
      migrated.maintenanceContract = {
        contractRef: migrated.contractRef || 'UNPUBLISHED',
        contractorLabel: migrated.contractorLabel || 'Not listed in legacy record',
        contractScope: migrated.contractScope || 'Maintenance scope pending verification.',
        validFrom: migrated.validFrom || migrated.provenance.publishedAt || '',
        validTo: migrated.validTo || '',
      };
    }
    if (!Array.isArray(migrated.affectedRoutes)) migrated.affectedRoutes = [];
    if (!Array.isArray(migrated.impactTypes)) migrated.impactTypes = ['no_passenger_impact'];
    if (!Array.isArray(migrated.linkedNoticeIds)) migrated.linkedNoticeIds = [];
    if (!Array.isArray(migrated.archivedHistory)) migrated.archivedHistory = [];
    if (!migrated.logicalSeriesId) migrated.logicalSeriesId = migrated.id;
  }

  if (migrated.entityType === 'document') {
    if (!Array.isArray(migrated.archivedHistory)) migrated.archivedHistory = [];
    if (!migrated.logicalSeriesId) migrated.logicalSeriesId = migrated.id;
  }

  if (migrated.entityType === 'status') {
    migrated.dataLayer = 'derived';
    migrated.isOfficialFinding = false;
    if (!Array.isArray(migrated.documentIds)) migrated.documentIds = [];
  }

  return { record: migrated, migrated: true };
}

function flattenForDiff(obj, prefix = '', out = {}) {
  if (obj === null || obj === undefined) {
    out[prefix] = obj;
    return out;
  }
  if (Array.isArray(obj)) {
    out[prefix] = JSON.stringify(obj);
    return out;
  }
  if (typeof obj !== 'object') {
    out[prefix] = obj;
    return out;
  }
  for (const key of Object.keys(obj).sort()) {
    if (key === 'archivedHistory') continue;
    const nextPath = prefix ? `${prefix}.${key}` : key;
    flattenForDiff(obj[key], nextPath, out);
  }
  return out;
}

export function diffRecordVersions(previousRecord, nextRecord) {
  const prevFlat = flattenForDiff(previousRecord || {});
  const nextFlat = flattenForDiff(nextRecord || {});
  const allKeys = Array.from(new Set([...Object.keys(prevFlat), ...Object.keys(nextFlat)])).sort();
  const changes = [];
  for (const field of allKeys) {
    const before = prevFlat[field];
    const after = nextFlat[field];
    if (before !== after) {
      changes.push({
        field,
        before: before === undefined ? null : before,
        after: after === undefined ? null : after,
      });
    }
  }
  return changes;
}

export function createDerivedStatusRecord({
  id,
  projectId,
  workLifecycle,
  diversionSummary,
  passengerImpactSummary,
  documentIds,
  availabilityBasis,
  provenance,
}) {
  return {
    id,
    entityType: 'status',
    schemaVersion: SCHEMA_VERSION,
    dataLayer: 'derived',
    isOfficialFinding: false,
    projectId,
    workLifecycle: WORK_NOTICE_STAGES.includes(workLifecycle) ? workLifecycle : 'unavailable',
    diversionSummary: diversionSummary || 'No active diversion notice linked.',
    passengerImpactSummary: passengerImpactSummary || 'Verify linked official notices before travel.',
    documentIds: Array.isArray(documentIds) ? [...documentIds] : [],
    availabilityBasis: availabilityBasis || 'Derived solely from dated official records linked below.',
    provenance: {
      sourceName: provenance?.sourceName || 'Derived tracker aggregation',
      sourceUrl: provenance?.sourceUrl || '',
      publishedAt: provenance?.publishedAt || '',
      retrievedAt: provenance?.retrievedAt || '',
      reviewedAt: provenance?.reviewedAt || '',
      documentVersion: provenance?.documentVersion || '1.0.0',
      retrievalStatus: provenance?.retrievalStatus || 'available',
      supersededBy: null,
    },
  };
}
