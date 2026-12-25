/**
 * Privacy, redaction, and responsible-party guardrails for the
 * Municipal Construction Dust Control Notice and Citizen Evidence Coordination Hub (#5479).
 *
 * Reuses repository-standard helpers:
 * - inspectStringForPII from ../../services/piiLeakageGuardService.js
 * - sanitizePlainText and safeHttpUrl from ../../utils/safeContent.js
 */

import { inspectStringForPII } from '../../services/piiLeakageGuardService.js';
import { sanitizePlainText, safeHttpUrl } from '../../utils/safeContent.js';

const ANY_EMAIL_PATTERN = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/i;
const CREDENTIAL_PATTERN = /\b(?:otp|password|passcode|pin\s*code|aadhaar|pan\s*card|bank\s*account)\b/i;

// Patterns indicating a reporter's home address or precise residential door/flat number
const HOME_ADDRESS_PATTERN =
  /\b(?:flat\s*(?:no\.?|#)|house\s*(?:no\.?|#)|h\.?\s*no\.?|door\s*(?:no\.?|#)|apt\.?\s*(?:no\.?|#)|apartment\s*(?:no\.?|#)|my\s+home|my\s+house|my\s+residence|my\s+flat|ground\s+floor|first\s+floor|second\s+floor|third\s+floor|plot\s*(?:no\.?|#)\s*\d+|building\s*(?:no\.?|#)\s*\d+|bldg\.?\s*(?:no\.?|#)\s*\d+)\b/i;

// Indian vehicle registration / number plate pattern (e.g. DL01AB1234, MH 12 DE 1433)
const NUMBER_PLATE_PATTERN = /\b[A-Z]{2}[\s-]?\d{1,2}[\s-]?[A-Z]{1,3}[\s-]?\d{4}\b/;

// Unverified attribution / accusatory wording blaming a named party without official notice evidence
const UNVERIFIED_PARTY_PATTERN =
  /\b(?:guilty\s+(?:builder|contractor|owner|company)|violator\s+is|illegal\s+(?:builder|contractor)|responsible\s+(?:party|builder|contractor|owner)\s+(?:is|:)|owned\s+by\s+[A-Z]|built\s+by\s+[A-Z])\b/i;

export const REDACTION_CHECKLIST_ITEMS = Object.freeze([
  { key: 'facesRedacted', label: 'No bystander, worker, or resident faces are visible or described' },
  { key: 'homeAddressExcluded', label: 'Reporter home address, flat/house number, and private interiors excluded' },
  { key: 'platesExcluded', label: 'Vehicle number plates and private phone numbers removed or obscured' },
  { key: 'identifiersExcluded', label: 'No Aadhaar, PAN, email, OTP, password, or personal names included' },
]);

/**
 * Inspects a string for PII, credentials, home address leakage, and vehicle plates.
 */
export function inspectPrivacyRisks(text) {
  const clean = sanitizePlainText(text, { max: 2000, multiline: true });
  if (!clean) return { safe: true, issues: [] };

  const issues = [];
  const piiResult = inspectStringForPII(clean);
  if (!piiResult.clean) {
    for (const v of piiResult.violations) {
      issues.push({
        code: v.type,
        message: `Possible personal identifier detected (${v.type.replace(/_/g, ' ').toLowerCase()}). Remove it before saving.`,
      });
    }
  }

  if (ANY_EMAIL_PATTERN.test(clean) && !issues.some((i) => i.code === 'REAL_EMAIL_DETECTED')) {
    issues.push({
      code: 'EMAIL_DETECTED',
      message: 'Remove email addresses to keep coordination summaries anonymous.',
    });
  }

  if (CREDENTIAL_PATTERN.test(clean)) {
    issues.push({
      code: 'SENSITIVE_TERM_DETECTED',
      message: 'Do not include Aadhaar, PAN, OTP, password, or bank account details.',
    });
  }

  if (HOME_ADDRESS_PATTERN.test(clean)) {
    issues.push({
      code: 'HOME_ADDRESS_DETECTED',
      message: 'Remove home address, flat/house/door/plot numbers, or floor details. Use only a public landmark or road corridor.',
    });
  }

  if (NUMBER_PLATE_PATTERN.test(clean)) {
    issues.push({
      code: 'VEHICLE_PLATE_DETECTED',
      message: 'Remove vehicle registration / number plates from public descriptions and summaries.',
    });
  }

  return {
    safe: issues.length === 0,
    issues,
  };
}

/**
 * Ensures reports use neutral language and do not store a named responsible
 * party. A user-cited notice reference is not independent verification.
 */
export function checkPartyAttribution({
  description = '',
  claimedParty = '',
  hasOfficialNoticeReference = false,
}) {
  const cleanClaim = sanitizePlainText(claimedParty, { max: 200, multiline: false });
  const cleanDesc = sanitizePlainText(description, { max: 2000, multiline: true });

  if (cleanClaim) {
    return {
      allowed: false,
      attributionStatus: 'party_name_rejected',
      warnings: [
        'This workspace does not store or publish a named responsible party. A user-entered notice reference does not independently verify an allegation.',
      ],
    };
  }

  if (UNVERIFIED_PARTY_PATTERN.test(cleanDesc)) {
    return {
      allowed: false,
      attributionStatus: 'unverified_observation',
      warnings: [
        'Description appears to attribute fault or ownership. Rephrase using neutral, observable facts; this workspace does not verify party responsibility.',
      ],
    };
  }

  if (hasOfficialNoticeReference) {
    return {
      allowed: true,
      attributionStatus: 'user_cited_notice_reference_unverified',
      warnings: [
        'This notice reference was entered by the user and was not independently verified. No responsible party is identified.',
      ],
    };
  }

  return {
    allowed: true,
    attributionStatus: 'unverified_observation',
    warnings: [],
  };
}

/**
 * Validates that a location uses a privacy-safe public level (landmark/corridor/ward)
 * rather than a home address or flat/house number.
 */
export function validatePrivacySafeLocation(location = {}) {
  const ward = sanitizePlainText(location.ward || '', { max: 80, multiline: false });
  const landmark = sanitizePlainText(location.landmark || '', { max: 140, multiline: false });
  const errors = [];

  if (!landmark || landmark.length < 3) {
    errors.push('Provide a public landmark, road corridor, or intersection (at least 3 characters).');
  }

  const combined = `${ward} ${landmark}`.trim();
  const risk = inspectPrivacyRisks(combined);
  if (!risk.safe) {
    for (const issue of risk.issues) {
      errors.push(issue.message);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    normalized: {
      ward: ward || 'Ward not specified',
      landmark,
    },
  };
}

/**
 * Validates the manual evidence redaction checklist when evidence metadata is attached.
 */
export function validateRedactionChecklist(checklist = {}, evidenceType = 'No evidence attached') {
  const requiresChecklist =
    evidenceType === 'Redacted photo metadata only' ||
    evidenceType === 'Public complaint acknowledgement reference';

  if (!requiresChecklist) {
    return { valid: true, missing: [] };
  }

  const missing = REDACTION_CHECKLIST_ITEMS.filter((item) => !checklist?.[item.key]).map(
    (item) => item.label,
  );

  return {
    valid: missing.length === 0,
    missing,
  };
}

/**
 * Strips reporter-identifying fields so coordination payloads stay anonymous.
 */
export function anonymizeReportFields(raw = {}) {
  const anonymized = { ...raw };
  const strippedKeys = [];
  const sensitiveKeys = [
    'reporterName',
    'reporterEmail',
    'reporterPhone',
    'reporterAddress',
    'homeAddress',
    'houseNumber',
    'flatNumber',
    'aadhaar',
    'pan',
    'voterId',
    'passport',
    'rawImageDataUrl',
    'exifLocation',
  ];

  for (const key of sensitiveKeys) {
    if (Object.hasOwn(anonymized, key) && anonymized[key] !== undefined && anonymized[key] !== '') {
      strippedKeys.push(key);
      delete anonymized[key];
    }
  }

  return {
    data: anonymized,
    strippedKeys,
    isAnonymous: true,
  };
}

/**
 * Redacts common PII tokens from exported plain-text summaries as defence in depth.
 */
export function redactExportText(text) {
  return sanitizePlainText(text, { max: 8000, multiline: true })
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/gi, '[redacted-email]')
    .replace(/(?<!\d)(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}(?!\d)/g, '[redacted-phone]')
    .replace(/\b[2-9]\d{3}\s?\d{4}\s?\d{4}\b/g, '[redacted-id]')
    .replace(/\b[A-Z]{5}[0-9]{4}[A-Z]\b/g, '[redacted-pan]')
    .replace(NUMBER_PLATE_PATTERN, '[redacted-plate]');
}

/**
 * Validates optional external official source URLs.
 */
export function sanitizeOfficialUrl(rawUrl) {
  const safe = safeHttpUrl(rawUrl);
  if (!safe) return '';
  try {
    const parsed = new URL(safe);
    if (parsed.protocol !== 'https:') return '';
    return parsed.href;
  } catch {
    return '';
  }
}
