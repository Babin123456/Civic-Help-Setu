/**
 * Core domain engine for the Municipal Construction Dust Control Notice and
 * Citizen Evidence Coordination Hub (#5479).
 *
 * Covers:
 * - Multi-agency routing across municipal, pollution-control, and construction-site complaints
 * - Advisory freshness / staleness / revocation evaluation
 * - Observation vs measured reading vs user-cited notice-reference separation
 * - Duplicate report detection using normalized location + date + category + fingerprint
 * - Repeat-incident & follow-up lifecycle analysis (acknowledgement, inspection, action, recurrence)
 * - Anonymized coordination summary & low-bandwidth plain-text/JSON export
 */

import {
  ADVISORIES,
  AUTHORITIES,
  AGENCY_CATEGORIES,
  AGENCY_CATEGORY_LABELS,
  EVIDENCE_TYPES,
  ISSUE_CATEGORIES,
  JURISDICTIONS,
  LIFECYCLE_EVENTS,
  RECORD_TYPES,
  RECORD_TYPE_META,
} from './catalog.js';
import {
  anonymizeReportFields,
  checkPartyAttribution,
  inspectPrivacyRisks,
  redactExportText,
  sanitizeOfficialUrl,
  validatePrivacySafeLocation,
  validateRedactionChecklist,
} from './privacy.js';
import { sanitizePlainText } from '../../utils/safeContent.js';

export const STORAGE_KEY = 'civic-help-setu:construction-dust-hub:v1';
export const LOW_BANDWIDTH_MAX_BYTES = 250 * 1024; // 250 KB guidance cap for optional redacted image metadata
export const SCHEMA_VERSION = 1;

export function todayIsoDate() {
  return new Date().toISOString().slice(0, 10);
}

export function isValidIsoDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const ts = Date.parse(`${value}T00:00:00Z`);
  if (!Number.isFinite(ts)) return false;
  return new Date(ts).toISOString().slice(0, 10) === value;
}

function daysBetween(startIso, endIso) {
  const start = Date.parse(`${startIso}T00:00:00Z`);
  const end = Date.parse(`${endIso}T00:00:00Z`);
  return Math.floor((end - start) / 86_400_000);
}

