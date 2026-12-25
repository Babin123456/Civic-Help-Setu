/**
 * Versioned public-record schemas for the Public State Public University
 * Affiliation Renewal and Course Approval History Explorer (#5638).
 *
 * Non-accreditation guarantee:
 * This module models published official university affiliation orders,
 * statutory regulator approvals (where applicable), renewal periods, and
 * official correction notices. It does NOT accredit institutions, certify
 * compliance, issue legal decisions, or initiate government transactions.
 */

export const CURRENT_SCHEMA_VERSION = '1.0.0';
export const LEGACY_SCHEMA_VERSION = '0.9.0';
export const SUPPORTED_SCHEMA_VERSIONS = Object.freeze([
  LEGACY_SCHEMA_VERSION,
  CURRENT_SCHEMA_VERSION,
]);

export const ENTITY_TYPES = Object.freeze([
  'authority',
  'service',
  'project',
  'location',
  'document',
  'status',
]);

export const DATA_LAYERS = Object.freeze({
  OFFICIAL: 'official',
  DERIVED: 'derived',
  PUBLIC_SUBMISSION: 'public_submission',
});

export const DATA_LAYER_LIST = Object.freeze(Object.values(DATA_LAYERS));

export const AFFILIATION_STAGES = Object.freeze([
  'active',
  'renewed',
  'provisional',
  'conditional',
  'amended',
  'lapsed',
  'withdrawn',
  'unavailable',
]);

export const REGULATOR_APPROVAL_STAGES = Object.freeze([
  'not_applicable',
  'approved',
  'extended',
  'conditional',
  'suspended',
  'withdrawn',
  'pending_disclosure',
  'unavailable',
]);

export const CORRECTION_NOTICE_STAGES = Object.freeze([
  'none',
  'corrigendum_issued',
  'intake_amended',
  'withdrawal_notice',
  'superseded',
]);

export const RETRIEVAL_STATUSES = Object.freeze([
  'current',
  'archived',
  'unavailable',
  'withdrawn',
]);

export const DOCUMENT_TYPES = Object.freeze([
  'affiliation_order',
  'renewal_notification',
  'regulator_eoa',
  'regulator_recognition',
  'intake_amendment',
  'corrigendum_notice',
  'withdrawal_order',
  'archived_order',
]);

export const HEALTH_STATUSES = Object.freeze([
  'healthy',
  'review_due_soon',
  'stale',
  'unavailable',
  'conflicting',
  'missing_provenance',
]);

export const OFFICIAL_HOST_SUFFIXES = Object.freeze([
  '.gov.in',
  '.nic.in',
  '.ac.in',
  '.edu.in',
]);

export const OFFICIAL_REGULATOR_HOSTS = Object.freeze([
  'aicte-india.org',
  'www.aicte-india.org',
  'annauniv.edu',
  'www.annauniv.edu',
]);

/**
 * Keys forbidden across all stored and exported records to prevent PII leakage.
 */
export const FORBIDDEN_PII_KEYS = Object.freeze([
  'email',
  'submitterEmail',
  'contactEmail',
  'phone',
  'mobile',
  'telephone',
  'whatsapp',
  'aadhaar',
  'aadhar',
  'pan',
  'ifsc',
  'rollNumber',
  'enrollmentNumber',
  'studentId',
  'studentName',
  'applicantName',
  'facultyName',
  'complainantName',
  'submitterName',
  'whistleblowerName',
  'homeAddress',
  'privateContact',
  'personalToken',
  'authToken',
]);

/**
 * Keys forbidden to enforce the non-accreditation / non-decision boundary.
 */
export const FORBIDDEN_NON_CERTIFICATION_KEYS = Object.freeze([
  'isAccredited',
  'accreditationDecision',
  'accreditationAwarded',
  'naacGradeAwarded',
  'starRating',
  'rankingScore',
  'institutionScore',
  'complianceCertified',
  'legalDecision',
  'officialRuling',
  'autoRenewed',
  'autoApproved',
  'guaranteeStatus',
]);

export const FORBIDDEN_KEYS_SET = new Set([
  ...FORBIDDEN_PII_KEYS,
  ...FORBIDDEN_NON_CERTIFICATION_KEYS,
]);

