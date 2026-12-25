/**
 * Role-based editorial review boundaries, PII redaction, and safe export
 * utilities for the University Affiliation History Explorer (#5638).
 *
 * Production note:
 * The role selector in the UI is strictly a client-side permission-boundary
 * preview. Production deployments MUST enforce all editorial, ingestion,
 * and archival permissions using server-verified identity claims.
 */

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
 * Least-privilege resolver: unknown, missing, or malformed roles always fail
 * closed to public_viewer.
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
    const err = new Error(`Access denied: role "${safeRole}" lacks permission "${permission}"`);
    err.code = 'FORBIDDEN';
    err.role = safeRole;
    err.permission = permission;
    throw err;
  }
  return true;
}

const REDACTION_PATTERNS = Object.freeze([
  {
    label: 'REDACTED_IDENTITY',
    regex: /\b(Student|Applicant|Submitter|Complainant|Faculty|Whistleblower|Parent|Guardian)\s*[:=-]\s*(?:[A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2})/g,
    preservePrefix: true,
  },
  { label: 'REDACTED_EMAIL', regex: /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi },
  { label: 'REDACTED_AADHAAR', regex: /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g },
  { label: 'REDACTED_PAN', regex: /\b[A-Z]{5}\d{4}[A-Z]\b/g },
  { label: 'REDACTED_IFSC', regex: /\b[A-Z]{4}0[A-Z0-9]{6}\b/g },
  { label: 'REDACTED_PHONE', regex: /(?:\+91[\s-]?)?\b[6-9]\d{4}[\s-]?\d{5}\b/g },
  { label: 'REDACTED_TOKEN', regex: /\b(?:Bearer|sk|pk|tok|api)[_\-\s][A-Za-z0-9._\-]{12,}\b/gi },
  { label: 'REDACTED_STUDENT_ID', regex: /\b(?:ROLL|ENR|REG|PRN)[\s:/#-]?[A-Z0-9]{5,18}\b/gi },
  { label: 'REDACTED_LONG_ID', regex: /\b\d{9,}\b/g },
  {
    label: 'REDACTED_NAME',
    regex: /\b(?:Mr|Mrs|Ms|Dr|Prof|Shri|Smt|Kumari)\.?\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2}\b/g,
  },
]);

/**
 * Redacts personal identifiers, contact details, student roll/PRN numbers,
 * tokens, and labeled or honorific-prefixed individual names from free text.
 */
export function redactSensitiveText(input) {
  if (typeof input !== 'string') {
    return { text: '', redactionCount: 0, appliedRules: [] };
  }
  let output = input;
  let redactionCount = 0;
  const appliedRules = [];

  REDACTION_PATTERNS.forEach(({ label, regex, preservePrefix }) => {
    const pattern = new RegExp(regex.source, regex.flags);
    let hit = false;
    output = output.replace(pattern, (match, prefix) => {
      hit = true;
      redactionCount += 1;
      if (preservePrefix && prefix) {
        return `${prefix}: [${label}]`;
      }
      return `[${label}]`;
    });
    if (hit) {
      appliedRules.push(label);
    }
  });

  return {
    text: output.trim(),
    redactionCount,
    appliedRules,
  };
}

/**
 * Recursively strips forbidden PII and non-certification keys before export.
 */
export function stripForbiddenKeys(value) {
  if (Array.isArray(value)) {
    return value.map((item) => stripForbiddenKeys(item));
  }
  if (!value || typeof value !== 'object') {
    return value;
  }
  const clean = {};
  Object.keys(value).forEach((key) => {
    if (FORBIDDEN_KEYS_SET.has(key)) return;
    clean[key] = stripForbiddenKeys(value[key]);
  });
  return clean;
}

/**
 * Builds a privacy-safe, layer-separated JSON export payload.
 * Excludes unverified public submissions unless the caller holds
 * EXPORT_WITH_SUBMISSIONS and explicitly opts in.
 */
export function buildSafeJsonExport({
  records = [],
  role = ROLES.PUBLIC_VIEWER,
  includePublicSubmissions = false,
  exportedAt = new Date().toISOString(),
}) {
  assertPermission(role, PERMISSIONS.EXPORT_OFFICIAL_REFERENCES);

  const allowSubmissions =
    Boolean(includePublicSubmissions) && hasPermission(role, PERMISSIONS.EXPORT_WITH_SUBMISSIONS);

  if (includePublicSubmissions && !allowSubmissions) {
    assertPermission(role, PERMISSIONS.EXPORT_WITH_SUBMISSIONS);
  }

  const filtered = records.filter((rec) => {
    if (!rec || typeof rec !== 'object') return false;
    if (rec.dataLayer === DATA_LAYERS.PUBLIC_SUBMISSION) {
      return allowSubmissions;
    }
    return true;
  });

  const sanitized = filtered.map((rec) => stripForbiddenKeys(rec));

  return {
    schemaVersion: '1.0.0',
    exportedAt,
    exportedByRole: resolveRole(role),
    includesPublicSubmissions: allowSubmissions,
    nonAccreditationNotice:
      'Reference export only. This dataset does not grant official accreditation, compliance certification, or legal status.',
    recordCount: sanitized.length,
    layers: {
      official: sanitized.filter((r) => r.dataLayer === DATA_LAYERS.OFFICIAL),
      derived: sanitized.filter((r) => r.dataLayer === DATA_LAYERS.DERIVED),
      public_submission: allowSubmissions
        ? sanitized.filter((r) => r.dataLayer === DATA_LAYERS.PUBLIC_SUBMISSION)
        : [],
    },
  };
}

/**
 * Neutralizes spreadsheet formula injection prefixes before CSV quoting.
 */
export function neutralizeCsvCell(raw) {
  if (raw === null || raw === undefined) return '';
  let text = String(raw);
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  const escaped = text.replace(/"/g, '""');
  return `"${escaped}"`;
}

/**
 * Formats safe CSV reference exports with formula-injection protection.
 */
export function buildSafeCsvExport({
  rows = [],
  columns = [],
  role = ROLES.PUBLIC_VIEWER,
  includePublicSubmissions = false,
}) {
  assertPermission(role, PERMISSIONS.EXPORT_OFFICIAL_REFERENCES);

  const allowSubmissions =
    Boolean(includePublicSubmissions) && hasPermission(role, PERMISSIONS.EXPORT_WITH_SUBMISSIONS);

  if (includePublicSubmissions && !allowSubmissions) {
    assertPermission(role, PERMISSIONS.EXPORT_WITH_SUBMISSIONS);
  }

  const safeRows = rows.filter((row) => {
    if (row?.dataLayer === DATA_LAYERS.PUBLIC_SUBMISSION) {
      return allowSubmissions;
    }
    return true;
  });

  const header = columns.map((col) => neutralizeCsvCell(col.label)).join(',');
  const lines = safeRows.map((row) =>
    columns
      .map((col) => {
        const value = typeof col.getter === 'function' ? col.getter(row) : row?.[col.key];
        return neutralizeCsvCell(value);
      })
      .join(',')
  );

  return [header, ...lines].join('\n');
}
