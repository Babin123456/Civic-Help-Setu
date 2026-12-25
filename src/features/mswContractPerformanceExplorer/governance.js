/**
 * Privacy scrubbing, editorial review workflow, correction requests,
 * community observation isolation, retention metadata, and safe exports (#5635).
 */

import {
  ALLOWED_UNITS,
  PROVENANCE,
  SCHEMA_VERSION,
  hasUnsupportedVerdictText,
  isSafeHttpsUrl,
  isValidIsoDate,
  isValidReportingPeriodId,
} from './models.js';

export const EDITORIAL_STATUS = Object.freeze({
  PENDING_REVIEW: 'pending_review',
  APPROVED_PUBLIC: 'approved_public',
  HELD_SENSITIVE: 'held_sensitive',
  CONTRADICTION_FLAGGED: 'contradiction_flagged',
  CORRECTION_ACCEPTED: 'correction_accepted',
  CORRECTION_REJECTED: 'correction_rejected',
  WITHDRAWN: 'withdrawn',
});

export const EDITORIAL_STATUS_LABELS = Object.freeze({
  pending_review: 'Pending Review',
  approved_public: 'Approved for Public Display',
  held_sensitive: 'Held (Sensitive Disclosure)',
  contradiction_flagged: 'Contradiction Flagged',
  correction_accepted: 'Correction Accepted',
  correction_rejected: 'Correction Rejected',
  withdrawn: 'Withdrawn',
});

export const ALLOWED_EDITORIAL_TRANSITIONS = Object.freeze({
  pending_review: ['approved_public', 'held_sensitive', 'contradiction_flagged', 'withdrawn'],
  contradiction_flagged: ['approved_public', 'held_sensitive', 'correction_accepted', 'correction_rejected', 'withdrawn'],
  held_sensitive: ['approved_public', 'withdrawn', 'correction_rejected'],
  approved_public: ['contradiction_flagged', 'held_sensitive', 'correction_accepted', 'withdrawn'],
  correction_accepted: ['approved_public', 'contradiction_flagged', 'withdrawn'],
  correction_rejected: ['pending_review', 'withdrawn'],
  withdrawn: [],
});

export const RETENTION_POLICY = Object.freeze({
  storageKey: 'civicbridge_msw_contract_explorer_v1',
  storageScope: 'Browser localStorage only (no automatic government or server submission)',
  schedules: [
    {
      dataClass: 'Official contract & disclosure extracts',
      retention: 'Retained across contract term plus 5 years for historical version audit',
      basis: 'Public disclosure provenance & addendum comparison',
    },
    {
      dataClass: 'Superseded source versions & SHA-256 checksums',
      retention: 'Immutable revision log retained with superseded flag',
      basis: 'Change traceability & contradiction review',
    },
    {
      dataClass: 'Community-submitted observations (local drafts)',
      retention: 'Until cleared by user in browser storage (recommended review every 90 days)',
      basis: 'Local citizen verification notebook; separated from official records',
    },
    {
      dataClass: 'Editorial review & correction workflow records',
      retention: 'Audit trail retained locally until user export/reset; published records reviewed annually',
      basis: 'Correction accountability without storing personal submitter identities',
    },
    {
      dataClass: 'Sensitive / PII-containing submissions',
      retention: 'Redacted on intake; raw identifiers are never persisted',
      basis: 'Data minimization & privacy-by-design (DPDP principles)',
    },
  ],
});

export const PRIVACY_SECURITY_CONTROLS = Object.freeze([
  'Client-side PII redaction masks Aadhaar-like 12-digit numbers, PAN identifiers, mobile numbers, email addresses, bank account patterns, and UPI handles before display or storage.',
  'CSV exports neutralize formula injection by prefixing cells beginning with =, +, -, @, tab, or carriage return.',
  'All UI rendering uses escaped React text nodes; no dangerouslySetInnerHTML, innerHTML, eval, or document.write.',
  'Official source links are validated as HTTPS-only; no external network requests or telemetry are sent automatically.',
  'Community submissions and editorial review notes remain strictly separated from official disclosure totals.',
]);

