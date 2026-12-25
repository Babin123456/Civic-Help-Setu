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

/**
 * Distinct water-supply capital work stages.
 * Sanction, completion, network commissioning, household connection programme,
 * and ward-level service updates are NEVER collapsed into one status.
 */
export const SANCTION_STAGES = Object.freeze([
  'not_sanctioned',
  'administrative_sanction',
  'technical_sanction',
  'contract_awarded',
  'superseded',
  'unavailable',
]);

export const COMPLETION_STAGES = Object.freeze([
  'not_started',
  'in_progress',
  'partially_completed',
  'completion_certificate_issued',
  'withdrawn',
  'unavailable',
]);

export const COMMISSIONING_STAGES = Object.freeze([
  'not_commissioned',
  'trial_run_reported',
  'partial_commissioning_notice',
  'commissioned_notice_issued',
  'withdrawn',
  'unavailable',
]);

export const CONNECTION_STAGES = Object.freeze([
  'not_opened',
  'programme_announced',
  'phase_in_progress',
  'phase_completed_reported',
  'unavailable',
]);

export const WARD_SERVICE_STAGES = Object.freeze([
  'not_reported',
  'intermittent_reported',
  'partial_ward_reported',
  'regular_schedule_reported',
  'unavailable',
]);

export const DOCUMENT_CATEGORIES = Object.freeze([
  'sanction_order',
  'contract_award',
  'completion_certificate',
  'commissioning_notice',
  'connection_programme',
  'ward_service_update',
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
  'outdated_stage',
  'conflicting_notice',
  'uncited_geographic_claim',
  'broken_official_url',
  'transcription_error',
  'redaction_concern',
]);

export const OFFICIAL_GOVERNMENT_DOMAIN_PATTERN = /\.(gov\.in|nic\.in|gov|nic)$/i;

export const SEMVER_PATTERN = /^\d+\.\d+\.\d+$/;
export const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
export const ISO_DATETIME_PATTERN =
  /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2}))?$/;

/**
 * Keys forbidden anywhere in records or exports to protect household and
 * resident privacy (no individual consumer/plot/meter data).
 */
export const FORBIDDEN_PII_KEYS = Object.freeze([
  'residentName',
  'resident_name',
  'householdOwner',
  'household_owner',
  'consumerName',
  'consumer_name',
  'consumerNumber',
  'consumer_number',
  'meterSerialNumber',
  'meter_serial_number',
  'applicantName',
  'applicant_name',
  'complainantName',
  'complainant_name',
  'aadhaar',
  'aadhaarNumber',
  'aadhaar_number',
  'pan',
  'panNumber',
  'pan_number',
  'phone',
  'phoneNumber',
  'phone_number',
  'mobile',
  'mobileNumber',
  'email',
  'emailAddress',
  'houseNumber',
  'house_number',
  'plotNumber',
  'plot_number',
  'exactCoordinates',
  'exact_coordinates',
  'homeAddress',
  'home_address',
  'bankAccount',
  'bank_account',
  'ifsc',
  'ifscCode',
  'password',
  'authToken',
  'sessionToken',
]);

/**
 * Keys forbidden to enforce out-of-scope boundaries: no accreditation,
 * compliance certification, legal decision, automatic government transaction,
 * or unsupported grading/ranking.
 */
export const FORBIDDEN_OUT_OF_SCOPE_KEYS = Object.freeze([
  'accreditationStatus',
  'accreditation_status',
  'complianceCertificate',
  'compliance_certificate',
  'certificationDecision',
  'certification_decision',
  'waterQualityCertification',
  'water_quality_certification',
  'legalDecision',
  'legal_decision',
  'courtOrderDetermination',
  'officialTransactionId',
  'official_transaction_id',
  'automaticTransactionStatus',
  'billingApproval',
  'billing_approval',
  'serviceRating',
  'service_rating',
  'starRating',
  'star_rating',
  'overallScore',
  'overall_score',
  'ranking',
  'complianceScore',
  'compliance_score',
]);

export const ALL_FORBIDDEN_KEYS = Object.freeze([
  ...FORBIDDEN_PII_KEYS,
  ...FORBIDDEN_OUT_OF_SCOPE_KEYS,
]);

