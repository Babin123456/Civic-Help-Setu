import {
  FORBIDDEN_CERTIFICATION_KEYS,
  FORBIDDEN_PII_KEYS,
  isSafeHttpsUrl,
} from './models.js';

export const ACCESS_ROLES = Object.freeze([
  'public_viewer',
  'contributor',
  'reviewer',
  'editor',
  'maintainer',
]);

export const ROLE_CAPABILITIES = Object.freeze({
  public_viewer: Object.freeze([
    'view_public',
    'export_public',
    'submit_correction',
  ]),
  contributor: Object.freeze([
    'view_public',
    'export_public',
    'submit_correction',
    'view_correction_queue',
  ]),
  reviewer: Object.freeze([
    'view_public',
    'export_public',
    'submit_correction',
    'view_correction_queue',
    'triage_correction',
    'review_contradiction',
    'view_audit_trail',
  ]),
  editor: Object.freeze([
    'view_public',
    'export_public',
    'submit_correction',
    'view_correction_queue',
    'triage_correction',
    'review_contradiction',
    'view_audit_trail',
    'run_ingestion_batch',
    'export_community_submissions',
  ]),
  maintainer: Object.freeze([
    'view_public',
    'export_public',
    'submit_correction',
    'view_correction_queue',
    'triage_correction',
    'review_contradiction',
    'view_audit_trail',
    'run_ingestion_batch',
    'export_community_submissions',
    'archive_record',
  ]),
});

export const CORRECTION_STATUSES = Object.freeze([
  'submitted',
  'under_review',
  'needs_evidence',
  'verified_for_update',
  'redacted_hold',
  'rejected',
]);

export const CONTRADICTION_DISPOSITIONS = Object.freeze([
  'pending_triage',
  'under_review',
  'dual_source_preserved',
  'corrigendum_requested',
  'escalated_to_authority',
]);

export const CORRECTION_TYPES = Object.freeze([
  { id: 'stale_action_state', label: 'Stale action or overdue status' },
  { id: 'conflicting_disclosure', label: 'Contradictory official disclosures' },
  { id: 'broken_source_url', label: 'Broken or moved government URL' },
  { id: 'missing_follow_up', label: 'Missing follow-up verification document' },
  { id: 'jurisdiction_mismatch', label: 'Jurisdiction or authority mismatch' },
  { id: 'checksum_mismatch', label: 'Document checksum mismatch' },
  { id: 'sensitive_disclosure', label: 'Sensitive / personal data disclosure' },
  { id: 'other_metadata', label: 'Other metadata correction' },
]);

const REDACTION_PATTERNS = Object.freeze([
  { regex: /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, replacement: '[REDACTED_AADHAAR]' },
  { regex: /\b[A-Z]{5}\d{4}[A-Z]\b/gi, replacement: '[REDACTED_PAN]' },
  { regex: /\b[A-Z]{4}0[A-Z0-9]{6}\b/gi, replacement: '[REDACTED_IFSC]' },
  { regex: /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, replacement: '[REDACTED_EMAIL]' },
  { regex: /(?:\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b/g, replacement: '[REDACTED_PHONE]' },
  {
    regex: /\b(?:evacuee|resident|occupant|beneficiary|patient|complainant|family)\s*:\s*[^,;\n]{1,60}/gi,
    replacement: '[REDACTED_PERSONAL_REF]',
  },
  {
    regex: /\b(?:medical|diagnosis|disability|medication)\s*:\s*[^,;\n]{1,80}/gi,
    replacement: '[REDACTED_MEDICAL_NOTE]',
  },
  {
    regex: /\b(?:Mr\.|Mrs\.|Ms\.|Dr\.|Shri|Smt\.)\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2}\b/g,
    replacement: '[REDACTED_NAME]',
  },
  {
    regex: /\b(?:sk|pk|api|token)[_-][A-Za-z0-9_-]{12,}\b/gi,
    replacement: '[REDACTED_TOKEN]',
  },
  { regex: /\b\d{10,18}\b/g, replacement: '[REDACTED_NUMERIC_ID]' },
]);

const BLOCKED_EXPORT_KEYS = new Set([
  ...FORBIDDEN_PII_KEYS,
  ...FORBIDDEN_CERTIFICATION_KEYS,
]);

export function resolveEffectiveRole(role) {
  return ACCESS_ROLES.includes(role) ? role : 'public_viewer';
}

export function canPerform(role, capability) {
  const effective = resolveEffectiveRole(role);
  return ROLE_CAPABILITIES[effective]?.includes(capability) || false;
}

export function redactSensitiveContent(input) {
  let text = String(input ?? '');
  let redacted = false;
  const matchedLabels = [];

  for (const rule of REDACTION_PATTERNS) {
    if (rule.regex.test(text)) {
      redacted = true;
      matchedLabels.push(rule.replacement);
      text = text.replace(rule.regex, rule.replacement);
    }
    rule.regex.lastIndex = 0;
  }

  return { text, redacted, matchedLabels };
}

