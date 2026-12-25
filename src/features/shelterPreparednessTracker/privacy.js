import {
  DATA_LAYER_META,
  FORBIDDEN_CERTIFICATION_KEYS,
  FORBIDDEN_PII_KEYS,
} from './schemas.js';

export const ROLES = Object.freeze([
  'public_viewer',
  'contributor',
  'reviewer',
  'editor',
  'maintainer',
]);

export const ROLE_PERMISSIONS = Object.freeze({
  public_viewer: Object.freeze([
    'read_public',
    'compare_versions',
    'export_public_safe',
    'submit_correction',
  ]),
  contributor: Object.freeze([
    'read_public',
    'compare_versions',
    'export_public_safe',
    'submit_correction',
    'view_correction_queue',
  ]),
  reviewer: Object.freeze([
    'read_public',
    'compare_versions',
    'export_public_safe',
    'submit_correction',
    'view_correction_queue',
    'triage_correction',
    'flag_sensitive_disclosure',
    'review_contradiction',
    'view_audit_log',
  ]),
  editor: Object.freeze([
    'read_public',
    'compare_versions',
    'export_public_safe',
    'submit_correction',
    'view_correction_queue',
    'triage_correction',
    'flag_sensitive_disclosure',
    'review_contradiction',
    'view_audit_log',
    'run_ingestion_batch',
    'supersede_version',
    'export_community_opt_in',
  ]),
  maintainer: Object.freeze([
    'read_public',
    'compare_versions',
    'export_public_safe',
    'submit_correction',
    'view_correction_queue',
    'triage_correction',
    'flag_sensitive_disclosure',
    'review_contradiction',
    'view_audit_log',
    'run_ingestion_batch',
    'supersede_version',
    'export_community_opt_in',
    'archive_record',
  ]),
});

export const CORRECTION_STATUSES = Object.freeze([
  'submitted',
  'under_review',
  'needs_evidence',
  'verified_for_draft',
  'redacted_hold',
  'rejected',
]);

export const CONTRADICTION_REVIEW_STATUSES = Object.freeze([
  'open_editorial_review',
  'awaiting_agency_clarification',
  'dual_source_documented',
  'superseded_by_official_update',
]);

export const CORRECTION_CATEGORIES = Object.freeze([
  'stale_action_status',
  'conflicting_disclosure',
  'broken_or_moved_url',
  'missing_follow_up_document',
  'jurisdiction_mismatch',
  'checksum_mismatch',
  'sensitive_disclosure',
  'other_metadata_error',
]);

const FORBIDDEN_KEY_SET = new Set([
  ...FORBIDDEN_PII_KEYS.map((k) => k.toLowerCase()),
  ...FORBIDDEN_CERTIFICATION_KEYS.map((k) => k.toLowerCase()),
]);

const REDACTION_PATTERNS = [
  {
    type: 'aadhaar',
    regex: /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g,
    replacement: '[REDACTED_AADHAAR]',
  },
  {
    type: 'pan',
    regex: /\b[A-Z]{5}\d{4}[A-Z]\b/g,
    replacement: '[REDACTED_PAN]',
  },
  {
    type: 'ifsc',
    regex: /\b[A-Z]{4}0[A-Z0-9]{6}\b/g,
    replacement: '[REDACTED_IFSC]',
  },
  {
    type: 'email',
    regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
    replacement: '[REDACTED_EMAIL]',
  },
  {
    type: 'indian_phone',
    regex: /(?:\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b/g,
    replacement: '[REDACTED_PHONE]',
  },
  {
    type: 'token_or_key',
    regex: /\b(?:sk|pk|AIza|ghp|xox[baprs])[-_A-Za-z0-9]{12,}\b/g,
    replacement: '[REDACTED_SECRET]',
  },
  {
    type: 'labeled_identity',
    regex:
      /\b(evacuee|resident|occupant|beneficiary|patient|child|minor|survivor|complainant|family|owner)\s*:\s*[^,;\n]{2,60}/gi,
    replacement: '$1: [REDACTED_IDENTITY]',
  },
  {
    type: 'honorific_name',
    regex: /\b(?:Mr|Mrs|Ms|Shri|Smt|Dr)\.\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2}\b/g,
    replacement: '[REDACTED_NAME]',
  },
  {
    type: 'medical_note',
    regex:
      /\b(medical|diagnosis|medication|pregnant|hiv|mental health|injury detail)\s*:\s*[^,;\n]{2,80}/gi,
    replacement: '$1: [REDACTED_SENSITIVE_DISCLOSURE]',
  },
  {
    type: 'long_numeric_id',
    regex: /\b\d{10,}\b/g,
    replacement: '[REDACTED_ID]',
  },
];