const FORBIDDEN_KEY_SET = new Set(ALL_FORBIDDEN_KEYS.map((k) => k.toLowerCase()));

export function isValidSemver(value) {
  return typeof value === 'string' && SEMVER_PATTERN.test(value.trim());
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
  if (typeof value !== 'string' || !ISO_DATE_PATTERN.test(value.trim())) return false;
  const parsed = Date.parse(`${value.trim()}T00:00:00Z`);
  if (Number.isNaN(parsed)) return false;
  return new Date(parsed).toISOString().slice(0, 10) === value.trim();
}

export function isValidIsoDateTime(value) {
  if (typeof value !== 'string' || !ISO_DATETIME_PATTERN.test(value.trim())) return false;
  if (ISO_DATE_PATTERN.test(value.trim())) return isValidIsoDate(value.trim());
  const parsed = Date.parse(value.trim());
  return !Number.isNaN(parsed);
}

export function parseTimestampMs(value) {
  if (typeof value !== 'string' || !value.trim()) return Number.NaN;
  const trimmed = value.trim();
  if (ISO_DATE_PATTERN.test(trimmed)) return Date.parse(`${trimmed}T00:00:00Z`);
  return Date.parse(trimmed);
}

export function isSafeHttpUrl(url) {
  if (typeof url !== 'string' || !url.trim()) return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isOfficialGovernmentUrl(url) {
  if (typeof url !== 'string' || !url.trim()) return false;
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol !== 'https:') return false;
    return OFFICIAL_GOVERNMENT_DOMAIN_PATTERN.test(parsed.hostname);
  } catch {
    return false;
  }
}

export function findForbiddenKeys(value, path = '') {
  const hits = [];
  if (!value || typeof value !== 'object') return hits;
  if (Array.isArray(value)) {
    value.forEach((item, idx) => {
      hits.push(...findForbiddenKeys(item, `${path}[${idx}]`));
    });
    return hits;
  }
  Object.entries(value).forEach(([key, nested]) => {
    const nextPath = path ? `${path}.${key}` : key;
    if (FORBIDDEN_KEY_SET.has(key.toLowerCase())) {
      hits.push(nextPath);
    }
    hits.push(...findForbiddenKeys(nested, nextPath));
  });
  return hits;
}

export function createProvenance(overrides = {}) {
  return {
    sourceName: '',
    sourceUrl: '',
    publishedAt: '',
    retrievedAt: '',
    reviewedAt: '',
    documentVersion: '1.0.0',
    retrievalStatus: 'verified',
    supersededBy: null,
    ...overrides,
  };
}

function normalizeStage(value, allowed, fallback = 'unavailable') {
  if (typeof value !== 'string') return fallback;
  const normalized = value.trim().toLowerCase();
  return allowed.includes(normalized) ? normalized : fallback;
}

function normalizeDataLayer(value) {
  if (value === DATA_LAYERS.OFFICIAL || value === 'official_record') {
    return DATA_LAYERS.OFFICIAL;
  }
  if (value === DATA_LAYERS.PUBLIC_SUBMISSION || value === 'submission') {
    return DATA_LAYERS.PUBLIC_SUBMISSION;
  }
  return DATA_LAYERS.DERIVED;
}

/**
 * Migrates a legacy 0.9.0 record forward to SCHEMA_VERSION (1.0.0).
 * Crucially, collapsed legacy `stage` values NEVER infer household connection
 * availability or ward service updates from physical completion alone.
 */
