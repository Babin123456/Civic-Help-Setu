/**
 * Governance, PII redaction, editorial review state machine, correction intake,
 * retention documentation, and accessible formula-safe exports (#5634).
 */

import { isValidAcademicYear, isValidHttpsUrl, findForbiddenVerdictPhrases } from './models.js';

export const ALLOWED_EDITORIAL_TRANSITIONS = Object.freeze({
  pending_review: Object.freeze([
    'approved_public',
    'contradiction_flagged',
    'held_sensitive',
    'referred_to_authority',
    'withdrawn',
  ]),
  contradiction_flagged: Object.freeze([
    'referred_to_authority',
    'approved_public',
    'held_sensitive',
    'withdrawn',
  ]),
  held_sensitive: Object.freeze(['pending_review', 'approved_public', 'withdrawn']),
  referred_to_authority: Object.freeze([
    'pending_review',
    'approved_public',
    'contradiction_flagged',
    'withdrawn',
  ]),
  approved_public: Object.freeze(['contradiction_flagged', 'held_sensitive', 'withdrawn']),
  withdrawn: Object.freeze([]),
});

export const RETENTION_POLICY = Object.freeze([
  Object.freeze({
    category: 'Official boundary orders & corrigenda extracts',
    retentionPeriod: 'Effective academic year + 7 years',
    rationale: 'Preserve multi-year auditability for sibling admissions, transfer records, and boundary challenges.',
    storageLocation: 'Versioned static repository dataset (read-only client view)',
  }),
  Object.freeze({
    category: 'Superseded document versions & SHA-256 checksums',
    retentionPeriod: 'Immutable revision log',
    rationale: 'Prevent silent overwrites when education departments amend school lists or URLs.',
    storageLocation: 'versionHistory[] array on each official document record',
  }),
  Object.freeze({
    category: 'Local community observations, correction drafts & checklist state',
    retentionPeriod: 'Until cleared by user (90-day personal review recommended)',
    rationale: 'Data minimisation: user notes remain strictly on the device and are never transmitted.',
    storageLocation: 'Browser localStorage (civicbridge_school_boundary_planner_v1)',
  }),
  Object.freeze({
    category: 'Raw personal / child identifiers (Aadhaar, PEN/APAAR, phone, email, home address)',
    retentionPeriod: 'Not retained (redacted immediately on intake)',
    rationale: 'Protect child and family privacy; no child-level records are needed to trace boundary notices.',
    storageLocation: 'Never persisted',
  }),
]);

export const SECURITY_CONTROLS = Object.freeze([
  'Client-side only execution: zero backend writes, telemetry, or automatic government transmissions.',
  'React escaped text rendering only (zero dangerouslySetInnerHTML, innerHTML, eval, or document.write).',
  'HTTPS-only validation on all official order URLs and authority portal links.',
  'Live PII scrubber strips Aadhaar, PAN, phone, email, UPI, IFSC, bank numbers, and student ID patterns on intake.',
  'CSV exports escape leading formula characters (=, +, -, @, tab, CR) with a single quote prefix.',
  'Non-determination guard rejects entitlement/certification keys and wording at ingestion time.',
]);