export function resolveEffectiveRole(role) {
  return ROLES.includes(role) ? role : 'public_viewer';
}

export function hasPermission(role, permission) {
  const effective = resolveEffectiveRole(role);
  return ROLE_PERMISSIONS[effective].includes(permission);
}

export function redactSensitiveText(input) {
  let text = String(input ?? '');
  const redactions = [];
  for (const rule of REDACTION_PATTERNS) {
    let matchCount = 0;
    text = text.replace(rule.regex, (...args) => {
      matchCount += 1;
      if (rule.replacement.includes('$1')) {
        return rule.replacement.replace('$1', args[1]);
      }
      return rule.replacement;
    });
    if (matchCount > 0) {
      redactions.push({ type: rule.type, count: matchCount });
    }
  }
  return {
    text,
    redacted: redactions.length > 0,
    redactions,
  };
}

export function detectSensitiveDisclosure(input) {
  const result = redactSensitiveText(input);
  return {
    hasSensitiveContent: result.redacted,
    findings: result.redactions,
    sanitizedPreview: result.text,
  };
}

export function stripForbiddenKeysDeep(value) {
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => stripForbiddenKeysDeep(item));
  }
  const clean = {};
  for (const key of Object.keys(value)) {
    if (FORBIDDEN_KEY_SET.has(key.toLowerCase())) continue;
    clean[key] = stripForbiddenKeysDeep(value[key]);
  }
  return clean;
}

export function createCorrectionSubmission(input, nowIso = new Date().toISOString()) {
  const targetId = String(input?.targetRecordId || '').trim();
  const category = CORRECTION_CATEGORIES.includes(input?.category)
    ? input.category
    : 'other_metadata_error';
  const rawSummary = String(input?.summary || '').trim();
  const rawDetails = String(input?.details || '').trim();
  const evidenceUrl = String(input?.evidenceUrl || '').trim();

  const errors = [];
  if (!targetId) errors.push('Target record or facility ID is required.');
  if (rawSummary.length < 8) {
    errors.push('Summary must be at least 8 characters describing the issue.');
  }
  if (evidenceUrl) {
    try {
      const parsed = new URL(evidenceUrl);
      if (parsed.protocol !== 'https:') {
        errors.push('Evidence URL must use https://.');
      }
    } catch {
      errors.push('Evidence URL is not a valid URL.');
    }
  }
  if (errors.length > 0) {
    return { valid: false, errors, submission: null };
  }

  const summaryRedaction = redactSensitiveText(rawSummary);
  const detailsRedaction = redactSensitiveText(rawDetails);
  const sensitiveDetected =
    category === 'sensitive_disclosure' ||
    summaryRedaction.redacted ||
    detailsRedaction.redacted;

  const submission = {
    id: `corr-${Date.parse(nowIso) || 0}-${targetId.replace(/[^a-z0-9-]/gi, '').slice(0, 12)}`,
    targetRecordId: targetId,
    facilityId: input?.facilityId ? String(input.facilityId).trim() : null,
    category,
    summary: summaryRedaction.text,
    details: detailsRedaction.text,
    evidenceUrl: evidenceUrl || null,
    submittedAt: nowIso,
    status: sensitiveDetected ? 'redacted_hold' : 'submitted',
    sensitiveDisclosureFlag: sensitiveDetected,
    redactionsApplied: [
      ...summaryRedaction.redactions,
      ...detailsRedaction.redactions,
    ],
    dataLayer: 'community_submitted',
    isOfficialFinding: false,
    verifiedFinding: false,
    reviewNotes: sensitiveDetected
      ? 'Automatically held for editorial privacy review because sensitive content was detected or reported.'
      : '',
    reviewedByRole: null,
    reviewedAt: null,
  };

  return { valid: true, errors: [], submission };
}