export const SEMVER_REGEX = /^\d+\.\d+\.\d+$/;
export const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
export const ISO_TIMESTAMP_REGEX = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2}))?$/;

/**
 * Checks if a string is a valid calendar ISO date (YYYY-MM-DD) or ISO timestamp.
 */
export function isValidIsoDate(value, { allowDateOnly = true } = {}) {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  const pattern = allowDateOnly ? ISO_TIMESTAMP_REGEX : /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;
  if (!pattern.test(trimmed)) return false;

  const datePart = trimmed.slice(0, 10);
  if (!ISO_DATE_REGEX.test(datePart)) return false;
  const [y, m, d] = datePart.split('-').map(Number);
  const check = new Date(Date.UTC(y, m - 1, d));
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() !== m - 1 ||
    check.getUTCDate() !== d
  ) {
    return false;
  }

  return !Number.isNaN(Date.parse(trimmed));
}

export function isValidSemver(value) {
  return typeof value === 'string' && SEMVER_REGEX.test(value.trim());
}

/**
 * Validates that an official link uses HTTPS, carries no credentials,
 * and belongs to an approved public government, state university, or
 * statutory regulator domain.
 */
export function isOfficialPortalUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return false;
  let parsed;
  try {
    parsed = new URL(value.trim());
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;
  if (parsed.username || parsed.password) return false;
  const host = parsed.hostname.toLowerCase();
  if (!host || host === 'localhost' || /^(\d{1,3}\.){3}\d{1,3}$/.test(host)) {
    return false;
  }
  if (OFFICIAL_REGULATOR_HOSTS.includes(host)) return true;
  return OFFICIAL_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix) && host.length > suffix.length);
}

/**
 * Validates provenance metadata attached to every versioned record.
 */
export function validateProvenance(provenance, { requireOfficialHost = true } = {}) {
  const errors = [];
  if (!provenance || typeof provenance !== 'object') {
    return ['provenance object is required'];
  }
  if (!provenance.sourceName || typeof provenance.sourceName !== 'string') {
    errors.push('provenance.sourceName is required');
  }
  if (!provenance.sourceUrl || typeof provenance.sourceUrl !== 'string') {
    errors.push('provenance.sourceUrl is required');
  } else if (requireOfficialHost && !isOfficialPortalUrl(provenance.sourceUrl)) {
    errors.push(
      'provenance.sourceUrl must be an HTTPS official portal (.gov.in, .nic.in, .ac.in, .edu.in, or verified regulator host)'
    );
  }
  if (!isValidIsoDate(provenance.publishedAt)) {
    errors.push('provenance.publishedAt must be a valid ISO-8601 date or timestamp');
  }
  if (!isValidIsoDate(provenance.retrievedAt)) {
    errors.push('provenance.retrievedAt must be a valid ISO-8601 date or timestamp');
  }
  if (isValidIsoDate(provenance.publishedAt) && isValidIsoDate(provenance.retrievedAt)) {
    if (Date.parse(provenance.retrievedAt) < Date.parse(provenance.publishedAt)) {
      errors.push('provenance.retrievedAt cannot be earlier than provenance.publishedAt');
    }
  }
  if (!isValidIsoDate(provenance.reviewedAt)) {
    errors.push('provenance.reviewedAt must be a valid ISO-8601 date or timestamp');
  }
  if (!isValidSemver(provenance.documentVersion)) {
    errors.push('provenance.documentVersion must follow semantic versioning (x.y.z)');
  }
  if (!RETRIEVAL_STATUSES.includes(provenance.retrievalStatus)) {
    errors.push(`provenance.retrievalStatus must be one of: ${RETRIEVAL_STATUSES.join(', ')}`);
  }
  if (
    provenance.supersededBy !== null &&
    provenance.supersededBy !== undefined &&
    typeof provenance.supersededBy !== 'string'
  ) {
    errors.push('provenance.supersededBy must be a string ID or null');
  }
  return errors;
}

/**
 * Recursively collects forbidden PII or non-certification keys anywhere in an object.
 */