export function migrateRecordToCurrentVersion(record) {
  if (!record || typeof record !== 'object') {
    throw new Error('Cannot migrate non-object record');
  }
  const incomingVersion = record.schemaVersion || '0.9.0';
  if (incomingVersion === SCHEMA_VERSION) {
    return {
      migrated: false,
      fromVersion: SCHEMA_VERSION,
      toVersion: SCHEMA_VERSION,
      record: structuredClone(record),
    };
  }
  if (!SUPPORTED_LEGACY_VERSIONS.includes(incomingVersion)) {
    throw new Error(`Unsupported schema version: ${incomingVersion}`);
  }

  const clone = structuredClone(record);
  const provenance =
    clone.provenance && typeof clone.provenance === 'object'
      ? { ...createProvenance(), ...clone.provenance }
      : createProvenance({
          sourceName: clone.sourceName || '',
          sourceUrl: clone.sourceUrl || '',
          publishedAt: clone.publishedAt || '',
          retrievedAt: clone.retrievedAt || '',
          reviewedAt: clone.reviewedAt || clone.retrievedAt || '',
          documentVersion: clone.documentVersion || '1.0.0',
          retrievalStatus: clone.retrievalStatus || 'verified',
          supersededBy: clone.supersededBy || null,
        });

  delete clone.sourceName;
  delete clone.sourceUrl;
  delete clone.publishedAt;
  delete clone.retrievedAt;
  delete clone.reviewedAt;
  delete clone.documentVersion;
  delete clone.retrievalStatus;
  delete clone.supersededBy;

  const dataLayer = normalizeDataLayer(clone.dataLayer || clone.layer);
  delete clone.layer;

  if (clone.entityType === 'project') {
    const legacyStage = typeof clone.stage === 'string' ? clone.stage.trim().toLowerCase() : '';
    delete clone.stage;

    const inferredCompletion =
      clone.completionStage ||
      (legacyStage === 'completed' ? 'completion_certificate_issued' : 'unavailable');
    const inferredSanction =
      clone.sanctionStage ||
      (legacyStage === 'sanctioned' || legacyStage === 'completed'
        ? 'administrative_sanction'
        : 'unavailable');

    // Never infer commissioning, household connections, or ward service from completion.
    clone.sanctionStage = normalizeStage(inferredSanction, SANCTION_STAGES, 'unavailable');
    clone.completionStage = normalizeStage(inferredCompletion, COMPLETION_STAGES, 'unavailable');
    clone.commissioningStage = normalizeStage(
      clone.commissioningStage,
      COMMISSIONING_STAGES,
      'unavailable'
    );
    clone.connectionStage = normalizeStage(
      clone.connectionStage,
      CONNECTION_STAGES,
      'unavailable'
    );
    clone.wardServiceStage = normalizeStage(
      clone.wardServiceStage,
      WARD_SERVICE_STAGES,
      'unavailable'
    );
    clone.logicalSeriesId = clone.logicalSeriesId || clone.id;
    clone.archivedHistory = Array.isArray(clone.archivedHistory) ? clone.archivedHistory : [];
  }

  if (clone.entityType === 'location') {
    clone.geographicBasisDocumentId = clone.geographicBasisDocumentId || null;
    clone.citationRequired = true;
  }

  if (clone.entityType === 'status') {
    clone.isOfficialFinding = false;
    clone.availabilityBasis = clone.availabilityBasis || 'not_disclosed';
    clone.supportingDocumentIds = Array.isArray(clone.supportingDocumentIds)
      ? clone.supportingDocumentIds
      : [];
  }

  return {
    migrated: true,
    fromVersion: incomingVersion,
    toVersion: SCHEMA_VERSION,
    record: {
      ...clone,
      schemaVersion: SCHEMA_VERSION,
      migratedFromVersion: incomingVersion,
      dataLayer,
      provenance,
    },
  };
}

const DIFF_IGNORED_KEYS = new Set(['archivedHistory', 'contentFingerprint']);

function flattenForDiff(obj, prefix = '', target = {}) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    target[prefix] = obj;
    return target;
  }
  Object.keys(obj)
    .sort()
    .forEach((key) => {
      if (DIFF_IGNORED_KEYS.has(key)) return;
      const nextKey = prefix ? `${prefix}.${key}` : key;
      const value = obj[key];
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        flattenForDiff(value, nextKey, target);
      } else {
        target[nextKey] = value;
      }
    });
  return target;
}

/**
 * Computes deterministic field-level differences between two record versions
 * (including nested `provenance.*` fields and distinct water-supply stages).
 */