export function hasSensitiveContent(input) {
  const raw = String(input ?? '');
  return REDACTION_PATTERNS.some((rule) => {
    const hit = rule.regex.test(raw);
    rule.regex.lastIndex = 0;
    return hit;
  });
}

export function removeDisallowedKeysDeep(value) {
  if (Array.isArray(value)) {
    return value.map((item) => removeDisallowedKeysDeep(item));
  }
  if (!value || typeof value !== 'object') {
    return value;
  }
  const clean = {};
  for (const [key, val] of Object.entries(value)) {
    if (BLOCKED_EXPORT_KEYS.has(key)) continue;
    clean[key] = removeDisallowedKeysDeep(val);
  }
  return clean;
}

export function createCorrectionReport(input, nowIso = new Date().toISOString()) {
  const targetRecordId = String(input?.targetRecordId ?? '').trim();
  const category = String(input?.category ?? 'other_metadata').trim();
  const summaryRaw = String(input?.summary ?? '').trim();
  const detailsRaw = String(input?.details ?? '').trim();
  const evidenceUrl = String(input?.evidenceUrl ?? '').trim();

  if (!targetRecordId) {
    return { valid: false, error: 'Target record or action ID is required.' };
  }
  if (!summaryRaw || summaryRaw.length < 10) {
    return { valid: false, error: 'Please provide a concise summary (at least 10 characters).' };
  }
  if (evidenceUrl && !isSafeHttpsUrl(evidenceUrl)) {
    return { valid: false, error: 'Optional evidence URL must start with https://.' };
  }

  const redactedSummary = redactSensitiveContent(summaryRaw);
  const redactedDetails = redactSensitiveContent(detailsRaw);
  const sensitiveDetected =
    category === 'sensitive_disclosure' ||
    redactedSummary.redacted ||
    redactedDetails.redacted;

  const submission = {
    id: `corr-${Math.abs(Date.parse(nowIso) || 1).toString(36)}-${targetRecordId.slice(0, 12).replace(/[^a-zA-Z0-9-]/g, '')}`,
    entityKind: 'correctionReport',
    dataOrigin: 'community_submitted',
    isOfficialFinding: false,
    verifiedFinding: false,
    targetRecordId,
    category,
    summary: redactedSummary.text,
    details: redactedDetails.text,
    evidenceUrl: evidenceUrl || null,
    sensitiveDisclosureFlag: sensitiveDetected,
    redactionTags: Array.from(
      new Set([...redactedSummary.matchedLabels, ...redactedDetails.matchedLabels])
    ),
    status: sensitiveDetected ? 'redacted_hold' : 'submitted',
    submittedAt: nowIso,
    reviewNotes: '',
    reviewedAt: null,
  };

  return { valid: true, submission };
}

export function advanceCorrectionStatus({
  role,
  item,
  nextStatus,
  reviewNote = '',
  nowIso = new Date().toISOString(),
}) {
  const effectiveRole = resolveEffectiveRole(role);
  if (!canPerform(effectiveRole, 'triage_correction')) {
    return {
      ok: false,
      error: `Role "${effectiveRole}" does not have permission to triage corrections.`,
    };
  }
  if (!CORRECTION_STATUSES.includes(nextStatus)) {
    return { ok: false, error: `Unsupported correction status "${nextStatus}".` };
  }
  const cleanNote = redactSensitiveContent(reviewNote);
  const updated = {
    ...item,
    status: nextStatus,
    reviewNotes: cleanNote.text,
    reviewedAt: nowIso,
  };
  const auditEntry = {
    id: `audit-${Date.parse(nowIso) || 1}-${item.id}`,
    action: 'triage_correction',
    actorRole: effectiveRole,
    targetId: item.id,
    fromStatus: item.status,
    toStatus: nextStatus,
    noteRedacted: cleanNote.redacted,
    recordedAt: nowIso,
  };
  return { ok: true, updated, auditEntry };
}