export function transitionCorrectionItem({
  role,
  item,
  nextStatus,
  reviewNote = '',
  nowIso = new Date().toISOString(),
}) {
  const effectiveRole = resolveEffectiveRole(role);
  if (!hasPermission(effectiveRole, 'triage_correction')) {
    return {
      ok: false,
      error: `Role "${effectiveRole}" does not have permission to triage corrections.`,
    };
  }
  if (!item || typeof item !== 'object') {
    return { ok: false, error: 'Correction item is required.' };
  }
  if (!CORRECTION_STATUSES.includes(nextStatus)) {
    return { ok: false, error: `Invalid correction status "${nextStatus}".` };
  }
  if (nextStatus === 'redacted_hold' && !hasPermission(effectiveRole, 'flag_sensitive_disclosure')) {
    return { ok: false, error: 'Insufficient permission to place sensitive-disclosure hold.' };
  }

  const sanitizedNote = redactSensitiveText(reviewNote).text;
  const updated = {
    ...item,
    status: nextStatus,
    reviewNotes: sanitizedNote || item.reviewNotes,
    reviewedByRole: effectiveRole,
    reviewedAt: nowIso,
    isOfficialFinding: false,
    verifiedFinding: false,
  };

  const auditEntry = {
    id: `audit-${Date.parse(nowIso) || 0}-${item.id}`,
    at: nowIso,
    actorRole: effectiveRole,
    action: 'triage_correction',
    targetId: item.id,
    fromStatus: item.status,
    toStatus: nextStatus,
    note: sanitizedNote || `Moved to ${nextStatus}`,
  };

  return { ok: true, updated, auditEntry };
}

export function recordContradictionReview({
  role,
  conflictId,
  existingReview = null,
  nextStatus,
  reviewNote = '',
  nowIso = new Date().toISOString(),
}) {
  const effectiveRole = resolveEffectiveRole(role);
  if (!hasPermission(effectiveRole, 'review_contradiction')) {
    return {
      ok: false,
      error: `Role "${effectiveRole}" does not have permission to review contradictions.`,
    };
  }
  const cleanConflictId = String(conflictId || '').trim();
  if (!cleanConflictId) {
    return { ok: false, error: 'Conflict ID is required.' };
  }
  if (!CONTRADICTION_REVIEW_STATUSES.includes(nextStatus)) {
    return {
      ok: false,
      error: `Invalid contradiction review status "${nextStatus}".`,
    };
  }

  const sanitizedNote = redactSensitiveText(reviewNote).text;
  const review = {
    id: existingReview?.id || `crev-${cleanConflictId.replace(/[^a-z0-9-]/gi, '').slice(0, 32)}`,
    conflictId: cleanConflictId,
    status: nextStatus,
    reviewerRole: effectiveRole,
    updatedAt: nowIso,
    note: sanitizedNote || existingReview?.note || '',
    dataLayer: 'derived',
    isOfficialFinding: false,
  };

  const auditEntry = {
    id: `audit-${Date.parse(nowIso) || 0}-${review.id}`,
    at: nowIso,
    actorRole: effectiveRole,
    action: 'review_contradiction',
    targetId: cleanConflictId,
    fromStatus: existingReview?.status || 'unreviewed',
    toStatus: nextStatus,
    note: sanitizedNote || `Contradiction review set to ${nextStatus}`,
  };

  return { ok: true, review, auditEntry };
}

export function neutralizeCsvCell(value) {
  const raw = value === null || value === undefined ? '' : String(value);
  const needsNeutralization = /^[=+\-@\t\r]/.test(raw);
  const safe = needsNeutralization ? `'${raw}` : raw;
  const escaped = safe.replaceAll('"', '""');
  return `"${escaped}"`;
}