export function findForbiddenKeys(value, path = '') {
  const hits = [];
  if (!value || typeof value !== 'object') return hits;
  if (Array.isArray(value)) {
    value.forEach((item, index) => {
      hits.push(...findForbiddenKeys(item, `${path}[${index}]`));
    });
    return hits;
  }
  Object.keys(value).forEach((key) => {
    const nextPath = path ? `${path}.${key}` : key;
    if (FORBIDDEN_KEYS_SET.has(key)) {
      hits.push(nextPath);
    }
    hits.push(...findForbiddenKeys(value[key], nextPath));
  });
  return hits;
}

/**
 * Required fields definition by entity type for schema v1.0.0.
 */
export const REQUIRED_ENTITY_FIELDS = Object.freeze({
  authority: ['id', 'entityType', 'schemaVersion', 'dataLayer', 'name', 'authorityType', 'state', 'portalUrl', 'verificationUrl'],
  service: ['id', 'entityType', 'schemaVersion', 'dataLayer', 'name', 'programLevel', 'authorityId', 'regulatorRequired'],
  project: [
    'id',
    'entityType',
    'schemaVersion',
    'dataLayer',
    'logicalSeriesId',
    'title',
    'courseName',
    'academicYear',
    'authorityId',
    'serviceId',
    'locationId',
    'affiliationStage',
    'regulatorApprovalStage',
    'correctionNoticeStage',
    'effectiveFrom',
    'effectiveUntil',
    'renewalDueDate',
  ],
  location: ['id', 'entityType', 'schemaVersion', 'dataLayer', 'institutionName', 'publicCode', 'district', 'state', 'publicAddress'],
  document: [
    'id',
    'entityType',
    'schemaVersion',
    'dataLayer',
    'logicalSeriesId',
    'projectId',
    'authorityId',
    'documentType',
    'title',
    'orderNumber',
    'effectiveFrom',
    'effectiveUntil',
  ],
  status: [
    'id',
    'entityType',
    'schemaVersion',
    'dataLayer',
    'projectId',
    'authorityId',
    'effectiveFrom',
    'effectiveUntil',
    'documentIds',
    'availabilityBasis',
    'isOfficialFinding',
  ],
});

/**
 * Validates any v1.0.0 entity record against its schema contract.
 */
