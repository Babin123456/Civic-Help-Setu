export const SCHEMA_VERSION = '1.0.0';
export const SUPPORTED_LEGACY_VERSIONS = Object.freeze(['0.9.0']);

export const DATA_LAYERS = Object.freeze({
  OFFICIAL: 'official',
  DERIVED: 'derived',
  PUBLIC_SUBMISSION: 'public_submission',
});

export const ENTITY_TYPES = Object.freeze([
  'authority',
  'service',
  'project',
  'location',
  'document',
  'status',
]);

export const RETRIEVAL_STATUSES = Object.freeze([
  'verified',
  'archived',
  'unavailable',
  'withdrawn',
  'missing_provenance',
]);

export const HEALTH_STATUSES = Object.freeze({
  MISSING_PROVENANCE: 'missing_provenance',
  CONFLICTING: 'conflicting',
  UNAVAILABLE: 'unavailable',
  STALE: 'stale',
  REVIEW_DUE_SOON: 'review_due_soon',
  HEALTHY: 'healthy',
});

export const STANDARD_STAGES = Object.freeze([
  'not_published',
  'published_charter',
  'superseded_charter',
  'unavailable',
]);

export const INSPECTION_STAGES = Object.freeze([
  'not_scheduled',
  'report_published',
  'findings_disclosed',
  'follow_up_pending',
  'unavailable',
]);

export const COMPLAINT_PROCESS_STAGES = Object.freeze([
  'unavailable',
  'published_channel',
  'escalated_channel_published',
  'under_revision',
]);

export const ACTION_STAGES = Object.freeze([
  'no_action_notice',
  'action_ordered',
  'in_progress_reported',
  'closure_claimed_by_authority',
  'reopened_in_follow_up',
  'unavailable',
]);

export const DOCUMENT_CATEGORIES = Object.freeze([
  'service_charter',
  'inspection_report',
  'complaint_process',
  'corrective_action_update',
  'follow_up_memo',
  'corrigendum',
  'withdrawal_notice',
]);

export const CORRECTION_STATUSES = Object.freeze([
  'queued',
  'under_review',
  'needs_evidence',
  'verified_for_draft',
  'rejected',
]);

export const CORRECTION_TYPES = Object.freeze([
  'missing_document_link',
  'outdated_status',
  'conflicting_notice',
  'broken_official_url',
  'transcription_error',
  'redaction_concern',
]);

export const OFFICIAL_GOVERNMENT_DOMAIN_PATTERN =
  /\.(gov\.in|nic\.in|gov|nic)$/i;

export const SEMVER_PATTERN = /^\d+\.\d+\.\d+$/;
export const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
export const ISO_DATETIME_PATTERN =
  /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2}))?$/;

/**
 * Keys forbidden anywhere in records or exports to protect complainant/resident
 * privacy and prevent unauthorized sensitive data storage.
 */
export const FORBIDDEN_PII_KEYS = Object.freeze([
  'complainantName',
  'complainant_name',
  'complainantPhone',
  'complainant_phone',
  'complainantEmail',
  'complainant_email',
  'complainantAddress',
  'complainant_address',
  'residentName',
  'resident_name',
  'beneficiaryName',
  'beneficiary_name',
  'guardianName',
  'guardian_name',
  'aadhaar',
  'aadhaarNumber',
  'pan',
  'panNumber',
  'passport',
  'voterId',
  'bankAccount',
  'accountNumber',
  'ifsc',
  'ifscCode',
  'phone',
  'mobile',
  'email',
  'personalEmail',
  'personalPhone',
  'homeAddress',
  'dob',
  'dateOfBirth',
  'medicalRecord',
  'diagnosis',
  'biometric',
  'password',
  'token',
  'secret',
  'apiKey',
]);

/**
 * Keys forbidden to guarantee the explorer never emits unsupported facility
 * ratings, accreditation claims, compliance certifications, or legal decisions.
 */
export const FORBIDDEN_CERTIFICATION_KEYS = Object.freeze([
  'rating',
  'starRating',
  'facilityRating',
  'grade',
  'letterGrade',
  'score',
  'facilityScore',
  'complianceScore',
  'trustScore',
  'qualityScore',
  'ranking',
  'rank',
  'accreditationStatus',
  'accredited',
  'certified',
  'complianceCertified',
  'legalDecision',
  'verdict',
  'penaltyImposed',
  'autoSubmitted',
  'governmentTransactionId',
]);