export function diffRecordVersions(previousRecord, currentRecord) {
  const prevFlat = flattenForDiff(previousRecord || {});
  const currFlat = flattenForDiff(currentRecord || {});
  const keys = Array.from(new Set([...Object.keys(prevFlat), ...Object.keys(currFlat)])).sort();
  const changes = [];
  keys.forEach((field) => {
    const before = prevFlat[field];
    const after = currFlat[field];
    if (JSON.stringify(before) !== JSON.stringify(after)) {
      changes.push({
        field,
        before: before === undefined ? null : before,
        after: after === undefined ? null : after,
      });
    }
  });
  return {
    hasChanges: changes.length > 0,
    previousVersion: previousRecord?.provenance?.documentVersion || null,
    currentVersion: currentRecord?.provenance?.documentVersion || null,
    changes,
  };
}

export const STAGE_LABELS = Object.freeze({
  sanction: Object.freeze({
    not_sanctioned: 'Not sanctioned',
    administrative_sanction: 'Administrative sanction issued',
    technical_sanction: 'Technical sanction issued',
    contract_awarded: 'Work contract awarded',
    superseded: 'Sanction superseded',
    unavailable: 'Unavailable / not disclosed',
  }),
  completion: Object.freeze({
    not_started: 'Work not started',
    in_progress: 'Construction in progress',
    partially_completed: 'Partially completed',
    completion_certificate_issued: 'Completion certificate issued',
    withdrawn: 'Certificate withdrawn',
    unavailable: 'Unavailable / not disclosed',
  }),
  commissioning: Object.freeze({
    not_commissioned: 'Not commissioned',
    trial_run_reported: 'Trial run reported',
    partial_commissioning_notice: 'Partial commissioning notice',
    commissioned_notice_issued: 'Commissioning notice issued',
    withdrawn: 'Commissioning notice withdrawn',
    unavailable: 'Unavailable / not disclosed',
  }),
  connection: Object.freeze({
    not_opened: 'Connection phase not opened',
    programme_announced: 'Programme announced',
    phase_in_progress: 'Connection phase in progress',
    phase_completed_reported: 'Phase reported complete',
    unavailable: 'Unavailable / not disclosed',
  }),
  wardService: Object.freeze({
    not_reported: 'No ward update published',
    intermittent_reported: 'Intermittent supply reported',
    partial_ward_reported: 'Partial ward coverage reported',
    regular_schedule_reported: 'Scheduled supply reported',
    unavailable: 'Unavailable / not disclosed',
  }),
});

export const DOCUMENT_CATEGORY_LABELS = Object.freeze({
  sanction_order: 'Sanction Order',
  contract_award: 'Contract Award',
  completion_certificate: 'Completion Certificate',
  commissioning_notice: 'Commissioning Notice',
  connection_programme: 'Connection Programme',
  ward_service_update: 'Ward Service Update',
  corrigendum: 'Corrigendum',
  withdrawal_notice: 'Withdrawal Notice',
});

export const HEALTH_STATUS_LABELS = Object.freeze({
  missing_provenance: 'Missing Provenance',
  conflicting: 'Conflicting Sources',
  unavailable: 'Unavailable',
  stale: 'Stale (>180 days)',
  review_due_soon: 'Review Due Soon',
  healthy: 'Verified Current',
});

export const DATA_LAYER_LABELS = Object.freeze({
  official: 'Official Record',
  derived: 'Derived Analysis',
  public_submission: 'Public Submission',
});

export const CORRECTION_STATUS_LABELS = Object.freeze({
  queued: 'Queued',
  under_review: 'Under Review',
  needs_evidence: 'Needs Evidence',
  verified_for_draft: 'Verified for Draft',
  rejected: 'Rejected',
});

export const CORRECTION_TYPE_LABELS = Object.freeze({
  missing_document_link: 'Missing official document link',
  outdated_stage: 'Outdated project or connection stage',
  conflicting_notice: 'Conflicting official notices',
  uncited_geographic_claim: 'Uncited ward or geographic claim',
  broken_official_url: 'Broken or unavailable official URL',
  transcription_error: 'Transcription or metadata error',
  redaction_concern: 'Privacy / redaction concern',
});