export function buildSafeJsonExport({
  records = [],
  correctionQueue = [],
  role = 'public_viewer',
  includeCommunitySubmissions = false,
  exportedAt = new Date().toISOString(),
  disclaimer = 'Informational public-record tracker only. Not an official certification, legal entitlement decision, or government transaction. Recommendations and verified closure are strictly separate.',
}) {
  const allowCommunity =
    includeCommunitySubmissions && hasPermission(role, 'export_community_opt_in');

  const safeRecords = records
    .filter((rec) => rec.dataLayer !== 'community_submitted' || allowCommunity)
    .map((rec) => stripForbiddenKeysDeep(rec));

  const payload = {
    exportFormat: 'chs-shelter-preparedness-tracker-v1',
    exportedAt,
    exportedByRole: resolveEffectiveRole(role),
    includesUnverifiedCommunitySubmissions: allowCommunity,
    nonCertificationDisclaimer: disclaimer,
    dataLayerDefinitions: DATA_LAYER_META,
    counts: {
      totalRecords: safeRecords.length,
      officialRecords: safeRecords.filter((r) => r.dataLayer === 'official').length,
      derivedRecords: safeRecords.filter((r) => r.dataLayer === 'derived').length,
      communitySubmissionsIncluded: allowCommunity ? correctionQueue.length : 0,
    },
    records: safeRecords,
    communitySubmissions: allowCommunity
      ? correctionQueue.map((item) =>
          stripForbiddenKeysDeep({
            ...item,
            summary: redactSensitiveText(item.summary).text,
            details: redactSensitiveText(item.details).text,
            isOfficialFinding: false,
            verifiedFinding: false,
          })
        )
      : [],
  };

  return JSON.stringify(payload, null, 2);
}

export function buildSafeCsvExport(rows = []) {
  const headers = [
    'facilityId',
    'facilityName',
    'state',
    'district',
    'authorityName',
    'jurisdictionStatus',
    'reportingPeriod',
    'actionId',
    'actionTitle',
    'recommendationStatus',
    'verificationStatus',
    'actionHealthState',
    'targetDate',
    'verifiedClosedAt',
    'followUpDocCount',
    'dataLayer',
    'sourceHealth',
    'hasConflict',
    'sourceUrl',
    'lastVerifiedAt',
    'documentChecksum',
    'nonCertificationNote',
  ];

  const lines = [headers.map(neutralizeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(headers.map((col) => neutralizeCsvCell(row[col])).join(','));
  }
  return lines.join('\n');
}

export function buildAccessibleTextSummary({
  facilitySummaries = [],
  exportedAt = new Date().toISOString(),
}) {
  const lines = [
    'Public Government Shelter Facility Disaster Preparedness Inspection & Action Plan Tracker',
    `Generated: ${exportedAt}`,
    'Notice: Informational tracker only. Recommendations and verified closure are strictly separate. This tool does NOT certify facility readiness, make legal entitlement decisions, or submit government transactions.',
    'Data Layers: [OFFICIAL] published government portal records | [DERIVED] computed flags/counts | [COMMUNITY] unverified public submissions.',
    '',
  ];

  for (const entry of facilitySummaries) {
    lines.push(`## ${entry.facility.name} (${entry.facility.id})`);
    lines.push(
      `Location: ${entry.location?.district || 'Unknown'}, ${entry.location?.state || 'Unknown'} | Authority: ${entry.authority?.name || 'Unknown'} | Jurisdiction match: ${entry.jurisdiction.status}`
    );
    lines.push(
      `[DERIVED] Source health: ${entry.sourceHealth} | Actions total: ${entry.counts.totalActions} | Agency-reported complete (unverified): ${entry.counts.agencyReportedUnverified} | Verified closed: ${entry.counts.verifiedClosed} | Overdue/stale: ${entry.counts.overdueOrStale} | Conflicts: ${entry.counts.conflictingActions}`
    );
    lines.push(
      `Last verified: ${entry.lastVerifiedAt || 'Unavailable'} | Official docs: ${entry.counts.officialDocs} | Unavailable/withdrawn docs: ${entry.counts.unavailableDocs}`
    );
    for (const action of entry.actions) {
      lines.push(
        `  - [ACTION ${action.id}] ${action.title} | Recommendation: ${action.recommendationStatus} | Verification: ${action.verificationStatus} | Health: ${action.healthState} | Target: ${action.targetDate || 'Missing'} | Last verified: ${action.provenance?.lastVerifiedAt || 'Missing'} | Source: ${action.provenance?.sourceUrl || 'Missing'}`
      );
    }
    lines.push('');
  }

  return lines.join('\n');
}