export const FORBIDDEN_KEYS_SET = new Set([
  ...FORBIDDEN_PII_KEYS.map((k) => k.toLowerCase()),
  ...FORBIDDEN_CERTIFICATION_KEYS.map((k) => k.toLowerCase()),
]);

export const REQUIRED_ENTITY_FIELDS = Object.freeze({
  authority: ['id', 'entityType', 'name', 'shortCode', 'jurisdiction', 'authorityType', 'grievanceChannelUrl'],
  service: ['id', 'entityType', 'name', 'category', 'authorityId', 'targetPopulation', 'escalationOffice'],
  project: [
    'id',
    'entityType',
    'logicalSeriesId',
    'title',
    'authorityId',
    'serviceId',
    'locationId',
    'standardStage',
    'inspectionStage',
    'complaintProcessStage',
    'actionStage',
  ],
  location: ['id', 'entityType', 'facilityName', 'facilityCode', 'facilityType', 'district', 'state', 'addressPublic'],
  document: [
    'id',
    'entityType',
    'logicalSeriesId',
    'projectId',
    'authorityId',
    'category',
    'title',
    'referenceNumber',
    'summary',
  ],
  status: [
    'id',
    'entityType',
    'projectId',
    'stageDomain',
    'currentLabel',
    'availabilityBasis',
    'supportingDocumentIds',
    'isOfficialFinding',
  ],
});

export function isOfficialGovernmentUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return false;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return false;
    return OFFICIAL_GOVERNMENT_DOMAIN_PATTERN.test(parsed.hostname);
  } catch {
    return false;
  }
}

export function isValidIsoDate(value) {
  if (typeof value !== 'string' || !ISO_DATE_PATTERN.test(value.trim())) return false;
  const parsed = Date.parse(`${value.trim()}T00:00:00Z`);
  if (!Number.isFinite(parsed)) return false;
  const reconstructed = new Date(parsed).toISOString().slice(0, 10);
  return reconstructed === value.trim();
}

export function isValidIsoDateTime(value) {
  if (typeof value !== 'string' || !ISO_DATETIME_PATTERN.test(value.trim())) return false;
  const trimmed = value.trim();
  if (ISO_DATE_PATTERN.test(trimmed)) return isValidIsoDate(trimmed);
  const parsed = Date.parse(trimmed);
  return Number.isFinite(parsed);
}

export function toTimestampMs(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  const trimmed = value.trim();
  const ms = ISO_DATE_PATTERN.test(trimmed)
    ? Date.parse(`${trimmed}T00:00:00Z`)
    : Date.parse(trimmed);
  return Number.isFinite(ms) ? ms : null;
}

export function findForbiddenKeys(obj, prefix = '') {
  const found = [];
  if (!obj || typeof obj !== 'object') return found;
  if (Array.isArray(obj)) {
    obj.forEach((item, idx) => {
      found.push(...findForbiddenKeys(item, `${prefix}[${idx}]`));
    });
    return found;
  }
  for (const [key, value] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (FORBIDDEN_KEYS_SET.has(key.toLowerCase())) {
      found.push({ key, path, category: FORBIDDEN_PII_KEYS.some((k) => k.toLowerCase() === key.toLowerCase()) ? 'pii' : 'unsupported_certification_or_rating' });
    }
    if (value && typeof value === 'object') {
      found.push(...findForbiddenKeys(value, path));
    }
  }
  return found;
}

/**
 * Forward-migrates legacy v0.9.0 records into canonical v1.0.0 shape.
 * Separates collapsed `status` / `stage` fields into explicit standards,
 * inspection, complaint-process, and corrective-action stages so one stage
 * never implies another.
 */
