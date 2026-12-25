import {
  CORRECTION_CATEGORIES,
  FORBIDDEN_OUT_OF_SCOPE_KEYS,
  FORBIDDEN_PII_KEYS,
  isHttpsUrl,
} from './schemas.js';

export const ROLES = Object.freeze([
  'public_viewer',
  'contributor',
  'reviewer',
  'editor',
  'maintainer',
]);

export const ROLE_LABELS = Object.freeze({
  public_viewer: 'Public Viewer',
  contributor: 'Contributor',
  reviewer: 'Editorial Reviewer',
  editor: 'Editor',
  maintainer: 'Maintainer',
});

export const PERMISSIONS = Object.freeze({
  public_viewer: Object.freeze([
    'read_public',
    'compare_versions',
    'export_references',
    'submit_correction',
  ]),
  contributor: Object.freeze([
    'read_public',
    'compare_versions',
    'export_references',
    'submit_correction',
    'view_correction_queue',
  ]),
  reviewer: Object.freeze([
    'read_public',
    'compare_versions',
    'export_references',
    'submit_correction',
    'view_correction_queue',
    'triage_correction',
    'verify_correction',
    'view_audit_log',
  ]),
  editor: Object.freeze([
    'read_public',
    'compare_versions',
    'export_references',
    'submit_correction',
    'view_correction_queue',
    'triage_correction',
    'verify_correction',
    'view_audit_log',
    'run_ingestion_batch',
    'supersede_version',
    'export_unverified_submissions',
  ]),
  maintainer: Object.freeze([
    'read_public',
    'compare_versions',
    'export_references',
    'submit_correction',
    'view_correction_queue',
    'triage_correction',
    'verify_correction',
    'view_audit_log',
    'run_ingestion_batch',
    'supersede_version',
    'export_unverified_submissions',
    'archive_record',
  ]),
});

const FORBIDDEN_KEY_SET = new Set(
  [...FORBIDDEN_PII_KEYS, ...FORBIDDEN_OUT_OF_SCOPE_KEYS].map((k) => k.toLowerCase()),
);

const EMAIL_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const AADHAAR_RE = /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g;
const PAN_RE = /\b[A-Z]{5}\d{4}[A-Z]\b/g;
const IFSC_RE = /\b[A-Z]{4}0[A-Z0-9]{6}\b/g;
const INDIAN_PHONE_RE = /(?:\+91[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5}\b/g;
const TOKEN_RE = /\b(?:Bearer\s+[A-Za-z0-9._~+/-]+=*|sk-[A-Za-z0-9]{16,}|AIza[0-9A-Za-z_-]{20,})\b/g;
const LONG_NUMERIC_ID_RE = /\b\d{10,18}\b/g;
const LABELED_IDENTITY_RE =
  /\b(complainant|passenger|driver|conductor|mechanic|witness|employee|staff|submitter|contact\s+person|contractor\s+rep)\s*:\s*([^,;\n|]+)/gi;
const HONORIFIC_NAME_RE =
  /\b(?:Mr|Mrs|Ms|Shri|Smt|Dr)\.\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2}\b/g;

export function normalizeRole(role) {
  const cleaned = typeof role === 'string' ? role.trim().toLowerCase() : '';
  return ROLES.includes(cleaned) ? cleaned : 'public_viewer';
}

export function canPerform(role, permission) {
  const normalized = normalizeRole(role);
  const allowed = PERMISSIONS[normalized] || PERMISSIONS.public_viewer;
  return allowed.includes(permission);
}

export function assertRoleAllowed(role, permission) {
  const normalized = normalizeRole(role);
  if (!canPerform(normalized, permission)) {
    throw new Error(`Role "${normalized}" does not have permission "${permission}".`);
  }
  return true;
}

export function redactSensitiveText(input) {
  if (typeof input !== 'string') return '';
  let text = input;
  text = text.replace(TOKEN_RE, '[REDACTED_TOKEN]');
  text = text.replace(EMAIL_RE, '[REDACTED_EMAIL]');
  text = text.replace(AADHAAR_RE, '[REDACTED_AADHAAR]');
  text = text.replace(PAN_RE, '[REDACTED_PAN]');
  text = text.replace(IFSC_RE, '[REDACTED_IFSC]');
  text = text.replace(INDIAN_PHONE_RE, '[REDACTED_PHONE]');
  text = text.replace(LONG_NUMERIC_ID_RE, '[REDACTED_ID]');
  text = text.replace(LABELED_IDENTITY_RE, (_, label) => `${label}: [REDACTED_IDENTITY]`);
  text = text.replace(HONORIFIC_NAME_RE, '[REDACTED_NAME]');
  return text.trim();
}