function normalizeToken(value) {
  return sanitizePlainText(value || '', { max: 240, multiline: false })
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Resolves all responsible agencies for a given jurisdiction and issue category.
 * Returns multiple agencies when a complaint spans municipal nuisance, pollution
 * control, and construction-site compliance, plus national backup references.
 */
export function resolveResponsibleAgencies({
  jurisdiction = 'OTHER',
  categoryId = 'uncovered_stockpile',
  includeAllRoles = false,
} = {}) {
  const validJurisdiction = JURISDICTIONS.some((j) => j.id === jurisdiction) ? jurisdiction : 'OTHER';
  const category = ISSUE_CATEGORIES.find((c) => c.id === categoryId) || ISSUE_CATEGORIES[0];
  const targetRoles = includeAllRoles
    ? Object.values(AGENCY_CATEGORIES)
    : category.defaultAgencyRoles;

  const localMatches = AUTHORITIES.filter(
    (a) => a.jurisdiction === validJurisdiction && targetRoles.includes(a.category),
  );

  // Fill any missing agency role from the national baseline without losing provenance
  const matchedRoles = new Set(localMatches.map((a) => a.category));
  const fallbackMatches =
    validJurisdiction === 'OTHER'
      ? []
      : AUTHORITIES.filter(
          (a) => a.jurisdiction === 'OTHER' && targetRoles.includes(a.category) && !matchedRoles.has(a.category),
        );

  const agencies = [...localMatches, ...fallbackMatches].map((a) => ({
    ...a,
    categoryLabel: AGENCY_CATEGORY_LABELS[a.category],
    safeUrl: sanitizeOfficialUrl(a.url),
    provenanceNote: a.publishedDate
      ? `Published ${a.publishedDate} · Checked ${a.lastChecked}`
      : `Publication date unavailable · Checked ${a.lastChecked}`,
    isFallback: a.jurisdiction !== validJurisdiction,
  }));

  const distinctRoles = [...new Set(agencies.map((a) => a.category))];

  return {
    jurisdiction: validJurisdiction,
    category,
    agencies,
    distinctRoles,
    isMultiAgency: distinctRoles.length > 1,
    routingExplanation:
      distinctRoles.length > 1
        ? `This observation may involve ${distinctRoles.length} separate complaint tracks (${distinctRoles
            .map((r) => AGENCY_CATEGORY_LABELS[r])
            .join('; ')}). Authorities may coordinate differently in your city — verify directly.`
        : 'Confirm the active ward or regional office on the linked official portal before filing.',
  };
}

/**
 * Evaluates the freshness / staleness status of an official dust-control advisory
 * relative to a given reference date (default today).
 */
export function evaluateAdvisoryFreshness(advisory, referenceDate = todayIsoDate()) {
  const ref = isValidIsoDate(referenceDate) ? referenceDate : todayIsoDate();

  if (!advisory || typeof advisory !== 'object') {
    return { status: 'unknown', label: 'Verify locally', warning: 'Advisory metadata incomplete.', ageDays: null, isStale: true };
  }

  if (advisory.revokedDate && isValidIsoDate(advisory.revokedDate) && ref >= advisory.revokedDate) {
    return {
      status: 'revoked',
      label: 'Revoked / withdrawn',
      warning: `Withdrawn on ${advisory.revokedDate}. Do not treat these restrictions as currently active — check the official register.`,
      ageDays: daysBetween(advisory.revokedDate, ref),
      isStale: true,
    };
  }

  if (!advisory.lastChecked || !isValidIsoDate(advisory.lastChecked)) {
    return {
      status: 'unknown',
      label: 'Date unverified',
      warning: 'Verification date is missing. Confirm current status directly with the issuing authority.',
      ageDays: null,
      isStale: true,
    };
  }

  const ageDays = daysBetween(advisory.lastChecked, ref);
  if (ageDays < 0) {
    return {
      status: 'unknown',
      label: 'Future check date',
      warning: `Listed check date (${advisory.lastChecked}) is after ${ref}. Verify directly on the official portal.`,
      ageDays,
      isStale: true,
    };
  }

  const maxAgeDays = Number.isFinite(advisory.maxAgeDays) && advisory.maxAgeDays > 0 ? advisory.maxAgeDays : 45;
  if (ageDays > maxAgeDays) {
    return {
      status: 'stale',
      label: 'Stale — re-verify',
      warning: `Last checked ${ageDays} days ago (exceeds ${maxAgeDays}-day review window). Confirm whether this advisory or restriction is still in force.`,
      ageDays,
      isStale: true,
    };
  }

  if (ageDays > Math.floor(maxAgeDays * 0.7)) {
    return {
      status: 'aging',
      label: 'Aging — check updates',
      warning: `Last checked ${ageDays} days ago. Check the official portal for newer revisions.`,
      ageDays,
      isStale: false,
    };
  }

  return {
    status: 'active',
    label: 'Recently checked',
    warning: null,
    ageDays,
    isStale: false,
  };
}

/**
 * Returns official advisories relevant to the selected jurisdiction (plus national baseline),
 * annotated with freshness status and safe URLs.
 */
export function getAdvisoriesForJurisdiction(
  jurisdiction = 'OTHER',
  referenceDate = todayIsoDate(),
  advisoryList = ADVISORIES,
) {
  const validJurisdiction = JURISDICTIONS.some((j) => j.id === jurisdiction) ? jurisdiction : 'OTHER';
  const relevant = advisoryList.filter(
    (a) => a.jurisdiction === validJurisdiction || a.jurisdiction === 'OTHER',
  );

  return relevant.map((advisory) => ({
    ...advisory,
    safeUrl: sanitizeOfficialUrl(advisory.url),
    freshness: evaluateAdvisoryFreshness(advisory, referenceDate),
  }));
}

/**
 * Generates a normalized site key so repeat observations at the same privacy-safe
 * location group together without requiring home addresses or GPS coordinates.
 */
export function buildSiteKey({ jurisdiction = 'OTHER', ward = '', landmark = '' }) {
  return [
    normalizeToken(jurisdiction) || 'other',
    normalizeToken(ward) || 'unspecified',
    normalizeToken(landmark),
  ].join('|');
}

/**
 * Generates a duplicate-detection fingerprint from site + date + category + core text.
 */
export function buildDuplicateFingerprint(report) {
  const siteKey = buildSiteKey({
    jurisdiction: report.jurisdiction,
    ward: report.location?.ward || report.ward,
    landmark: report.location?.landmark || report.landmark,
  });
  const datePart = sanitizePlainText(report.observationDate || '', { max: 10, multiline: false });
  const categoryPart = sanitizePlainText(report.categoryId || '', { max: 60, multiline: false });
  return `${siteKey}::${datePart}::${categoryPart}`;
}

function tokenJaccard(aText, bText) {
  const aTokens = new Set(normalizeToken(aText).split(' ').filter((w) => w.length > 2));
  const bTokens = new Set(normalizeToken(bText).split(' ').filter((w) => w.length > 2));
  if (!aTokens.size && !bTokens.size) return 1;
  if (!aTokens.size || !bTokens.size) return 0;
  let intersection = 0;
  for (const token of aTokens) {
    if (bTokens.has(token)) intersection += 1;
  }
  const union = new Set([...aTokens, ...bTokens]).size;
  return intersection / union;
}

function sanitizeUserNoticeUrl(rawUrl) {
  const safeUrl = sanitizeOfficialUrl(rawUrl);
  if (!safeUrl) return '';
  try {
    const parsed = new URL(safeUrl);
    parsed.username = '';
    parsed.password = '';
    parsed.search = '';
    parsed.hash = '';
    return parsed.href;
  } catch {
    return '';
  }
}

/**
 * Detects exact and near-duplicate reports against existing records.
 */
export function findDuplicateReports(candidate, existingReports = []) {
  const candidateFingerprint = buildDuplicateFingerprint(candidate);
  const candidateSiteKey = buildSiteKey({
    jurisdiction: candidate.jurisdiction,
    ward: candidate.location?.ward || candidate.ward,
    landmark: candidate.location?.landmark || candidate.landmark,
  });
  const candidateDesc = candidate.description || '';

  const matches = [];
  for (const existing of existingReports) {
    if (!existing || (candidate.id && existing.id === candidate.id)) continue;

    const existingFingerprint = existing.duplicateFingerprint || buildDuplicateFingerprint(existing);
    if (existingFingerprint === candidateFingerprint) {
      matches.push({
        reportId: existing.id,
        matchType: 'exact',
        similarity: 1,
        reason: 'Same jurisdiction, ward, landmark, observation date, and issue category.',
      });
      continue;
    }

    const existingSiteKey =
      existing.siteKey ||
      buildSiteKey({
        jurisdiction: existing.jurisdiction,
        ward: existing.location?.ward || existing.ward,
        landmark: existing.location?.landmark || existing.landmark,
      });

    if (
      existingSiteKey === candidateSiteKey &&
      existing.observationDate === candidate.observationDate &&
      existing.categoryId === candidate.categoryId
    ) {
      matches.push({
        reportId: existing.id,
        matchType: 'exact',
        similarity: 1,
        reason: 'Same privacy-safe location, date, and category.',
      });
      continue;
    }

    if (
      existingSiteKey === candidateSiteKey &&
      existing.categoryId === candidate.categoryId &&
      isValidIsoDate(existing.observationDate) &&
      isValidIsoDate(candidate.observationDate) &&
      Math.abs(daysBetween(existing.observationDate, candidate.observationDate)) <= 1 &&
      tokenJaccard(candidateDesc, existing.description || '') >= 0.5
    ) {
      const similarity = Number(tokenJaccard(candidateDesc, existing.description || '').toFixed(2));
      matches.push({
        reportId: existing.id,
        matchType: 'near_duplicate',
        similarity,
        reason: 'Same site and category within 1 day with closely matching observation text.',
      });
    }
  }

  return {
    isDuplicate: matches.length > 0,
    matches,
  };
}

/**
 * Validates optional measured-reading metadata so readings are clearly separated
 * from citizen observations.
 */
function validateMeasuredReading(reading = {}) {
  const stationId = sanitizePlainText(reading.stationId || '', { max: 80, multiline: false });
  const parameter = sanitizePlainText(reading.parameter || '', { max: 30, multiline: false });
  const unit = sanitizePlainText(reading.unit || '', { max: 20, multiline: false });
  const numericValue = Number(reading.value);
  const errors = [];

  if (!stationId) errors.push('Monitoring station or sensor ID is required for a measured reading reference.');
  if (!['PM2.5', 'PM10', 'AQI'].includes(parameter)) errors.push('Select PM2.5, PM10, or AQI for measured readings.');
  if (!Number.isFinite(numericValue) || numericValue < 0 || numericValue > 5000) {
    errors.push('Provide a valid non-negative measurement value.');
  }
  if (!unit) errors.push('Specify the measurement unit (e.g., ug/m3 or AQI index).');

  return {
    valid: errors.length === 0,
    errors,
    normalized: errors.length
      ? null
      : {
          stationId,
          parameter,
          value: numericValue,
          unit,
          sourceStatus: reading.sourceStatus === 'official_station' ? 'official_station' : 'indicative_unverified',
        },
  };
}

/**
 * Validates a user-cited notice reference. This is metadata supplied by the
 * reporter and is never treated as independently verified by the hub.
 */
function validateOfficialNotice(notice = {}) {
  const issuingAuthority = sanitizePlainText(notice.issuingAuthority || '', { max: 140, multiline: false });
  const referenceNumber = sanitizePlainText(notice.referenceNumber || '', { max: 80, multiline: false });
  const noticeDate = sanitizePlainText(notice.noticeDate || '', { max: 10, multiline: false });
  const sourceUrl = sanitizeUserNoticeUrl(notice.sourceUrl || '');
  const errors = [];

  if (!issuingAuthority) errors.push('Issuing authority is required for an official notice reference.');
  if (!referenceNumber) errors.push('Official notice or order reference number is required.');
  if (!isValidIsoDate(noticeDate)) errors.push('Valid official notice date (YYYY-MM-DD) is required.');
  if (notice.sourceUrl && !sourceUrl) {
    errors.push('Official source URL must be a valid https:// link.');
  }

  return {
    valid: errors.length === 0,
    errors,
    normalized: errors.length
      ? null
      : {
          issuingAuthority,
          referenceNumber,
          noticeDate,
          sourceUrl: sourceUrl || null,
          sourceVerificationStatus: 'user_cited_not_independently_verified',
        },
  };
}

/**
 * Creates a validated, privacy-safe, anonymized report entry.
 * Returns { ok: false, errors, warnings, duplicateCheck } on validation failure.
 */
export function createCoordinationReport(input = {}, existingReports = [], options = {}) {
  const { data: safeInput, strippedKeys } = anonymizeReportFields(input);
  const errors = [];
  const warnings = [];
  const refDate = isValidIsoDate(options.today) ? options.today : todayIsoDate();

  const jurisdiction = JURISDICTIONS.some((j) => j.id === safeInput.jurisdiction)
    ? safeInput.jurisdiction
    : 'OTHER';

  const category = ISSUE_CATEGORIES.find((c) => c.id === safeInput.categoryId);
  if (!category) errors.push('Select a valid construction dust or debris category.');

  const recordType = Object.values(RECORD_TYPES).includes(safeInput.recordType)
    ? safeInput.recordType
    : RECORD_TYPES.OBSERVATION;

  const observationDate = sanitizePlainText(safeInput.observationDate || '', { max: 10, multiline: false });
  if (!isValidIsoDate(observationDate)) {
    errors.push('Provide a valid observation date (YYYY-MM-DD).');
  } else if (observationDate > refDate) {
    errors.push('Observation date cannot be in the future.');
  }

  const locationCheck = validatePrivacySafeLocation({
    ward: safeInput.ward ?? safeInput.location?.ward,
    landmark: safeInput.landmark ?? safeInput.location?.landmark,
  });
  if (!locationCheck.valid) errors.push(...locationCheck.errors);

  const description = sanitizePlainText(safeInput.description || '', { max: 1200, multiline: true });
  if (description.length < 10) {
    errors.push('Describe the observable condition neutrally (at least 10 characters).');
  }
  const descPrivacy = inspectPrivacyRisks(description);
  if (!descPrivacy.safe) {
    errors.push(...descPrivacy.issues.map((i) => i.message));
  }

  const evidenceType = EVIDENCE_TYPES.includes(safeInput.evidenceType)
    ? safeInput.evidenceType
    : 'Text-only note (low bandwidth)';

  const redactionCheck = validateRedactionChecklist(safeInput.redactionChecklist, evidenceType);
  if (!redactionCheck.valid) {
    errors.push(
      `Confirm evidence redaction checks before saving: ${redactionCheck.missing.join('; ')}.`,
    );
  }

  let measuredReading = null;
  if (recordType === RECORD_TYPES.MEASURED_READING) {
    const readingCheck = validateMeasuredReading(safeInput.measuredReading);
    if (!readingCheck.valid) errors.push(...readingCheck.errors);
    else measuredReading = readingCheck.normalized;
  }

  let officialNotice = null;
  if (recordType === RECORD_TYPES.OFFICIAL_NOTICE) {
    const noticeCheck = validateOfficialNotice(safeInput.officialNotice);
    if (!noticeCheck.valid) errors.push(...noticeCheck.errors);
    else officialNotice = noticeCheck.normalized;
  }

  const hasOfficialNoticeReference =
    recordType === RECORD_TYPES.OFFICIAL_NOTICE && Boolean(officialNotice);
  const partyCheck = checkPartyAttribution({
    description,
    claimedParty: safeInput.claimedParty || '',
    hasOfficialNoticeReference,
  });
  if (!partyCheck.allowed) {
    errors.push(...partyCheck.warnings);
  } else if (partyCheck.warnings.length) {
    warnings.push(...partyCheck.warnings);
  }

  const eventKind = LIFECYCLE_EVENTS.includes(safeInput.eventKind)
    ? safeInput.eventKind
    : 'Observed';

  const optionalAttachmentBytes = Number(safeInput.attachmentSizeBytes || 0);
  if (Number.isFinite(optionalAttachmentBytes) && optionalAttachmentBytes > LOW_BANDWIDTH_MAX_BYTES) {
    warnings.push(
      `Attachment (${Math.round(optionalAttachmentBytes / 1024)} KB) exceeds the ${Math.round(
        LOW_BANDWIDTH_MAX_BYTES / 1024,
      )} KB low-bandwidth guideline. Consider text-only summary or a smaller redacted image.`,
    );
  }

  const draftCandidate = {
    jurisdiction,
    location: locationCheck.normalized,
    observationDate,
    categoryId: category?.id || '',
    description,
  };
  const duplicateCheck = findDuplicateReports(draftCandidate, existingReports);
  if (duplicateCheck.isDuplicate && !safeInput.allowDuplicateRecord) {
    errors.push(
      'A matching or near-duplicate report already exists for this site, date, and category. Review the existing entry or log a follow-up event instead.',
    );
  } else if (duplicateCheck.isDuplicate && safeInput.allowDuplicateRecord) {
    warnings.push('Saved as a linked duplicate reference for audit comparison.');
  }

  if (errors.length) {
    return {
      ok: false,
      errors,
      warnings,
      duplicateCheck,
      strippedKeys,
    };
  }

  const routing = resolveResponsibleAgencies({ jurisdiction, categoryId: category.id });
  const siteKey = buildSiteKey({
    jurisdiction,
    ward: locationCheck.normalized.ward,
    landmark: locationCheck.normalized.landmark,
  });
  const duplicateFingerprint = buildDuplicateFingerprint(draftCandidate);
  const id =
    safeInput.id ||
    `dust-${observationDate.replace(/-/g, '')}-${String(existingReports.length + 1).padStart(3, '0')}-${Math.random()
      .toString(36)
      .slice(2, 6)}`;

  const report = {
    id,
    schemaVersion: SCHEMA_VERSION,
    createdAt: new Date().toISOString(),
    jurisdiction,
    siteKey,
    location: locationCheck.normalized,
    observationDate,
    categoryId: category.id,
    categoryLabel: category.label,
    recordType,
    recordTypeLabel: RECORD_TYPE_META[recordType].label,
    description,
    evidenceType,
    lowBandwidthMode: Boolean(safeInput.lowBandwidthMode),
    redactionConfirmed: Boolean(redactionCheck.valid),
    isAnonymous: true,
    strippedIdentityFields: strippedKeys,
    attributionStatus: partyCheck.attributionStatus,
    // Older local records may contain a party field. New records never retain it.
    claimedParty: null,
    measuredReading,
    officialNotice,
    mitigationChecks: Array.isArray(safeInput.mitigationChecks)
      ? safeInput.mitigationChecks.filter((item) => typeof item === 'string').slice(0, 12)
      : [],
    agencyIds: routing.agencies.map((a) => a.id),
    isMultiAgency: routing.isMultiAgency,
    duplicateFingerprint,
    duplicateOf: duplicateCheck.matches[0]?.reportId || null,
    timeline: [
      {
        id: `${id}-ev-1`,
        date: observationDate,
        event: eventKind,
        note: sanitizePlainText(safeInput.eventNote || description.slice(0, 220), {
          max: 300,
          multiline: false,
        }),
        evidenceType,
      },
    ],
  };

  return {
    ok: true,
    report,
    warnings,
    duplicateCheck,
    strippedKeys,
  };
}

/**
 * Adds a follow-up event (acknowledgement, inspection, action, closure, or repeat
 * observation) to an existing report timeline without overwriting history.
 */
export function addTimelineEvent(report, eventInput = {}, referenceDate = todayIsoDate()) {
  if (!report || !Array.isArray(report.timeline)) {
    return { ok: false, errors: ['Invalid report record.'] };
  }
  const refDate = isValidIsoDate(referenceDate) ? referenceDate : todayIsoDate();
  const date = sanitizePlainText(eventInput.date || refDate, { max: 10, multiline: false });
  const event = LIFECYCLE_EVENTS.includes(eventInput.event) ? eventInput.event : null;
  const note = sanitizePlainText(eventInput.note || '', { max: 400, multiline: false });
  const evidenceType = EVIDENCE_TYPES.includes(eventInput.evidenceType)
    ? eventInput.evidenceType
    : 'Text-only note (low bandwidth)';

  const errors = [];
  if (!event) errors.push('Select a valid follow-up event type.');
  if (!isValidIsoDate(date)) errors.push('Provide a valid follow-up date (YYYY-MM-DD).');
  if (isValidIsoDate(date) && date > refDate) errors.push('Follow-up date cannot be in the future.');

  const privacyCheck = inspectPrivacyRisks(note);
  if (!privacyCheck.safe) errors.push(...privacyCheck.issues.map((i) => i.message));

  const duplicateEvent = report.timeline.some(
    (entry) => entry.date === date && entry.event === event && normalizeToken(entry.note) === normalizeToken(note),
  );
  if (duplicateEvent) {
    errors.push('This exact follow-up event is already recorded on the timeline.');
  }

  if (errors.length) return { ok: false, errors };

  const nextTimeline = [
    ...report.timeline,
    {
      id: `${report.id}-ev-${report.timeline.length + 1}`,
      date,
      event,
      note: note || `${event} recorded.`,
      evidenceType,
    },
  ].sort((a, b) => a.date.localeCompare(b.date) || LIFECYCLE_EVENTS.indexOf(a.event) - LIFECYCLE_EVENTS.indexOf(b.event));

  return {
    ok: true,
    report: {
      ...report,
      timeline: nextTimeline,
    },
  };
}

/**
 * Analyzes a site's reports and timeline events to classify repeat incidents,
 * post-action recurrence, acknowledgement/inspection status, and next guidance.
 */
export function analyzeRepeatIncidents(reports = []) {
  const bySite = new Map();
  for (const report of reports) {
    const key = report.siteKey || buildSiteKey({
      jurisdiction: report.jurisdiction,
      ward: report.location?.ward,
      landmark: report.location?.landmark,
    });
    if (!bySite.has(key)) bySite.set(key, []);
    bySite.get(key).push(report);
  }

  const summaries = [];
  for (const [siteKey, siteReports] of bySite.entries()) {
    const allEvents = siteReports
      .flatMap((r) => (Array.isArray(r.timeline) ? r.timeline : []))
      .sort((a, b) => a.date.localeCompare(b.date) || LIFECYCLE_EVENTS.indexOf(a.event) - LIFECYCLE_EVENTS.indexOf(b.event));

    const observationDates = new Set(
      allEvents
        .filter((e) => e.event === 'Observed' || e.event === 'Repeat observation')
        .map((e) => e.date),
    );
    const clearEvents = allEvents.filter((e) => e.event === 'No visible dust observed');
    const lastClearDate = clearEvents.at(-1)?.date || null;
    const ackReceived = allEvents.some((e) => e.event === 'Acknowledgement received');
    const inspected = allEvents.some((e) => e.event === 'Inspection scheduled or reported');
    const actionEvents = allEvents.filter(
      (e) => e.event === 'Action taken reported' || e.event === 'Closure or notice reported',
    );
    const lastActionDate = actionEvents.at(-1)?.date || null;
    const obsDatesSorted = [...observationDates].sort();
    const lastObservationDate = obsDatesSorted.at(-1) || null;
    const duplicateCount = siteReports.filter((r) => Boolean(r.duplicateOf)).length;

    const isRepeatIncident = observationDates.size > 1;
    const recurredAfterAction = Boolean(lastActionDate && lastObservationDate && lastObservationDate > lastActionDate);
    const sameDayConflict = Boolean(lastClearDate && observationDates.has(lastClearDate));

    let status = 'initial_observation';
    let recommendation =
      'Submit through the relevant official municipal and/or pollution-control channel. Keep your acknowledgement reference private.';

    if (sameDayConflict) {
      status = 'conflicting_observations';
      recommendation =
        'Dust and "no visible dust" were both logged on the same date. Re-check dates and notes before escalating.';
    } else if (recurredAfterAction) {
      status = 'recurred_after_action';
      recommendation =
        'Repeat dust observation logged after a reported action or closure. Request a fresh inspection and reference the earlier complaint number privately.';
    } else if (isRepeatIncident && !lastActionDate) {
      status = 'repeat_open';
      recommendation =
        'Repeat incident across multiple dates with no reported action yet. Ask the authority to link the dated observations under one inspection.';
    } else if (lastActionDate && lastClearDate && lastClearDate >= lastActionDate) {
      status = 'clear_after_action';
      recommendation =
        'No visible dust was observed after the reported action. Keep the log for comparison — this is not verified statutory compliance.';
    } else if (lastActionDate) {
      status = 'action_reported_unverified';
      recommendation =
        'Action or closure was reported. Log a later public-area observation to confirm whether dust conditions changed.';
    } else if (inspected) {
      status = 'inspection_reported';
      recommendation =
        'Inspection logged. Follow up for written action status through the official complaint tracker.';
    } else if (ackReceived) {
      status = 'acknowledged';
      recommendation =
        'Acknowledgement recorded. Check official status periodically and log repeat observations if conditions persist.';
    }

    const sample = siteReports[0];
    summaries.push({
      siteKey,
      jurisdiction: sample.jurisdiction,
      location: sample.location,
      reportCount: siteReports.length,
      duplicateCount,
      observationDays: observationDates.size,
      isRepeatIncident,
      recurredAfterAction,
      sameDayConflict,
      ackReceived,
      inspected,
      actionReported: Boolean(lastActionDate),
      lastObservationDate,
      lastActionDate,
      lastClearDate,
      status,
      recommendation,
    });
  }

  return summaries;
}

/**
 * Separates counts strictly by evidence classification so citizen observations
 * are never mixed into measured pollution readings or portrayed as confirmed
 * violation findings.
 */
export function categorizeRecordCounts(reports = []) {
  return {
    observations: reports.filter((r) => r.recordType === RECORD_TYPES.OBSERVATION).length,
    measuredReadings: reports.filter((r) => r.recordType === RECORD_TYPES.MEASURED_READING).length,
    noticeReferences: reports.filter((r) => r.recordType === RECORD_TYPES.OFFICIAL_NOTICE).length,
  };
}

/**
 * Builds an anonymized, low-bandwidth plain-text coordination summary ready to copy
 * or share without exposing reporter identity, home addresses, or unverified accusations.
 */
export function buildAnonymizedSummary(report, referenceDate = todayIsoDate()) {
  const routing = resolveResponsibleAgencies({
    jurisdiction: report.jurisdiction,
    categoryId: report.categoryId,
  });
  const advisories = getAdvisoriesForJurisdiction(report.jurisdiction, referenceDate);
  const typeMeta = RECORD_TYPE_META[report.recordType] || RECORD_TYPE_META[RECORD_TYPES.OBSERVATION];

  const lines = [
    'MUNICIPAL CONSTRUCTION DUST COORDINATION SUMMARY (ANONYMIZED)',
    `Prepared: ${referenceDate} | Record ID: ${report.id}`,
    `Classification: ${typeMeta.label} (${typeMeta.badge})`,
    `Attribution status: ${report.attributionStatus === 'user_cited_notice_reference_unverified' ? 'User-cited notice reference — not independently verified; responsible party not identified' : 'Unverified observation — responsible party not identified'}`,
    '',
    `Location (privacy-safe): ${report.jurisdiction} · ${report.location.ward} · ${report.location.landmark}`,
    `Observation date: ${report.observationDate}`,
    `Issue category: ${report.categoryLabel}`,
    `Evidence type: ${report.evidenceType}`,
    `Description: ${redactExportText(report.description)}`,
  ];

  if (report.measuredReading) {
    lines.push(
      `Measured reading reference: ${report.measuredReading.parameter} ${report.measuredReading.value} ${report.measuredReading.unit} (Station: ${report.measuredReading.stationId}, Status: ${report.measuredReading.sourceStatus})`,
    );
  }
  if (report.officialNotice) {
    lines.push(
      `User-cited notice reference (not independently verified): ${report.officialNotice.issuingAuthority} · Ref ${report.officialNotice.referenceNumber} (${report.officialNotice.noticeDate})${report.officialNotice.sourceUrl ? ` · Source: ${report.officialNotice.sourceUrl}` : ''}`,
    );
  }

  lines.push(
    '',
    'Follow-up timeline:',
    ...(report.timeline || []).map(
      (ev) => `- ${ev.date} · ${ev.event} · ${redactExportText(ev.note)} (${ev.evidenceType})`,
    ),
    '',
    'Potential responsible authorities (verify locally):',
    ...routing.agencies.map(
      (a) => `- [${a.categoryLabel}] ${a.name} · ${a.safeUrl} (${a.provenanceNote})`,
    ),
    '',
    'Published advisories checked:',
    ...advisories.map(
      (adv) => `- ${adv.title} [${adv.freshness.label}] · ${adv.authority} · Published ${adv.publishedDate || 'unavailable'} · Effective ${adv.effectiveDate || 'verify locally'} · Checked ${adv.lastChecked} · Source: ${adv.safeUrl || 'unavailable'}`,
    ),
    '',
    'Disclaimer: Civic Help Setu does not submit complaints or confirm violations. Do not add reporter home address, faces, Aadhaar, PAN, OTP, or phone numbers.',
  );

  return lines.join('\n');
}

export function loadStoredReports(storage = globalThis?.localStorage) {
  if (!storage || typeof storage.getItem !== 'function') return [];
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item) => item && typeof item.id === 'string' && Array.isArray(item.timeline));
  } catch {
    return [];
  }
}

export function saveStoredReports(reports, storage = globalThis?.localStorage) {
  if (!storage || typeof storage.setItem !== 'function') return false;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(reports.slice(0, 50)));
    return true;
  } catch {
    return false;
  }
}
