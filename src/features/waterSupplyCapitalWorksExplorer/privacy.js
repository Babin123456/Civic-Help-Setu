import {
  ALL_FORBIDDEN_KEYS,
  CORRECTION_STATUSES,
  CORRECTION_TYPES,
  DATA_LAYERS,
  isSafeHttpUrl,
} from './schemas.js';

export const ROLES = Object.freeze({
  PUBLIC_VIEWER: 'public_viewer',
  CONTRIBUTOR: 'contributor',
  REVIEWER: 'reviewer',
  EDITOR: 'editor',
  MAINTAINER: 'maintainer',
});

export const ROLE_LABELS = Object.freeze({
  public_viewer: 'Public Viewer',
  contributor: 'Contributor',
  reviewer: 'Editorial Reviewer',
  editor: 'Editor',
  maintainer: 'Maintainer',
});

const ROLE_PERMISSION_MATRIX = Object.freeze({
  public_viewer: Object.freeze([
    'read_public_records',
    'compare_versions',
    'export_official_references',
    'submit_correction',
  ]),
  contributor: Object.freeze([
    'read_public_records',
    'compare_versions',
    'export_official_references',
    'submit_correction',
    'view_correction_queue',
  ]),
  reviewer: Object.freeze([
    'read_public_records',
    'compare_versions',
    'export_official_references',
    'submit_correction',
    'view_correction_queue',
    'triage_correction',
    'verify_correction',
    'view_audit_log',
  ]),
  editor: Object.freeze([
    'read_public_records',
    'compare_versions',
    'export_official_references',
    'submit_correction',
    'view_correction_queue',
    'triage_correction',
    'verify_correction',
    'view_audit_log',
    'run_ingestion_batch',
    'supersede_version',
    'export_public_submissions',
  ]),
  maintainer: Object.freeze([
    'read_public_records',
    'compare_versions',
    'export_official_references',
    'submit_correction',
    'view_correction_queue',
    'triage_correction',
    'verify_correction',
    'view_audit_log',
    'run_ingestion_batch',
    'supersede_version',
    'export_public_submissions',
    'archive_record',
  ]),
});

const FORBIDDEN_KEY_SET = new Set(ALL_FORBIDDEN_KEYS.map((k) => k.toLowerCase()));

/**
 * Unknown or invalid roles always fail closed to `public_viewer`.
 */
export function normalizeRole(role) {
  if (typeof role !== 'string') return ROLES.PUBLIC_VIEWER;
  const normalized = role.trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(ROLE_PERMISSION_MATRIX, normalized)
    ? normalized
    : ROLES.PUBLIC_VIEWER;
}

export function getRoleCapabilities(role) {
  const safeRole = normalizeRole(role);
  return [...ROLE_PERMISSION_MATRIX[safeRole]];
}

export function hasPermission(role, permission) {
  const safeRole = normalizeRole(role);
  return ROLE_PERMISSION_MATRIX[safeRole].includes(permission);
}

const TRANSITION_PERMISSION_MAP = Object.freeze({
  under_review: 'triage_correction',
  needs_evidence: 'triage_correction',
  rejected: 'triage_correction',
  verified_for_draft: 'verify_correction',
  queued: 'triage_correction',
});

export function canTransitionCorrection(role, targetStatus) {
  if (!CORRECTION_STATUSES.includes(targetStatus)) return false;
  const needed = TRANSITION_PERMISSION_MAP[targetStatus];
  if (!needed) return false;
  return hasPermission(role, needed);
}

