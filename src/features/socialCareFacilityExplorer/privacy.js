import { DATA_LAYERS, FORBIDDEN_KEYS_SET } from './schemas.js';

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

export const PERMISSIONS = Object.freeze({
  VIEW_PUBLIC: 'view_public',
  COMPARE_VERSIONS: 'compare_versions',
  EXPORT_OFFICIAL_REFERENCES: 'export_official_references',
  SUBMIT_CORRECTION: 'submit_correction',
  VIEW_CORRECTION_QUEUE: 'view_correction_queue',
  TRIAGE_CORRECTION: 'triage_correction',
  VERIFY_CORRECTION: 'verify_correction',
  VIEW_AUDIT_LOG: 'view_audit_log',
  RUN_INGESTION_BATCH: 'run_ingestion_batch',
  SUPERSEDE_VERSION: 'supersede_version',
  EXPORT_WITH_SUBMISSIONS: 'export_with_submissions',
  ARCHIVE_RECORD: 'archive_record',
});

export const ROLE_PERMISSION_MATRIX = Object.freeze({
  [ROLES.PUBLIC_VIEWER]: Object.freeze([
    PERMISSIONS.VIEW_PUBLIC,
    PERMISSIONS.COMPARE_VERSIONS,
    PERMISSIONS.EXPORT_OFFICIAL_REFERENCES,
    PERMISSIONS.SUBMIT_CORRECTION,
  ]),
  [ROLES.CONTRIBUTOR]: Object.freeze([
    PERMISSIONS.VIEW_PUBLIC,
    PERMISSIONS.COMPARE_VERSIONS,
    PERMISSIONS.EXPORT_OFFICIAL_REFERENCES,
    PERMISSIONS.SUBMIT_CORRECTION,
    PERMISSIONS.VIEW_CORRECTION_QUEUE,
  ]),
  [ROLES.REVIEWER]: Object.freeze([
    PERMISSIONS.VIEW_PUBLIC,
    PERMISSIONS.COMPARE_VERSIONS,
    PERMISSIONS.EXPORT_OFFICIAL_REFERENCES,
    PERMISSIONS.SUBMIT_CORRECTION,
    PERMISSIONS.VIEW_CORRECTION_QUEUE,
    PERMISSIONS.TRIAGE_CORRECTION,
    PERMISSIONS.VERIFY_CORRECTION,
    PERMISSIONS.VIEW_AUDIT_LOG,
  ]),
  [ROLES.EDITOR]: Object.freeze([
    PERMISSIONS.VIEW_PUBLIC,
    PERMISSIONS.COMPARE_VERSIONS,
    PERMISSIONS.EXPORT_OFFICIAL_REFERENCES,
    PERMISSIONS.SUBMIT_CORRECTION,
    PERMISSIONS.VIEW_CORRECTION_QUEUE,
    PERMISSIONS.TRIAGE_CORRECTION,
    PERMISSIONS.VERIFY_CORRECTION,
    PERMISSIONS.VIEW_AUDIT_LOG,
    PERMISSIONS.RUN_INGESTION_BATCH,
    PERMISSIONS.SUPERSEDE_VERSION,
    PERMISSIONS.EXPORT_WITH_SUBMISSIONS,
  ]),
  [ROLES.MAINTAINER]: Object.freeze(Object.values(PERMISSIONS)),
});

/**
 * Least-privilege resolver: unknown or missing roles always fail closed to public_viewer.
 */
export function resolveRole(role) {
  if (typeof role === 'string' && Object.prototype.hasOwnProperty.call(ROLE_PERMISSION_MATRIX, role)) {
    return role;
  }
  return ROLES.PUBLIC_VIEWER;
}

export function hasPermission(role, permission) {
  const safeRole = resolveRole(role);
  return ROLE_PERMISSION_MATRIX[safeRole].includes(permission);
}

export function assertPermission(role, permission) {
  const safeRole = resolveRole(role);
  if (!hasPermission(safeRole, permission)) {
    throw new Error(`Access denied: role "${safeRole}" lacks permission "${permission}".`);
  }
  return true;
}

const REDACTION_PATTERNS = [
  { label: 'email', regex: /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, replacement: '[REDACTED_EMAIL]' },
  { label: 'aadhaar', regex: /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, replacement: '[REDACTED_AADHAAR]' },
  { label: 'pan', regex: /\b[A-Z]{5}\d{4}[A-Z]\b/g, replacement: '[REDACTED_PAN]' },
  { label: 'ifsc', regex: /\b[A-Z]{4}0[A-Z0-9]{6}\b/g, replacement: '[REDACTED_IFSC]' },
  { label: 'phone', regex: /(?:\+91[\s-]?)?\b[6-9]\d{9}\b/g, replacement: '[REDACTED_PHONE]' },
  { label: 'token', regex: /\b(?:Bearer\s+[A-Za-z0-9._-]+|sk-[A-Za-z0-9]{12,}|AIza[0-9A-Za-z_-]{16,})\b/gi, replacement: '[REDACTED_TOKEN]' },
  {
    label: 'labeled_identity',
    regex: /\b(complainant|resident|beneficiary|victim|ward|patient|guardian)\s*(?:name)?\s*[:=-]\s*(?:(?!called|reported|noted|said|filed|submitted|spoke|lives|and|at|on|in|for|from|with\b)[A-Za-z][A-Za-z.'-]*(?:\s+(?!called|reported|noted|said|filed|submitted|spoke|lives|and|at|on|in|for|from|with\b)[A-Za-z][A-Za-z.'-]*){0,2})/gi,
    replacement: '$1: [REDACTED_IDENTITY]',
  },
  {
    label: 'honorific_name',
    regex: /\b(Mr\.?|Mrs\.?|Ms\.?|Shri|Smt\.?|Kumari|Dr\.?)\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2}/g,
    replacement: '$1 [REDACTED_NAME]',
  },
  { label: 'long_numeric_id', regex: /\b\d{11,18}\b/g, replacement: '[REDACTED_ID]' },
];