export function migrateRecordToCurrentVersion(record) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) {
    throw new Error('Cannot migrate non-object record');
  }

  const incomingVersion = record.schemaVersion || record.version || '0.9.0';
  if (incomingVersion === SCHEMA_VERSION && record.provenance && record.dataLayer) {
    return { ...record };
  }

  if (!SUPPORTED_LEGACY_VERSIONS.includes(incomingVersion) && incomingVersion !== SCHEMA_VERSION) {
    throw new Error(`Unsupported schemaVersion "${incomingVersion}". Supported: ${[...SUPPORTED_LEGACY_VERSIONS, SCHEMA_VERSION].join(', ')}`);
  }

  const layerRaw = record.dataLayer || record.layer || DATA_LAYERS.OFFICIAL;
  const dataLayer =
    layerRaw === 'public' || layerRaw === 'community' || layerRaw === 'submission'
      ? DATA_LAYERS.PUBLIC_SUBMISSION
      : Object.values(DATA_LAYERS).includes(layerRaw)
        ? layerRaw
        : DATA_LAYERS.OFFICIAL;

  const provenance = record.provenance && typeof record.provenance === 'object'
    ? {
        sourceName: record.provenance.sourceName || record.sourceName || 'Unspecified source',
        sourceUrl: record.provenance.sourceUrl || record.sourceUrl || '',
        publishedAt: record.provenance.publishedAt || record.publishedAt || '',
        retrievedAt: record.provenance.retrievedAt || record.retrievedAt || '',
        reviewedAt: record.provenance.reviewedAt || record.reviewedAt || '',
        documentVersion: record.provenance.documentVersion || record.documentVersion || '1.0.0',
        retrievalStatus: record.provenance.retrievalStatus || record.retrievalStatus || 'verified',
        supersededBy: record.provenance.supersededBy || record.supersededBy || null,
      }
    : {
        sourceName: record.sourceName || 'Unspecified source',
        sourceUrl: record.sourceUrl || '',
        publishedAt: record.publishedAt || '',
        retrievedAt: record.retrievedAt || '',
        reviewedAt: record.reviewedAt || '',
        documentVersion: record.documentVersion || '1.0.0',
        retrievalStatus: record.retrievalStatus || 'verified',
        supersededBy: record.supersededBy || null,
      };

  const migrated = {
    ...record,
    schemaVersion: SCHEMA_VERSION,
    dataLayer,
    provenance,
  };

  if (incomingVersion !== SCHEMA_VERSION) {
    migrated.migratedFromVersion = incomingVersion;
  }

  if (record.entityType === 'project') {
    const legacyStage = typeof record.stage === 'string' ? record.stage : '';
    migrated.logicalSeriesId = record.logicalSeriesId || record.id;
    migrated.standardStage =
      record.standardStage ||
      (legacyStage.includes('charter') ? 'published_charter' : 'unavailable');
    migrated.inspectionStage =
      record.inspectionStage ||
      (legacyStage.includes('inspect') ? 'report_published' : 'unavailable');
    migrated.complaintProcessStage =
      record.complaintProcessStage ||
      (legacyStage.includes('complaint') ? 'published_channel' : 'unavailable');
    migrated.actionStage =
      record.actionStage ||
      (legacyStage.includes('action') ? 'in_progress_reported' : 'unavailable');
    delete migrated.stage;
  }

  if (record.entityType === 'document') {
    migrated.logicalSeriesId = record.logicalSeriesId || record.id;
    migrated.referenceNumber = record.referenceNumber || record.refNo || 'UNSPECIFIED-REF';
    delete migrated.refNo;
  }

  if (record.entityType === 'status') {
    migrated.isOfficialFinding = false;
    migrated.supportingDocumentIds = Array.isArray(record.supportingDocumentIds)
      ? record.supportingDocumentIds
      : [];
  }

  delete migrated.layer;
  delete migrated.version;
  delete migrated.sourceName;
  delete migrated.sourceUrl;
  delete migrated.publishedAt;
  delete migrated.retrievedAt;
  delete migrated.reviewedAt;
  delete migrated.documentVersion;
  delete migrated.retrievalStatus;
  delete migrated.supersededBy;

  return migrated;
}

function flattenForDiff(obj, prefix = '', out = {}) {
  if (!obj || typeof obj !== 'object') {
    out[prefix] = obj;
    return out;
  }
  if (Array.isArray(obj)) {
    out[prefix] = JSON.stringify(obj);
    return out;
  }
  for (const [key, value] of Object.entries(obj)) {
    if (key === 'archivedHistory') continue;
    const path = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      flattenForDiff(value, path, out);
    } else if (Array.isArray(value)) {
      out[path] = JSON.stringify(value);
    } else {
      out[path] = value;
    }
  }
  return out;
}

/**
 * Computes deterministic field-level changes between two revisions of a record.
 */
export function diffRecordVersions(previousRecord, currentRecord) {
  const prevFlat = flattenForDiff(previousRecord || {});
  const currFlat = flattenForDiff(currentRecord || {});
  const allKeys = Array.from(new Set([...Object.keys(prevFlat), ...Object.keys(currFlat)])).sort();
  const changes = [];
  for (const field of allKeys) {
    const before = prevFlat[field];
    const after = currFlat[field];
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

export function compareSemver(a, b) {
  if (!SEMVER_PATTERN.test(a || '') || !SEMVER_PATTERN.test(b || '')) return 0;
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i += 1) {
    if (pa[i] !== pb[i]) return pa[i] - pb[i];
  }
  return 0;
}