const REDACTION_PATTERNS = Object.freeze([
  {
    name: 'email',
    regex: /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi,
    replacement: '[REDACTED_EMAIL]',
  },
  {
    name: 'aadhaar',
    regex: /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g,
    replacement: '[REDACTED_AADHAAR]',
  },
  {
    name: 'pan',
    regex: /\b[A-Z]{5}\d{4}[A-Z]\b/g,
    replacement: '[REDACTED_PAN]',
  },
  {
    name: 'ifsc',
    regex: /\b[A-Z]{4}0[A-Z0-9]{6}\b/g,
    replacement: '[REDACTED_IFSC]',
  },
  {
    name: 'phone',
    regex: /(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b/g,
    replacement: '[REDACTED_PHONE]',
  },
  {
    name: 'consumer_or_meter_id',
    regex: /\b(consumer|connection|meter|ca|k\.?no|account)\s*(?:no\.?|number|id|#)\s*[:=-]?\s*[A-Z0-9/-]{4,24}\b/gi,
    replacement: '$1 ID: [REDACTED_ID]',
  },
  {
    name: 'labeled_identity',
    regex: /\b(owner|resident|household|consumer|applicant|complainant|beneficiary|petitioner)\s*[:=-]\s*[A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2}/gi,
    replacement: '$1: [REDACTED_NAME]',
  },
  {
    name: 'honorific_name',
    regex: /\b(?:Mr\.|Mrs\.|Ms\.|Shri|Smt\.|Dr\.)\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2}\b/g,
    replacement: '[REDACTED_NAME]',
  },
  {
    name: 'bearer_token',
    regex: /\b(Bearer\s+[A-Za-z0-9._-]+|sk_[A-Za-z0-9]{10,})\b/g,
    replacement: '[REDACTED_TOKEN]',
  },
  {
    name: 'long_numeric_id',
    regex: /\b\d{10,}\b/g,
    replacement: '[REDACTED_NUMBER]',
  },
]);

/**
 * Redacts personal/household identifiers and secrets from free text before
 * storing or displaying public correction submissions.
 */
export function redactSensitiveText(input) {
  if (typeof input !== 'string') return { text: '', redactions: [] };
  let text = input;
  const redactions = [];
  REDACTION_PATTERNS.forEach(({ name, regex, replacement }) => {
    const matches = text.match(regex);
    if (matches && matches.length > 0) {
      redactions.push({ type: name, count: matches.length });
      text = text.replace(regex, replacement);
    }
  });
  return { text: text.trim(), redactions };
}

export function sanitizeCorrectionSubmission(input = {}, nowIso = new Date().toISOString()) {
  const errors = [];
  const targetProjectId = typeof input.targetProjectId === 'string' ? input.targetProjectId.trim() : '';
  const targetRecordId = typeof input.targetRecordId === 'string' ? input.targetRecordId.trim() : '';
  const correctionType = typeof input.correctionType === 'string' ? input.correctionType.trim() : '';
  const rawSummary = typeof input.summary === 'string' ? input.summary : '';
  const rawDetails = typeof input.details === 'string' ? input.details : '';
  const referenceUrl = typeof input.referenceUrl === 'string' ? input.referenceUrl.trim() : '';
  const submittedWard = typeof input.wardLabel === 'string' ? input.wardLabel.trim() : '';

  if (!targetProjectId) errors.push('Target project ID is required.');
  if (!CORRECTION_TYPES.includes(correctionType)) {
    errors.push('Select a valid correction category.');
  }
  if (rawSummary.trim().length < 10) {
    errors.push('Summary must be at least 10 characters.');
  }
  if (rawSummary.trim().length > 240) {
    errors.push('Summary must be 240 characters or fewer.');
  }
  if (rawDetails.trim().length > 2000) {
    errors.push('Details must be 2000 characters or fewer.');
  }
  if (referenceUrl && !isSafeHttpUrl(referenceUrl)) {
    errors.push('Reference URL must start with https:// or http://.');
  }

  const redactedSummary = redactSensitiveText(rawSummary);
  const redactedDetails = redactSensitiveText(rawDetails);
  const redactedWard = redactSensitiveText(submittedWard);

  if (errors.length > 0) {
    return { ok: false, errors, submission: null };
  }

  const redactionSummary = [
    ...redactedSummary.redactions,
    ...redactedDetails.redactions,
    ...redactedWard.redactions,
  ];

  const submissionId = `corr-${Date.parse(nowIso) || 0}-${Math.abs(hashText(redactedSummary.text + targetProjectId)).toString(36).slice(0, 6)}`;

  return {
    ok: true,
    errors: [],
    submission: {
      id: submissionId,
      dataLayer: DATA_LAYERS.PUBLIC_SUBMISSION,
      isOfficialFinding: false,
      verifiedFinding: false,
      status: 'queued',
      targetProjectId,
      targetRecordId: targetRecordId || null,
      correctionType,
      wardLabel: redactedWard.text || null,
      summary: redactedSummary.text,
      details: redactedDetails.text,
      referenceUrl: referenceUrl || null,
      redactionsApplied: redactionSummary,
      submittedAt: nowIso,
      reviewNotes: [],
      reviewerRole: null,
      reviewedAt: null,
    },
  };
}

function hashText(str) {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function stripForbiddenKeys(value) {
  if (Array.isArray(value)) return value.map((item) => stripForbiddenKeys(item));
  if (!value || typeof value !== 'object') return value;
  const result = {};
  Object.entries(value).forEach(([key, nested]) => {
    if (FORBIDDEN_KEY_SET.has(key.toLowerCase())) return;
    result[key] = stripForbiddenKeys(nested);
  });
  return result;
}

export function buildSafeExportPayload({
  records = [],
  correctionQueue = [],
  includePublicSubmissions = false,
  role = ROLES.PUBLIC_VIEWER,
  exportedAt = new Date().toISOString(),
}) {
  const safeRole = normalizeRole(role);
  const canIncludeSubmissions =
    includePublicSubmissions && hasPermission(safeRole, 'export_public_submissions');

  const officialRecords = records
    .filter((r) => r.dataLayer === DATA_LAYERS.OFFICIAL)
    .map((r) => stripForbiddenKeys(r));
  const derivedRecords = records
    .filter((r) => r.dataLayer === DATA_LAYERS.DERIVED)
    .map((r) => stripForbiddenKeys(r));
  const publicSubmissions = canIncludeSubmissions
    ? correctionQueue.map((item) => stripForbiddenKeys(item))
    : [];

  return {
    exportSchemaVersion: '1.0.0',
    exportedAt,
    notice:
      'Reference export only. Not official accreditation, compliance certification, legal decision, or government transaction. Project completion and household availability are tracked separately.',
    dataLayersIncluded: canIncludeSubmissions
      ? [DATA_LAYERS.OFFICIAL, DATA_LAYERS.DERIVED, DATA_LAYERS.PUBLIC_SUBMISSION]
      : [DATA_LAYERS.OFFICIAL, DATA_LAYERS.DERIVED],
    counts: {
      official: officialRecords.length,
      derived: derivedRecords.length,
      publicSubmissions: publicSubmissions.length,
    },
    officialRecords,
    derivedRecords,
    publicSubmissions,
  };
}

/**
 * Neutralizes CSV formula-injection characters before quoting.
 */
export function csvCell(value) {
  if (value === null || value === undefined) return '""';
  let str = String(value).replace(/\r?\n/g, ' ');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

export function exportRecordsToCsv(records = []) {
  const headers = [
    'id',
    'entityType',
    'dataLayer',
    'schemaVersion',
    'title',
    'projectId',
    'sourceName',
    'sourceUrl',
    'publishedAt',
    'retrievedAt',
    'reviewedAt',
    'documentVersion',
    'retrievalStatus',
    'healthStatus',
    'sanctionStage',
    'completionStage',
    'commissioningStage',
    'connectionStage',
    'wardServiceStage',
  ];
  const rows = [headers.map(csvCell).join(',')];
  records.forEach((raw) => {
    const rec = stripForbiddenKeys(raw);
    const prov = rec.provenance || {};
    const values = [
      rec.id,
      rec.entityType,
      rec.dataLayer,
      rec.schemaVersion,
      rec.title || rec.name || '',
      rec.projectId || (rec.entityType === 'project' ? rec.id : ''),
      prov.sourceName || '',
      prov.sourceUrl || '',
      prov.publishedAt || '',
      prov.retrievedAt || '',
      prov.reviewedAt || '',
      prov.documentVersion || '',
      prov.retrievalStatus || '',
      rec.healthStatus || '',
      rec.sanctionStage || '',
      rec.completionStage || '',
      rec.commissioningStage || '',
      rec.connectionStage || '',
      rec.wardServiceStage || '',
    ];
    rows.push(values.map(csvCell).join(','));
  });
  return rows.join('\n');
}

export function createAuditEntry({
  actorRole,
  action,
  targetId,
  previousStatus = null,
  nextStatus = null,
  note = '',
  timestamp = new Date().toISOString(),
}) {
  const safeNote = redactSensitiveText(note).text;
  return {
    id: `audit-${Date.parse(timestamp) || 0}-${Math.abs(hashText(`${action}:${targetId}:${nextStatus}`)).toString(36).slice(0, 6)}`,
    timestamp,
    actorRole: normalizeRole(actorRole),
    action,
    targetId,
    previousStatus,
    nextStatus,
    note: safeNote,
  };
}