export function detectSensitiveIdentifiers(text) {
  if (typeof text !== 'string' || !text) return [];
  const hits = [];
  for (const rule of REDACTION_PATTERNS) {
    rule.regex.lastIndex = 0;
    if (rule.regex.test(text)) {
      hits.push(rule.label);
    }
  }
  return hits;
}

export function redactSensitiveText(text) {
  if (typeof text !== 'string') return { redacted: '', redactions: [] };
  let output = text;
  const redactions = [];
  for (const rule of REDACTION_PATTERNS) {
    rule.regex.lastIndex = 0;
    if (rule.regex.test(output)) {
      redactions.push(rule.label);
      rule.regex.lastIndex = 0;
      output = output.replace(rule.regex, rule.replacement);
    }
  }
  return { redacted: output, redactions };
}

/**
 * Sanitizes a public correction submission before entering the review queue.
 * Guarantees complainant privacy and strict isolation from official data.
 */
export function sanitizePublicSubmission(input, { id, submittedAt = new Date().toISOString() } = {}) {
  const summaryCheck = redactSensitiveText(String(input?.summary || '').trim());
  const evidenceCheck = redactSensitiveText(String(input?.evidenceNotes || '').trim());
  const redactions = Array.from(new Set([...summaryCheck.redactions, ...evidenceCheck.redactions]));

  const safeReferenceUrl =
    typeof input?.referenceUrl === 'string' && /^https:\/\//i.test(input.referenceUrl.trim())
      ? input.referenceUrl.trim()
      : '';

  return {
    id: id || `corr_${Date.now()}`,
    dataLayer: DATA_LAYERS.PUBLIC_SUBMISSION,
    isOfficialFinding: false,
    verifiedFinding: false,
    targetRecordId: String(input?.targetRecordId || '').trim(),
    correctionType: String(input?.correctionType || 'missing_document_link').trim(),
    summary: summaryCheck.redacted,
    evidenceNotes: evidenceCheck.redacted,
    referenceUrl: safeReferenceUrl,
    status: 'queued',
    redactionsApplied: redactions,
    submittedAt,
    reviewedAt: null,
    reviewedByRole: null,
    reviewNote: '',
  };
}

export function stripForbiddenKeysDeep(value) {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(stripForbiddenKeysDeep);
  const out = {};
  for (const [key, val] of Object.entries(value)) {
    if (FORBIDDEN_KEYS_SET.has(key.toLowerCase())) continue;
    out[key] = stripForbiddenKeysDeep(val);
  }
  return out;
}

/**
 * Neutralizes spreadsheet formula-injection characters before CSV quoting.
 */
export function neutralizeCsvCell(value) {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function rowsToSafeCsv(columns, rows) {
  const headerLine = columns.map((col) => neutralizeCsvCell(col.label)).join(',');
  const dataLines = rows.map((row) =>
    columns.map((col) => neutralizeCsvCell(row[col.key])).join(',')
  );
  return [headerLine, ...dataLines].join('\n');
}

/**
 * Builds a sanitized JSON export payload. Unverified public submissions are
 * excluded by default and only permitted for editor/maintainer roles with
 * explicit opt-in.
 */
export function buildExportPayload({
  role = ROLES.PUBLIC_VIEWER,
  includePublicSubmissions = false,
  officialRecords = [],
  derivedSummary = null,
  publicSubmissions = [],
  exportedAt = new Date().toISOString(),
} = {}) {
  const safeRole = resolveRole(role);
  const canIncludeSubmissions =
    includePublicSubmissions && hasPermission(safeRole, PERMISSIONS.EXPORT_WITH_SUBMISSIONS);

  const payload = {
    schemaVersion: '1.0.0',
    exportedAt,
    exportedByRolePreview: safeRole,
    disclaimers: [
      'Not an official accreditation, compliance certification, legal decision, or government transaction.',
      'No facility rating, grade, or ranking is computed or implied.',
      'Complainant and resident identities are excluded and redacted.',
      canIncludeSubmissions
        ? 'Unverified public submissions are included in a separate section and are not official findings.'
        : 'Unverified public submissions are excluded from this export.',
    ],
    officialData: stripForbiddenKeysDeep(
      officialRecords.filter((rec) => rec?.dataLayer === DATA_LAYERS.OFFICIAL)
    ),
    derivedAnalysis: stripForbiddenKeysDeep(derivedSummary),
  };

  if (canIncludeSubmissions) {
    payload.unverifiedPublicSubmissions = stripForbiddenKeysDeep(
      publicSubmissions.map((item) => ({
        ...item,
        dataLayer: DATA_LAYERS.PUBLIC_SUBMISSION,
        isOfficialFinding: false,
        verifiedFinding: false,
      }))
    );
  }

  return payload;
}