const PII_PATTERNS = [
  { label: '[REDACTED-AADHAAR]', regex: /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g },
  { label: '[REDACTED-PAN]', regex: /\b[A-Z]{5}\d{4}[A-Z]\b/gi },
  { label: '[REDACTED-EMAIL]', regex: /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi },
  { label: '[REDACTED-PHONE]', regex: /(?:\+91[\s-]?)?[6-9]\d{9}\b/g },
  { label: '[REDACTED-UPI]', regex: /\b[a-z0-9._-]{3,}@(okaxis|okhdfcbank|okicici|oksbi|ybl|paytm|upi|ibl)\b/gi },
  { label: '[REDACTED-IFSC]', regex: /\b[A-Z]{4}0[A-Z0-9]{6}\b/g },
  { label: '[REDACTED-ACCOUNT]', regex: /\b(?:a\/c|acct|account)\s*(?:no\.?|#|:)?\s*\d{9,18}\b/gi },
];

export function sanitizeTextForPrivacy(input) {
  if (typeof input !== 'string') return { sanitized: '', redactions: [] };
  let sanitized = input;
  const redactions = [];
  for (const rule of PII_PATTERNS) {
    const matches = sanitized.match(rule.regex);
    if (matches && matches.length > 0) {
      redactions.push({ type: rule.label, count: matches.length });
      sanitized = sanitized.replace(rule.regex, rule.label);
    }
  }
  return { sanitized: sanitized.trim(), redactions };
}

export function createEditorialReviewCase({
  id,
  targetId,
  targetType,
  contractId,
  reason,
  severity = 'medium',
  sensitivityFlags = [],
  notes = '',
  submittedAt = '2026-12-25',
  initialStatus = EDITORIAL_STATUS.PENDING_REVIEW,
}) {
  if (!targetId || !targetType || !reason) {
    throw new Error('Editorial review case requires targetId, targetType, and reason.');
  }
  const cleanNotes = sanitizeTextForPrivacy(notes);
  const cleanReason = sanitizeTextForPrivacy(reason);
  const status = Object.values(EDITORIAL_STATUS).includes(initialStatus)
    ? initialStatus
    : EDITORIAL_STATUS.PENDING_REVIEW;

  return {
    id: id || `ed-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    provenance: PROVENANCE.DERIVED,
    targetId,
    targetType,
    contractId: contractId || null,
    reason: cleanReason.sanitized,
    severity: ['low', 'medium', 'high'].includes(severity) ? severity : 'medium',
    sensitivityFlags: Array.isArray(sensitivityFlags) ? sensitivityFlags : [],
    notes: cleanNotes.sanitized,
    redactionsApplied: [...cleanReason.redactions, ...cleanNotes.redactions],
    status,
    submittedAt: isValidIsoDate(submittedAt) ? submittedAt : '2026-12-25',
    auditTrail: [
      {
        status,
        at: isValidIsoDate(submittedAt) ? submittedAt : '2026-12-25',
        actorRole: 'intake_system',
        note: 'Case created for editorial review.',
      },
    ],
  };
}

export function transitionEditorialReview(reviewCase, { nextStatus, reviewerRole = 'data_editor', resolutionNote = '', decidedAt = '2026-12-25' }) {
  if (!reviewCase) throw new Error('reviewCase is required.');
  const allowed = ALLOWED_EDITORIAL_TRANSITIONS[reviewCase.status] || [];
  if (!allowed.includes(nextStatus)) {
    throw new Error(`Transition from "${reviewCase.status}" to "${nextStatus}" is not allowed.`);
  }
  const cleanNote = sanitizeTextForPrivacy(resolutionNote);
  if (hasUnsupportedVerdictText(cleanNote.sanitized)) {
    throw new Error('Resolution note must not contain unsupported legal or compliance verdict language.');
  }
  return {
    ...reviewCase,
    status: nextStatus,
    auditTrail: [
      ...(reviewCase.auditTrail || []),
      {
        status: nextStatus,
        at: isValidIsoDate(decidedAt) ? decidedAt : '2026-12-25',
        actorRole: reviewerRole,
        note: cleanNote.sanitized || `Status updated to ${EDITORIAL_STATUS_LABELS[nextStatus] || nextStatus}.`,
      },
    ],
  };
}

export function createCommunityObservation({
  id,
  contractId,
  assetId,
  locationId,
  reportingPeriodId,
  category = 'operational_observation',
  summary,
  observedDate,
  value = null,
  unit = null,
  sourceNote = 'Resident visual observation (unverified)',
}) {
  if (!contractId || !summary || !observedDate) {
    throw new Error('Community observation requires contractId, summary, and observedDate.');
  }
  if (!isValidIsoDate(observedDate)) {
    throw new Error('observedDate must be a valid ISO date.');
  }
  if (reportingPeriodId && !isValidReportingPeriodId(reportingPeriodId)) {
    throw new Error('reportingPeriodId must be in YYYY-MM format.');
  }
  const { sanitized, redactions } = sanitizeTextForPrivacy(summary);
  if (hasUnsupportedVerdictText(sanitized)) {
    throw new Error('Observation text must remain factual and avoid unsupported compliance/legal verdicts.');
  }
  const cleanSourceNote = sanitizeTextForPrivacy(sourceNote).sanitized;

  let normalizedValue = null;
  let normalizedUnit = null;
  if (value !== null && value !== '' && value !== undefined) {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) {
      throw new Error('Observation quantity must be a valid number.');
    }
    if (!ALLOWED_UNITS.includes(unit)) {
      throw new Error('Observation quantity must include a supported unit.');
    }
    normalizedValue = parsed;
    normalizedUnit = unit;
  }

  return {
    id: id || `com-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    provenance: PROVENANCE.COMMUNITY,
    verifiedOfficial: false,
    contractId,
    assetId: assetId || null,
    locationId: locationId || null,
    reportingPeriodId: reportingPeriodId || observedDate.slice(0, 7),
    category,
    summary: sanitized,
    observedDate,
    value: normalizedValue,
    unit: normalizedUnit,
    sourceNote: cleanSourceNote,
    redactionsApplied: redactions,
    editorialStatus: redactions.length > 0 ? EDITORIAL_STATUS.HELD_SENSITIVE : EDITORIAL_STATUS.PENDING_REVIEW,
    lastVerifiedDate: observedDate,
  };
}

export function createCorrectionRequest({
  id,
  entityType,
  entityId,
  contractId,
  field,
  currentValue,
  proposedValue,
  unit = '',
  reportingPeriodId = '',
  sourceUrl = '',
  rationale,
  submitterType = 'resident',
  submittedAt = '2026-12-25',
}) {
  if (!entityType || !entityId || !field || !rationale) {
    throw new Error('Correction request requires entityType, entityId, field, and rationale.');
  }
  if (sourceUrl && !isSafeHttpsUrl(sourceUrl)) {
    throw new Error('Correction evidence sourceUrl must use HTTPS.');
  }
  if (reportingPeriodId && !isValidReportingPeriodId(reportingPeriodId)) {
    throw new Error('reportingPeriodId must use YYYY-MM format.');
  }
  const cleanRationale = sanitizeTextForPrivacy(rationale);
  const cleanProposed = sanitizeTextForPrivacy(String(proposedValue ?? ''));
  if (hasUnsupportedVerdictText(cleanRationale.sanitized)) {
    throw new Error('Correction rationale must avoid unsupported legal/compliance verdict language.');
  }
  return {
    id: id || `cor-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    provenance: submitterType === 'authority_notice' && sourceUrl ? PROVENANCE.OFFICIAL : PROVENANCE.COMMUNITY,
    entityType,
    entityId,
    contractId: contractId || null,
    field: String(field).trim(),
    currentValue: String(currentValue ?? ''),
    proposedValue: cleanProposed.sanitized,
    unit: unit ? String(unit).trim() : '',
    reportingPeriodId: reportingPeriodId || null,
    sourceUrl: sourceUrl ? sourceUrl.trim() : null,
    rationale: cleanRationale.sanitized,
    submitterType,
    submittedAt: isValidIsoDate(submittedAt) ? submittedAt : '2026-12-25',
    status: EDITORIAL_STATUS.PENDING_REVIEW,
    redactionsApplied: [...cleanRationale.redactions, ...cleanProposed.redactions],
  };
}

/**
 * Formula-injection safe CSV cell escaping (RFC 4180 + OWASP spreadsheet defense).
 */
export function escapeCsvCell(raw) {
  let str = raw === null || raw === undefined ? '' : String(raw);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCsvExport(rows = [], columns = []) {
  const headerLine = columns.map((col) => escapeCsvCell(col.label)).join(',');
  const dataLines = rows.map((row) =>
    columns.map((col) => escapeCsvCell(typeof col.get === 'function' ? col.get(row) : row[col.key])).join(','),
  );
  return [headerLine, ...dataLines].join('\n');
}

export function buildJsonExport({ dataset, comparisons, healthReport, filters }) {
  return JSON.stringify(
    {
      schemaVersion: SCHEMA_VERSION,
      exportedAt: dataset.asOfDate || '2026-12-25',
      disclaimer:
        'Informational public-record explorer only. Does not issue official certifications, legal entitlement decisions, or compliance verdicts.',
      provenanceLegend: {
        official: 'Sourced from official government/ULB/SPCB portals or structured extracts.',
        derived: 'Deterministic arithmetic comparison generated from official inputs; preserves units.',
        community: 'Resident or civil-society submitted observation; never merged into official metrics.',
      },
      appliedFilters: filters || {},
      officialData: {
        authorities: dataset.authorities,
        locations: dataset.locations,
        assets: dataset.assets,
        contracts: dataset.contracts,
        documents: dataset.documents,
        reportingPeriods: dataset.reportingPeriods,
        performanceDisclosures: dataset.performanceDisclosures,
        inspectionFindings: dataset.inspectionFindings,
        correctiveNotices: dataset.correctiveNotices,
      },
      derivedComparisons: comparisons || [],
      communitySubmissions: {
        observations: dataset.communityObservations,
        correctionRequests: dataset.correctionRequests || [],
      },
      editorialReviews: dataset.editorialReviews || [],
      sourceHealthSummary: healthReport ? healthReport.totals : null,
      retentionPolicy: RETENTION_POLICY,
    },
    null,
    2,
  );
}

export function buildAccessibleSummaryText({ summary, comparisons, communityCount, healthReport }) {
  const lines = [
    'Public State MSW Processing Contract Performance Disclosure Explorer — Accessible Summary',
    'Notice: Informational civic disclosure summary only. No official certification or compliance verdict is issued.',
    '',
    `Contracts shown: ${summary.contractCount}`,
    `Reporting period records — Current: ${summary.currentCount}, Stale: ${summary.staleCount}, Missing: ${summary.missingCount}, Conflicting: ${summary.conflictingCount}`,
    `Source health overall status: ${healthReport?.overallStatus || 'unknown'} (checksum coverage: ${healthReport?.totals?.checksumCoveragePct ?? 0}%)`,
    `Community observations (kept separate from official data): ${communityCount}`,
    '',
    'Comparison rows (official targets vs disclosures vs inspections; units preserved):',
  ];

  for (const row of comparisons.slice(0, 40)) {
    lines.push(
      `- [${row.reportingPeriodId}] ${row.metric}: target ${row.targetValue} ${row.targetUnit}, disclosed ${row.disclosedValue ?? 'missing'} ${row.disclosedUnit}, inspection ${row.inspectionValue ?? 'not recorded'} ${row.inspectionUnit || ''}, status=${row.status}, provenance=${row.provenance}, lastVerified=${row.lastVerifiedDate || 'unverified'}`,
    );
  }
  return lines.join('\n');
}