const PII_PATTERNS = [
  { key: 'bank_account', label: 'Account Number', regex: /\b(?:a\/c|acct|account)[\s:#-]*(?:no\.?[\s:#-]*)?\d{9,18}\b/gi, replacement: '[REDACTED-ACCOUNT]' },
  { key: 'student_id', label: 'Student ID', regex: /\b(?:PEN|APAAR|SRN|SAMAGRA)[\s:#-]*[A-Z0-9-]{6,18}\b/gi, replacement: '[REDACTED-STUDENT-ID]' },
  { key: 'aadhaar', label: 'Aadhaar', regex: /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, replacement: '[REDACTED-AADHAAR]' },
  { key: 'pan', label: 'PAN', regex: /\b[A-Z]{5}\d{4}[A-Z]\b/gi, replacement: '[REDACTED-PAN]' },
  { key: 'email', label: 'Email', regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, replacement: '[REDACTED-EMAIL]' },
  { key: 'phone', label: 'Phone', regex: /(?:\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b/g, replacement: '[REDACTED-PHONE]' },
  { key: 'ifsc', label: 'IFSC', regex: /\b[A-Z]{4}0[A-Z0-9]{6}\b/gi, replacement: '[REDACTED-IFSC]' },
  { key: 'upi', label: 'UPI ID', regex: /\b[a-zA-Z0-9._-]{2,}@(?:upi|ybl|oksbi|okhdfcbank|okicici|paytm|ibl)\b/gi, replacement: '[REDACTED-UPI]' },
];

/**
 * Redact personal and child-sensitive identifiers before display or storage.
 */
export function redactSensitiveText(rawText) {
  if (typeof rawText !== 'string') {
    return { sanitized: '', redactions: [], hadSensitiveData: false };
  }
  let sanitized = rawText;
  const redactions = [];

  for (const rule of PII_PATTERNS) {
    const matches = sanitized.match(rule.regex);
    if (matches && matches.length > 0) {
      redactions.push({ type: rule.key, label: rule.label, count: matches.length });
      sanitized = sanitized.replace(rule.regex, rule.replacement);
    }
  }

  return {
    sanitized,
    redactions,
    hadSensitiveData: redactions.length > 0,
  };
}

/**
 * Transition an editorial review record strictly following ALLOWED_EDITORIAL_TRANSITIONS.
 */
export function transitionEditorialReview(review, nextStatus, { actor = 'local_reviewer', note = '', timestamp = new Date().toISOString() } = {}) {
  if (!review || typeof review !== 'object') {
    return { ok: false, error: 'Review record is required.' };
  }
  const allowed = ALLOWED_EDITORIAL_TRANSITIONS[review.status] || [];
  if (!allowed.includes(nextStatus)) {
    return {
      ok: false,
      error: `Transition "${review.status}" -> "${nextStatus}" is not allowed.`,
    };
  }
  const { sanitized: cleanNote } = redactSensitiveText(note || '');
  const updated = {
    ...review,
    status: nextStatus,
    updatedAt: timestamp,
    auditTrail: [
      ...(Array.isArray(review.auditTrail) ? review.auditTrail : []),
      {
        at: timestamp,
        from: review.status,
        to: nextStatus,
        actor,
        note: cleanNote || `Status moved to ${nextStatus}.`,
      },
    ],
  };
  return { ok: true, review: updated };
}

/**
 * Create a strictly isolated community-submitted observation.
 * Automatically scrubs sensitive identifiers and routes sensitive posts to held_sensitive.
 */
export function createCommunityObservation({ noticeId, locationId, category = 'general_observation', note, timestamp = new Date().toISOString() }) {
  const trimmed = typeof note === 'string' ? note.trim() : '';
  if (trimmed.length < 10) {
    return { ok: false, error: 'Observation note must be at least 10 characters.' };
  }
  if (findForbiddenVerdictPhrases(trimmed).length > 0) {
    return {
      ok: false,
      error: 'Community notes cannot claim guaranteed admission, legal entitlement, or official certification.',
    };
  }

  const { sanitized, redactions, hadSensitiveData } = redactSensitiveText(trimmed);
  const observation = {
    id: `comm-local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    noticeId: noticeId || null,
    locationId: locationId || null,
    submittedAt: timestamp,
    category,
    note: sanitized,
    provenance: 'community',
    verifiedOfficial: false,
    editorialStatus: hadSensitiveData ? 'held_sensitive' : 'pending_review',
    redactionApplied: hadSensitiveData,
    redactionSummary: redactions,
  };

  return { ok: true, observation };
}

/**
 * Create a factual correction request for maintainer review.
 * Official citations MUST include a valid HTTPS source URL.
 */
export function createCorrectionRequest({
  targetEntityId,
  fieldName,
  proposedValue,
  effectiveAcademicYear = '',
  sourceType = 'official_portal_update',
  officialSourceUrl = '',
  rationale,
  timestamp = new Date().toISOString(),
}) {
  if (!targetEntityId || !targetEntityId.trim()) {
    return { ok: false, error: 'Select or enter the notice/document ID being corrected.' };
  }
  if (!fieldName || !fieldName.trim()) {
    return { ok: false, error: 'Specify the field requiring correction.' };
  }
  if (!proposedValue || !proposedValue.trim()) {
    return { ok: false, error: 'Enter the proposed corrected value.' };
  }
  if (effectiveAcademicYear && !isValidAcademicYear(effectiveAcademicYear)) {
    return { ok: false, error: 'Effective academic year must follow YYYY-YY format (e.g. 2027-28).' };
  }
  if (sourceType === 'official_portal_update' && !isValidHttpsUrl(officialSourceUrl)) {
    return { ok: false, error: 'Official correction requests require a valid HTTPS source URL.' };
  }
  if (officialSourceUrl && !isValidHttpsUrl(officialSourceUrl)) {
    return { ok: false, error: 'Source URL must use HTTPS.' };
  }

  const cleanValue = redactSensitiveText(proposedValue.trim());
  const cleanRationale = redactSensitiveText((rationale || '').trim());
  if (cleanRationale.sanitized.length < 10) {
    return { ok: false, error: 'Provide a short factual rationale (at least 10 characters).' };
  }

  const hasSensitive = cleanValue.hadSensitiveData || cleanRationale.hadSensitiveData;
  const request = {
    id: `corr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    targetEntityId: targetEntityId.trim(),
    fieldName: fieldName.trim(),
    proposedValue: cleanValue.sanitized,
    effectiveAcademicYear: effectiveAcademicYear || null,
    sourceType,
    officialSourceUrl: officialSourceUrl ? officialSourceUrl.trim() : null,
    rationale: cleanRationale.sanitized,
    provenance: sourceType === 'official_portal_update' ? 'derived' : 'community',
    verifiedOfficial: false,
    status: hasSensitive ? 'held_sensitive' : 'pending_review',
    redactionApplied: hasSensitive,
    redactionSummary: [...cleanValue.redactions, ...cleanRationale.redactions],
    createdAt: timestamp,
    auditTrail: [
      {
        at: timestamp,
        from: null,
        to: hasSensitive ? 'held_sensitive' : 'pending_review',
        actor: 'correction_intake',
        note: hasSensitive
          ? 'Sensitive identifier redacted automatically; awaiting privacy review.'
          : 'Correction logged locally for maintainer verification.',
      },
    ],
  };

  return { ok: true, request };
}

/**
 * Formula-injection-safe CSV cell escaping (RFC 4180 + spreadsheet guard).
 */
export function escapeCsvCell(value) {
  const str = value === null || value === undefined ? '' : String(value);
  const formulaSafe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(formulaSafe)) {
    return `"${formulaSafe.replace(/"/g, '""')}"`;
  }
  return formulaSafe;
}

/**
 * Export notice/school comparison rows as formula-safe CSV.
 */
export function exportComparisonCsv(rows) {
  const headers = [
    'Notice ID',
    'Order Number',
    'Provenance',
    'Data State',
    'State',
    'District',
    'Ward / Cluster',
    'Effective Academic Year',
    'School / Campus',
    'Grades',
    'Change Type (Derived)',
    'Prior Campus',
    'Last Verified Date',
    'Official Source URL',
    'Checksum (SHA-256)',
    'Authority Contact',
  ];

  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const row of rows || []) {
    lines.push(
      [
        row.noticeId,
        row.orderNumber,
        row.provenance,
        row.dataState,
        row.state,
        row.district,
        row.ward,
        row.effectiveAcademicYear,
        row.schoolName,
        row.gradesCovered,
        row.changeType,
        row.priorCampusLabel,
        row.lastVerifiedDate,
        row.officialSourceUrl,
        row.checksum || row.checksumUnavailableReason || 'unavailable',
        row.enquiryOffice,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  return lines.join('\n');
}

/**
 * Export structured JSON separating official, derived, and community blocks.
 */
export function exportPlannerJson({
  datasetMeta,
  officialRows = [],
  derivedComparison = [],
  communitySubmissions = [],
  correctionRequests = [],
}) {
  return JSON.stringify(
    {
      schemaVersion: datasetMeta?.schemaVersion || '1.0.0',
      exportedAt: new Date().toISOString(),
      disclaimer:
        'Informational boundary notice comparison only. Not an official certification, legal entitlement decision, or automatic government transaction.',
      officialRecords: officialRows,
      derivedComparisons: derivedComparison,
      communitySubmissions: communitySubmissions.map((c) => ({
        ...c,
        provenance: 'community',
        verifiedOfficial: false,
      })),
      localCorrectionRequests: correctionRequests,
    },
    null,
    2
  );
}

/**
 * Export an accessible plain-text family transition brief for printing or sharing.
 */
export function exportFamilyBriefText({ notice, location, comparisonRows = [], enquiryContacts = [], checklist = [] }) {
  const lines = [
    'SCHOOL BOUNDARY TRANSITION BRIEF (INFORMATIONAL ONLY)',
    '====================================================',
    'Disclaimer: Not an official certification, legal entitlement decision, or admission confirmation.',
    'Always verify exact address-level eligibility with the education authority.',
    '',
  ];

  if (notice) {
    lines.push(`Notice: ${notice.title}`);
    lines.push(`Order Number: ${notice.orderNumber}`);
    lines.push(`Effective Academic Year: ${notice.effectiveAcademicYear}`);
    lines.push(`Data State: ${notice.dataState} | Provenance: official | Last Verified: ${notice.lastVerifiedDate}`);
    if (location) {
      lines.push(`Jurisdiction: ${location.state} / ${location.district} / ${location.block} / ${location.ward}`);
    }
    lines.push(`Summary: ${notice.summary}`);
    lines.push(`Transport Advisory: ${notice.transportAdvisory}`);
    lines.push('');
  }

  if (comparisonRows.length > 0) {
    lines.push('AFFECTED SCHOOL MAPPINGS');
    lines.push('------------------------');
    for (const row of comparisonRows) {
      lines.push(
        `- ${row.schoolName} (${row.gradesCovered}) | Change: ${row.changeType} | Source: ${row.officialSourceUrl || 'N/A'} | Verified: ${row.lastVerifiedDate}`
      );
    }
    lines.push('');
  }

  if (enquiryContacts.length > 0) {
    lines.push('OFFICIAL ENQUIRY CONTACTS');
    lines.push('-------------------------');
    for (const cnt of enquiryContacts) {
      lines.push(`- ${cnt.officeName} (${cnt.roleTitle}) | Hours: ${cnt.hours} | Portal: ${cnt.portalUrl}`);
    }
    lines.push('');
  }

  if (checklist.length > 0) {
    lines.push('FAMILY TRANSITION CHECKLIST');
    lines.push('---------------------------');
    for (const item of checklist) {
      lines.push(`[${item.done ? 'x' : ' '}] ${item.label} — ${item.detail}`);
    }
  }

  return lines.join('\n');
}