export function validateEntityRecord(record) {
  const errors = [];
  if (!record || typeof record !== 'object' || Array.isArray(record)) {
    return { valid: false, errors: ['Record must be a non-null plain object'] };
  }

  const forbidden = findForbiddenKeys(record);
  if (forbidden.length > 0) {
    errors.push(`Forbidden keys detected: ${forbidden.join(', ')}`);
  }

  if (!ENTITY_TYPES.includes(record.entityType)) {
    errors.push(`entityType must be one of: ${ENTITY_TYPES.join(', ')}`);
    return { valid: false, errors };
  }

  if (record.schemaVersion !== CURRENT_SCHEMA_VERSION) {
    errors.push(
      `schemaVersion must be ${CURRENT_SCHEMA_VERSION} (received ${String(record.schemaVersion || 'missing')})`
    );
  }

  if (!DATA_LAYER_LIST.includes(record.dataLayer)) {
    errors.push(`dataLayer must be one of: ${DATA_LAYER_LIST.join(', ')}`);
  }

  const requiredFields = REQUIRED_ENTITY_FIELDS[record.entityType] || [];
  requiredFields.forEach((field) => {
    const val = record[field];
    if (val === undefined || val === null || val === '') {
      errors.push(`Missing required field: ${field}`);
    }
  });

  if (record.entityType === 'authority') {
    if (record.portalUrl && !isOfficialPortalUrl(record.portalUrl)) {
      errors.push('authority.portalUrl must be an HTTPS official portal URL');
    }
    if (record.verificationUrl && !isOfficialPortalUrl(record.verificationUrl)) {
      errors.push('authority.verificationUrl must be an HTTPS official portal URL');
    }
  }

  if (record.entityType === 'project') {
    if (!AFFILIATION_STAGES.includes(record.affiliationStage)) {
      errors.push(`affiliationStage must be one of: ${AFFILIATION_STAGES.join(', ')}`);
    }
    if (!REGULATOR_APPROVAL_STAGES.includes(record.regulatorApprovalStage)) {
      errors.push(`regulatorApprovalStage must be one of: ${REGULATOR_APPROVAL_STAGES.join(', ')}`);
    }
    if (!CORRECTION_NOTICE_STAGES.includes(record.correctionNoticeStage)) {
      errors.push(`correctionNoticeStage must be one of: ${CORRECTION_NOTICE_STAGES.join(', ')}`);
    }
    if (!isValidIsoDate(record.effectiveFrom) || !isValidIsoDate(record.effectiveUntil)) {
      errors.push('project effectiveFrom and effectiveUntil must be valid ISO dates');
    } else if (Date.parse(record.effectiveUntil) < Date.parse(record.effectiveFrom)) {
      errors.push('project effectiveUntil cannot precede effectiveFrom');
    }
    if (!isValidIsoDate(record.renewalDueDate)) {
      errors.push('project renewalDueDate must be a valid ISO date');
    }
    if (
      record.intakeApproved !== undefined &&
      record.intakeApproved !== null &&
      (typeof record.intakeApproved !== 'number' || !Number.isInteger(record.intakeApproved) || record.intakeApproved < 0)
    ) {
      errors.push('project intakeApproved must be a non-negative integer or null');
    }
    if (record.archivedHistory !== undefined && !Array.isArray(record.archivedHistory)) {
      errors.push('project archivedHistory must be an array');
    }
  }

  if (record.entityType === 'document') {
    if (!DOCUMENT_TYPES.includes(record.documentType)) {
      errors.push(`documentType must be one of: ${DOCUMENT_TYPES.join(', ')}`);
    }
    if (!isValidIsoDate(record.effectiveFrom) || !isValidIsoDate(record.effectiveUntil)) {
      errors.push('document effectiveFrom and effectiveUntil must be valid ISO dates');
    } else if (Date.parse(record.effectiveUntil) < Date.parse(record.effectiveFrom)) {
      errors.push('document effectiveUntil cannot precede effectiveFrom');
    }
    if (
      record.reportedAffiliationStage !== undefined &&
      record.reportedAffiliationStage !== null &&
      !AFFILIATION_STAGES.includes(record.reportedAffiliationStage)
    ) {
      errors.push(`reportedAffiliationStage must be one of: ${AFFILIATION_STAGES.join(', ')}`);
    }
    if (
      record.reportedRegulatorStage !== undefined &&
      record.reportedRegulatorStage !== null &&
      !REGULATOR_APPROVAL_STAGES.includes(record.reportedRegulatorStage)
    ) {
      errors.push(`reportedRegulatorStage must be one of: ${REGULATOR_APPROVAL_STAGES.join(', ')}`);
    }
  }

  if (record.entityType === 'status') {
    if (record.dataLayer !== DATA_LAYERS.DERIVED) {
      errors.push('status records must declare dataLayer: "derived"');
    }
    if (record.isOfficialFinding !== false) {
      errors.push('status records must declare isOfficialFinding: false');
    }
    if (!Array.isArray(record.documentIds)) {
      errors.push('status.documentIds must be an array');
    }
    if (!isValidIsoDate(record.effectiveFrom) || !isValidIsoDate(record.effectiveUntil)) {
      errors.push('status effectiveFrom and effectiveUntil must be valid ISO dates');
    } else if (Date.parse(record.effectiveUntil) < Date.parse(record.effectiveFrom)) {
      errors.push('status effectiveUntil cannot precede effectiveFrom');
    }
  }

  const requireOfficialHost = record.dataLayer === DATA_LAYERS.OFFICIAL;
  errors.push(...validateProvenance(record.provenance, { requireOfficialHost }));

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Forward-migrates legacy v0.9.0 records into v1.0.0 schema structure.
 * Splits collapsed `approvalStatus` into distinct affiliationStage,
 * regulatorApprovalStage, and correctionNoticeStage fields, wraps flat
 * provenance fields, and stamps `migratedFromVersion: '0.9.0'`.
 */
export function migrateRecordToCurrentVersion(legacyRecord) {
  if (!legacyRecord || typeof legacyRecord !== 'object') {
    throw new Error('Cannot migrate non-object record');
  }

  if (legacyRecord.schemaVersion === CURRENT_SCHEMA_VERSION) {
    return { ...legacyRecord };
  }

  if (legacyRecord.schemaVersion !== LEGACY_SCHEMA_VERSION) {
    throw new Error(
      `Unsupported schemaVersion "${String(legacyRecord.schemaVersion)}" — supported: ${SUPPORTED_SCHEMA_VERSIONS.join(', ')}`
    );
  }

  const normalizedLayer =
    legacyRecord.dataLayer ||
    (legacyRecord.layer === 'submission' ? DATA_LAYERS.PUBLIC_SUBMISSION : legacyRecord.layer) ||
    DATA_LAYERS.OFFICIAL;

  const provenance = legacyRecord.provenance
    ? { ...legacyRecord.provenance }
    : {
        sourceName: legacyRecord.sourceName || 'Legacy source import',
        sourceUrl: legacyRecord.sourceUrl || '',
        publishedAt: legacyRecord.publishedAt || '',
        retrievedAt: legacyRecord.retrievedAt || legacyRecord.publishedAt || '',
        reviewedAt: legacyRecord.reviewedAt || legacyRecord.retrievedAt || legacyRecord.publishedAt || '',
        documentVersion: legacyRecord.documentVersion || '1.0.0',
        retrievalStatus: legacyRecord.retrievalStatus || 'current',
        supersededBy: legacyRecord.supersededBy || null,
      };

  const base = { ...legacyRecord };
  delete base.layer;
  delete base.sourceName;
  delete base.sourceUrl;
  delete base.publishedAt;
  delete base.retrievedAt;
  delete base.reviewedAt;
  delete base.documentVersion;
  delete base.retrievalStatus;
  delete base.supersededBy;

  const migrated = {
    ...base,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    migratedFromVersion: LEGACY_SCHEMA_VERSION,
    dataLayer: normalizedLayer,
    provenance,
  };

  if (legacyRecord.entityType === 'project') {
    const collapsed = String(legacyRecord.approvalStatus || '').toLowerCase();
    delete migrated.approvalStatus;
    migrated.affiliationStage =
      legacyRecord.affiliationStage ||
      (AFFILIATION_STAGES.includes(collapsed) ? collapsed : 'provisional');
    migrated.regulatorApprovalStage =
      legacyRecord.regulatorApprovalStage ||
      (legacyRecord.regulatorRequired === false ? 'not_applicable' : 'pending_disclosure');
    migrated.correctionNoticeStage =
      legacyRecord.correctionNoticeStage || 'none';
    migrated.logicalSeriesId = legacyRecord.logicalSeriesId || legacyRecord.id;
    migrated.archivedHistory = Array.isArray(legacyRecord.archivedHistory)
      ? legacyRecord.archivedHistory
      : [];
  }

  if (legacyRecord.entityType === 'status') {
    migrated.dataLayer = DATA_LAYERS.DERIVED;
    migrated.isOfficialFinding = false;
  }

  return migrated;
}

function flattenForDiff(obj, prefix = '', out = {}) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    out[prefix] = obj;
    return out;
  }
  Object.keys(obj)
    .sort()
    .forEach((key) => {
      if (key === 'archivedHistory') return;
      const fullKey = prefix ? `${prefix}.${key}` : key;
      const val = obj[key];
      if (val && typeof val === 'object' && !Array.isArray(val)) {
        flattenForDiff(val, fullKey, out);
      } else {
        out[fullKey] = val;
      }
    });
  return out;
}

/**
 * Computes a deterministic field-level diff between two revisions of a record,
 * including nested `provenance.*` metadata.
 */
export function diffRecordVersions(previousRecord, currentRecord) {
  const prevFlat = flattenForDiff(previousRecord || {});
  const currFlat = flattenForDiff(currentRecord || {});
  const allKeys = Array.from(new Set([...Object.keys(prevFlat), ...Object.keys(currFlat)])).sort();

  const changes = [];
  allKeys.forEach((field) => {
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
    previousVersion: previousRecord?.provenance?.documentVersion || null,
    currentVersion: currentRecord?.provenance?.documentVersion || null,
    previousId: previousRecord?.id || null,
    currentId: currentRecord?.id || null,
    changeCount: changes.length,
    changes,
  };
}