export function recordContradictionDisposition({
  role,
  conflictId,
  previousStatus = 'pending_triage',
  nextStatus,
  reviewNote = '',
  nowIso = new Date().toISOString(),
}) {
  const effectiveRole = resolveEffectiveRole(role);
  if (!canPerform(effectiveRole, 'review_contradiction')) {
    return {
      ok: false,
      error: `Role "${effectiveRole}" cannot record contradiction editorial reviews.`,
    };
  }
  if (!conflictId) {
    return { ok: false, error: 'conflictId is required.' };
  }
  if (!CONTRADICTION_DISPOSITIONS.includes(nextStatus)) {
    return { ok: false, error: `Invalid contradiction disposition "${nextStatus}".` };
  }
  const cleanNote = redactSensitiveContent(reviewNote);
  const review = {
    conflictId,
    dataOrigin: 'derived',
    isOfficialFinding: false,
    status: nextStatus,
    note: cleanNote.text,
    noteRedacted: cleanNote.redacted,
    reviewedByRole: effectiveRole,
    reviewedAt: nowIso,
  };
  const auditEntry = {
    id: `audit-${Date.parse(nowIso) || 1}-${conflictId}`,
    action: 'review_contradiction',
    actorRole: effectiveRole,
    targetId: conflictId,
    fromStatus: previousStatus,
    toStatus: nextStatus,
    noteRedacted: cleanNote.redacted,
    recordedAt: nowIso,
  };
  return { ok: true, review, auditEntry };
}

export function escapeCsvCell(value) {
  let str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

export function buildSafeJsonExport({
  records = [],
  correctionReports = [],
  contradictionReviews = [],
  role = 'public_viewer',
  includeCommunitySubmissions = false,
  exportedAt = new Date().toISOString(),
}) {
  const allowCommunity =
    includeCommunitySubmissions && canPerform(role, 'export_community_submissions');

  const safeRecords = records
    .filter((r) => allowCommunity || r.dataOrigin !== 'community_submitted')
    .map((r) => removeDisallowedKeysDeep(r));

  const payload = {
    exportedAt,
    notice:
      'Informational public-record export. Does NOT certify shelter facility readiness, legal entitlement, or official compliance.',
    includesUnverifiedCommunitySubmissions: allowCommunity,
    records: safeRecords,
    contradictionReviews: removeDisallowedKeysDeep(contradictionReviews),
    ...(allowCommunity
      ? { correctionReports: removeDisallowedKeysDeep(correctionReports) }
      : {}),
  };

  return JSON.stringify(payload, null, 2);
}

export function buildSafeCsvExport(rows = []) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return '"assetId","assetName","actionId","actionTitle","recommendationState","verificationState","healthState","sourceUrl","lastVerifiedAt"\n';
  }
  const headers = [
    'assetId',
    'assetName',
    'state',
    'district',
    'reportingPeriod',
    'actionId',
    'actionTitle',
    'responsibleAuthority',
    'recommendationState',
    'verificationState',
    'actionHealthState',
    'targetDate',
    'followUpDocCount',
    'sourceUrl',
    'lastVerifiedAt',
    'dataOrigin',
  ];
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(headers.map((h) => escapeCsvCell(row[h] ?? '')).join(','));
  }
  return lines.join('\n');
}

export function buildPlainTextSummary({
  assetSummaries = [],
  totals = {},
  exportedAt = new Date().toISOString(),
}) {
  const lines = [
    'PUBLIC GOVERNMENT SHELTER FACILITY DISASTER PREPAREDNESS TRACKER',
    `Exported: ${exportedAt}`,
    'IMPORTANT: This summary does NOT certify facility readiness, legal entitlement, or compliance.',
    'Recommendations, agency self-reports, and verified closures are reported separately.',
    '',
    `Facilities tracked: ${totals.assets ?? assetSummaries.length}`,
    `Total action items: ${totals.totalActions ?? 0}`,
    `Verified closed (with follow-up doc): ${totals.verifiedClosed ?? 0}`,
    `Agency reported complete (unverified): ${totals.agencyReportedUnverified ?? 0}`,
    `Active disclosure conflicts: ${totals.conflicts ?? 0}`,
    `Stale or unavailable sources: ${(totals.staleSources ?? 0) + (totals.unavailableSources ?? 0)}`,
    '',
  ];

  for (const entry of assetSummaries) {
    lines.push(`=== ${entry.asset.name} (${entry.location?.district || 'Unknown'}, ${entry.location?.state || 'Unknown'}) ===`);
    lines.push(`  Authority: ${entry.authority?.name || 'Unknown'} | Jurisdiction: ${entry.jurisdiction?.label || 'Unknown'}`);
    lines.push(`  Source health: ${entry.sourceHealth} | Last verified: ${entry.lastVerifiedAt || 'Missing'}`);
    lines.push(`  Actions: ${entry.counts.totalActions} total, ${entry.counts.verifiedClosed} verified closed, ${entry.counts.agencyReportedUnverified} agency self-reported unverified, ${entry.counts.conflictingActions} conflicting`);
    for (const act of entry.actions) {
      lines.push(
        `    - [${act.healthLabel}] ${act.title} | Rec: ${act.recommendationState} | Verif: ${act.verificationState} | Target: ${act.targetDate || 'Unspecified'} | Verified: ${act.provenance?.lastVerifiedAt || 'Missing'}`
      );
    }
    lines.push('');
  }

  return lines.join('\n');
}