export function findForbiddenKeys(obj, prefix = '', matches = []) {
  if (!obj || typeof obj !== 'object') return matches;
  if (Array.isArray(obj)) {
    obj.forEach((item, index) => findForbiddenKeys(item, `${prefix}[${index}]`, matches));
    return matches;
  }
  for (const [key, value] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (FORBIDDEN_KEY_SET.has(key.toLowerCase())) {
      matches.push(path);
    }
    if (value && typeof value === 'object') {
      findForbiddenKeys(value, path, matches);
    }
  }
  return matches;
}

export function sanitizeSubmissionPayload(payload) {
  if (!payload || typeof payload !== 'object') {
    return { valid: false, errors: ['Submission payload must be an object.'], sanitized: null };
  }
  const errors = [];
  const targetRecordId = redactSensitiveText(String(payload.targetRecordId || '')).slice(0, 120);
  const category = String(payload.category || '').trim();
  const rawSummary = String(payload.summary || '');
  const rawDetails = String(payload.details || '');
  const rawRefUrl = String(payload.referenceUrl || '').trim();

  if (!targetRecordId) {
    errors.push('Target depot or notice record ID is required.');
  }
  if (!CORRECTION_CATEGORIES.includes(category)) {
    errors.push(`Invalid correction category: ${category || '(empty)'}.`);
  }
  const summary = redactSensitiveText(rawSummary).slice(0, 240);
  if (summary.length < 10) {
    errors.push('Correction summary must be at least 10 characters.');
  }
  const details = redactSensitiveText(rawDetails).slice(0, 1200);
  if (details.length < 15) {
    errors.push('Correction details must be at least 15 characters.');
  }

  let referenceUrl = '';
  if (rawRefUrl) {
    if (!isHttpsUrl(rawRefUrl)) {
      errors.push('Supporting reference URL must be a valid HTTPS URL without credentials.');
    } else {
      referenceUrl = rawRefUrl;
    }
  }

  const redacted = summary !== rawSummary.trim() || details !== rawDetails.trim();
  if (errors.length > 0) {
    return { valid: false, errors, sanitized: null };
  }

  return {
    valid: true,
    errors: [],
    redacted,
    sanitized: {
      targetRecordId,
      category,
      summary,
      details,
      referenceUrl,
    },
  };
}

export function sanitizeForExport(value, options = {}) {
  const { includeUnverified = false } = options;

  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return redactSensitiveText(value);
  if (typeof value !== 'object') return value;

  if (Array.isArray(value)) {
    return value
      .filter((item) => {
        if (
          !includeUnverified &&
          item &&
          typeof item === 'object' &&
          item.dataLayer === 'public_submission'
        ) {
          return false;
        }
        return true;
      })
      .map((item) => sanitizeForExport(item, options));
  }

  if (!includeUnverified && value.dataLayer === 'public_submission') {
    return null;
  }

  const out = {};
  for (const [key, item] of Object.entries(value)) {
    if (FORBIDDEN_KEY_SET.has(key.toLowerCase())) continue;
    const cleaned = sanitizeForExport(item, options);
    if (cleaned !== null || value.dataLayer !== 'public_submission') {
      out[key] = cleaned;
    }
  }
  return out;
}

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

export function csvEscape(value) {
  let str = value === null || value === undefined ? '' : String(value);
  str = redactSensitiveText(str);
  if (FORMULA_PREFIX_RE.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

export function buildAuditEntry({ id, actorRole, action, targetId, note, timestamp }) {
  const role = normalizeRole(actorRole);
  return {
    id,
    timestamp: timestamp || new Date().toISOString(),
    actorRole: role,
    action: String(action || 'unspecified'),
    targetId: String(targetId || ''),
    note: redactSensitiveText(String(note || '')).slice(0, 400),
    dataLayer: 'derived',
    isOfficialFinding: false,
  };
}
