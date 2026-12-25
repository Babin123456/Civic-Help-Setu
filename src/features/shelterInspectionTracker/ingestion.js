import {
  ACTION_DOMAINS,
  ACTION_SEVERITIES,
  ASSET_TYPES,
  AUTHORITY_CATEGORIES,
  DATA_ORIGINS,
  DOCUMENT_KINDS,
  ENTITY_KINDS,
  FORBIDDEN_CERTIFICATION_KEYS,
  FORBIDDEN_PII_KEYS,
  PERIOD_CYCLES,
  RECOMMENDATION_STATES,
  RETRIEVAL_STATES,
  TRACKER_SCHEMA_VERSION,
  VERIFICATION_STATES,
  compareSemver,
  computeRevisionDiff,
  computeSha256Checksum,
  isOfficialGovDomainUrl,
  isSafeHttpsUrl,
  isValidIsoDate,
  isValidSemver,
  isValidSha256Checksum,
  migrateLegacyRecord,
} from './models.js';

export const SOURCE_STALE_DAYS = 180;
export const SOURCE_DUE_SOON_DAYS = 120;
export const ACTION_STALE_DAYS = 90;

const MS_PER_DAY = 86_400_000;

function fnv1aHash(str) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

function canonicalString(value) {
  if (value === null || value === undefined) return String(value);
  if (Array.isArray(value)) return `[${value.map(canonicalString).join(',')}]`;
  if (typeof value === 'object') {
    return `{${Object.keys(value)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonicalString(value[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
}

export function buildDedupeKey(record) {
  const series = record?.logicalSeriesId || record?.id || 'unknown';
  const version = record?.provenance?.documentVersion || '0.0.0';
  return `${record?.entityKind || 'unknown'}::${series}::${version}`;
}

export function computeFingerprint(record) {
  if (!record || typeof record !== 'object') return '00000000';
  const clone = { ...record };
  delete clone.revisionHistory;
  delete clone.migratedFromVersion;
  return fnv1aHash(canonicalString(clone));
}

export function daysElapsed(earlierIso, laterIso) {
  const a = Date.parse(earlierIso);
  const b = Date.parse(laterIso);
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return Math.floor((b - a) / MS_PER_DAY);
}

export function checkDocumentChecksum(record) {
  const recorded = record?.provenance?.checksum;
  if (!recorded) {
    return { status: 'missing', verified: false, expected: null, computed: null };
  }
  if (!isValidSha256Checksum(recorded)) {
    return { status: 'invalid_format', verified: false, expected: recorded, computed: null };
  }
  if (typeof record.contentPayloadText === 'string') {
    const computed = computeSha256Checksum(record.contentPayloadText);
    if (computed === recorded.trim()) {
      return { status: 'verified', verified: true, expected: recorded, computed };
    }
    return { status: 'mismatch', verified: false, expected: recorded, computed };
  }
  return { status: 'unverified_bytes', verified: false, expected: recorded, computed: null };
}

function scanDisallowedKeys(obj, forbiddenSet, prefix = '', found = []) {
  if (!obj || typeof obj !== 'object') return found;
  if (Array.isArray(obj)) {
    obj.forEach((item, idx) => scanDisallowedKeys(item, forbiddenSet, `${prefix}[${idx}]`, found));
    return found;
  }
  for (const key of Object.keys(obj)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (forbiddenSet.has(key)) {
      found.push(path);
    }
    scanDisallowedKeys(obj[key], forbiddenSet, path, found);
  }
  return found;
}

const PII_KEY_SET = new Set(FORBIDDEN_PII_KEYS);
const CERT_KEY_SET = new Set(FORBIDDEN_CERTIFICATION_KEYS);

export function validateTrackerRecord(rawRecord, knownRecords = []) {
  const errors = [];
  const warnings = [];

  if (!rawRecord || typeof rawRecord !== 'object') {
    return { valid: false, errors: ['Record must be a non-null object.'], warnings, record: null };
  }

  const record = migrateLegacyRecord(rawRecord);

  // Check forbidden keys before accepting any payload.
  const piiHits = scanDisallowedKeys(record, PII_KEY_SET);
  if (piiHits.length > 0) {
    errors.push(`Forbidden PII field(s) detected: ${piiHits.join(', ')}.`);
  }
  const certHits = scanDisallowedKeys(record, CERT_KEY_SET);
  if (certHits.length > 0) {
    errors.push(`Out-of-scope certification/ranking field(s) rejected: ${certHits.join(', ')}.`);
  }

  if (record.schemaVersion !== TRACKER_SCHEMA_VERSION) {
    errors.push(`Unsupported schemaVersion "${record.schemaVersion}"; expected "${TRACKER_SCHEMA_VERSION}".`);
  }
  if (!record.id || typeof record.id !== 'string') {
    errors.push('Record id is required.');
  }
  if (!ENTITY_KINDS.includes(record.entityKind)) {
    errors.push(`Invalid entityKind "${record.entityKind}".`);
  }
  if (!DATA_ORIGINS.includes(record.dataOrigin)) {
    errors.push(`Invalid dataOrigin "${record.dataOrigin}".`);
  }

  // Anti-spoofing between dataOrigin and isOfficialFinding.
  if (record.dataOrigin === 'official' && record.isOfficialFinding === false) {
    errors.push('Layer spoofing detected: official records cannot set isOfficialFinding to false.');
  }
  if (record.dataOrigin !== 'official' && record.isOfficialFinding === true) {
    errors.push(`Layer spoofing detected: ${record.dataOrigin} records cannot claim isOfficialFinding=true.`);
  }

  // Provenance validation.
  const prov = record.provenance;
  if (!prov || typeof prov !== 'object') {
    errors.push('Missing provenance object.');
  } else {
    if (!prov.sourceName || typeof prov.sourceName !== 'string') {
      errors.push('provenance.sourceName is required.');
    }
    if (!isValidSemver(prov.documentVersion)) {
      errors.push(`provenance.documentVersion "${prov.documentVersion}" must follow semver (x.y.z).`);
    }
    if (!RETRIEVAL_STATES.includes(prov.retrievalStatus)) {
      errors.push(`Invalid provenance.retrievalStatus "${prov.retrievalStatus}".`);
    }

    if (record.dataOrigin === 'official') {
      if (!isOfficialGovDomainUrl(prov.sourceUrl)) {
        errors.push('Official records require an HTTPS .gov.in or .nic.in provenance.sourceUrl.');
      }
    } else if (prov.sourceUrl && !isSafeHttpsUrl(prov.sourceUrl)) {
      errors.push('provenance.sourceUrl must use HTTPS.');
    }

    if (!isValidIsoDate(prov.publishedAt)) {
      errors.push('provenance.publishedAt must be a valid ISO-8601 date or timestamp.');
    }
    if (!isValidIsoDate(prov.retrievedAt)) {
      errors.push('provenance.retrievedAt must be a valid ISO-8601 date or timestamp.');
    }
    if (prov.lastVerifiedAt && !isValidIsoDate(prov.lastVerifiedAt)) {
      errors.push('provenance.lastVerifiedAt must be a valid ISO-8601 date or timestamp.');
    }

    if (isValidIsoDate(prov.publishedAt) && isValidIsoDate(prov.retrievedAt)) {
      if (Date.parse(prov.retrievedAt) < Date.parse(prov.publishedAt)) {
        errors.push('Chronological error: provenance.retrievedAt cannot precede publishedAt.');
      }
    }
    if (isValidIsoDate(prov.publishedAt) && isValidIsoDate(prov.lastVerifiedAt)) {
      if (Date.parse(prov.lastVerifiedAt) < Date.parse(prov.publishedAt)) {
        errors.push('Chronological error: provenance.lastVerifiedAt cannot precede publishedAt.');
      }
    }
  }

  // Entity-specific schema rules.
  if (record.entityKind === 'authority') {
    if (!record.name) errors.push('Authority name is required.');
    if (!AUTHORITY_CATEGORIES.includes(record.category)) {
      errors.push(`Invalid authority category "${record.category}".`);
    }
    if (!record.state) errors.push('Authority state is required.');
  }

  if (record.entityKind === 'location') {
    if (!record.state || !record.district) {
      errors.push('Location state and district are required.');
    }
    if (!record.administrativeCode) {
      errors.push('Location administrativeCode is required.');
    }
    if (!record.geographicBasisDocumentId) {
      errors.push('Location must cite an official geographicBasisDocumentId.');
    } else if (
      knownRecords.length > 0 &&
      !knownRecords.some((r) => r.id === record.geographicBasisDocumentId && r.entityKind === 'document')
    ) {
      warnings.push(`geographicBasisDocumentId "${record.geographicBasisDocumentId}" not found in current store.`);
    }
  }

  if (record.entityKind === 'reportingPeriod') {
    if (!record.label) errors.push('Reporting period label is required.');
    if (!PERIOD_CYCLES.includes(record.cycle)) {
      errors.push(`Invalid reporting period cycle "${record.cycle}".`);
    }
    if (!isValidIsoDate(record.startDate) || !isValidIsoDate(record.endDate)) {
      errors.push('Reporting period startDate and endDate must be valid ISO dates.');
    } else if (Date.parse(record.endDate) < Date.parse(record.startDate)) {
      errors.push('Reporting period endDate cannot precede startDate.');
    }
  }

  if (record.entityKind === 'asset') {
    if (!record.name) errors.push('Asset name is required.');
    if (!ASSET_TYPES.includes(record.assetType)) {
      errors.push(`Invalid assetType "${record.assetType}".`);
    }
    if (!record.managingAuthorityId) errors.push('Asset managingAuthorityId is required.');
    if (!record.locationId) errors.push('Asset locationId is required.');
  }

  if (record.entityKind === 'document') {
    if (!record.title) errors.push('Document title is required.');
    if (!DOCUMENT_KINDS.includes(record.documentKind)) {
      errors.push(`Invalid documentKind "${record.documentKind}".`);
    }
    if (!record.authorityId) errors.push('Document authorityId is required.');
    const checksumCheck = checkDocumentChecksum(record);
    if (checksumCheck.status === 'mismatch') {
      errors.push('Document checksum mismatch: payload does not match recorded SHA-256 digest.');
    } else if (checksumCheck.status === 'invalid_format') {
      errors.push('Document provenance.checksum must use sha256:<64 hex> format.');
    } else if (checksumCheck.status === 'missing' && record.dataOrigin === 'official') {
      warnings.push('Official document is missing a SHA-256 checksum.');
    }
  }

  if (record.entityKind === 'actionPlan') {
    if (!record.title) errors.push('Action plan title is required.');
    if (!record.assetId) errors.push('Action plan assetId is required.');
    if (!record.inspectionDocumentId) errors.push('Action plan inspectionDocumentId is required.');
    if (!record.responsibleAuthorityId) errors.push('Action plan responsibleAuthorityId is required.');
    if (!ACTION_DOMAINS.includes(record.domain)) {
      errors.push(`Invalid action domain "${record.domain}".`);
    }
    if (!ACTION_SEVERITIES.includes(record.severity)) {
      errors.push(`Invalid action severity "${record.severity}".`);
    }
    if (!RECOMMENDATION_STATES.includes(record.recommendationState)) {
      errors.push(`Invalid recommendationState "${record.recommendationState}".`);
    }
    if (!VERIFICATION_STATES.includes(record.verificationState)) {
      errors.push(`Invalid verificationState "${record.verificationState}".`);
    }
    if (record.targetDate && !isValidIsoDate(record.targetDate)) {
      errors.push('Action plan targetDate must be a valid ISO date.');
    }
    if (record.verificationState === 'verified_closed') {
      const hasFollowUp =
        Array.isArray(record.followUpDocumentIds) && record.followUpDocumentIds.length > 0;
      if (!hasFollowUp) {
        errors.push('Verified closure requires at least one linked followUpDocumentId.');
      }
      if (!isValidIsoDate(record.verifiedClosedAt)) {
        errors.push('Verified closure requires a valid verifiedClosedAt timestamp.');
      }
    }
  }

  return { valid: errors.length === 0, errors, warnings, record };
}

/**
 * Validates, deduplicates, and ingests a batch of records while preserving
 * superseded revisions inside `revisionHistory` with field-level diffs.
 */
export function ingestRecordBatch(existingRecords = [], incomingRecords = []) {
  const working = existingRecords.map((rec) => ({
    ...rec,
    revisionHistory: Array.isArray(rec.revisionHistory) ? [...rec.revisionHistory] : [],
  }));

  const report = {
    accepted: [],
    updated: [],
    skippedDuplicates: [],
    rejected: [],
    revisionDiffs: [],
    warnings: [],
  };

  for (const raw of incomingRecords) {
    const validation = validateTrackerRecord(raw, working);
    if (!validation.valid) {
      report.rejected.push({
        id: raw?.id || 'unknown',
        errors: validation.errors,
      });
      continue;
    }

    const candidate = validation.record;
    if (validation.warnings.length > 0) {
      report.warnings.push({ id: candidate.id, warnings: validation.warnings });
    }

    const candidateKey = buildDedupeKey(candidate);
    const candidateFp = computeFingerprint(candidate);

    // Exact dedupe match on entityKind + logicalSeriesId + version.
    const exactIdx = working.findIndex((r) => buildDedupeKey(r) === candidateKey);
    if (exactIdx !== -1) {
      if (computeFingerprint(working[exactIdx]) === candidateFp) {
        report.skippedDuplicates.push({ id: candidate.id, dedupeKey: candidateKey });
      } else {
        report.rejected.push({
          id: candidate.id,
          errors: [
            `Payload conflict: reuses existing documentVersion ${candidate.provenance.documentVersion} for series ${candidate.logicalSeriesId || candidate.id} with modified content.`,
          ],
        });
      }
      continue;
    }

    // Check for newer revision of the same logicalSeriesId.
    const seriesId = candidate.logicalSeriesId;
    const sameSeriesIdx = seriesId
      ? working.findIndex(
          (r) => r.entityKind === candidate.entityKind && r.logicalSeriesId === seriesId
        )
      : -1;

    if (sameSeriesIdx !== -1) {
      const prior = working[sameSeriesIdx];
      const versionCmp = compareSemver(
        candidate.provenance.documentVersion,
        prior.provenance.documentVersion
      );
      if (Number.isNaN(versionCmp) || versionCmp <= 0) {
        report.rejected.push({
          id: candidate.id,
          errors: [
            `Incoming version ${candidate.provenance.documentVersion} is not newer than active version ${prior.provenance.documentVersion} for series ${seriesId}.`,
          ],
        });
        continue;
      }

      const archivedPrior = {
        ...prior,
        revisionHistory: undefined,
        provenance: {
          ...prior.provenance,
          retrievalStatus: 'archived',
          supersededBy: candidate.id,
        },
      };
      delete archivedPrior.revisionHistory;

      const diffs = computeRevisionDiff(prior, candidate);
      const nextRecord = {
        ...candidate,
        revisionHistory: [...(prior.revisionHistory || []), archivedPrior],
      };

      working[sameSeriesIdx] = nextRecord;
      report.updated.push({
        previousId: prior.id,
        newId: nextRecord.id,
        seriesId,
        version: nextRecord.provenance.documentVersion,
      });
      report.revisionDiffs.push({
        seriesId,
        previousId: prior.id,
        newId: nextRecord.id,
        diffs,
      });
      continue;
    }

    working.push({
      ...candidate,
      revisionHistory: Array.isArray(candidate.revisionHistory) ? candidate.revisionHistory : [],
    });
    report.accepted.push({ id: candidate.id, entityKind: candidate.entityKind });
  }

  return { records: working, report };
}

/**
 * Detects conflicting official disclosures referencing the same actionId.
 * A clean inspection -> follow-up verified closure progression is NOT flagged
 * as a conflict; contradictions across concurrent/follow-up/completion/corrigendum
 * notices on verificationState, recommendationState, or targetDate are flagged
 * side-by-side without automatic resolution.
 */
export function detectDisclosureConflicts(records = []) {
  const claimDocs = records.filter(
    (r) =>
      r.entityKind === 'document' &&
      r.dataOrigin === 'official' &&
      r.provenance?.retrievalStatus === 'active' &&
      Array.isArray(r.actionClaims) &&
      r.actionClaims.length > 0
  );

  const byAction = new Map();
  for (const doc of claimDocs) {
    for (const claim of doc.actionClaims) {
      if (!claim?.actionId) continue;
      if (!byAction.has(claim.actionId)) byAction.set(claim.actionId, []);
      byAction.get(claim.actionId).push({
        documentId: doc.id,
        documentTitle: doc.title,
        documentKind: doc.documentKind,
        authorityId: doc.authorityId,
        publishedAt: doc.provenance?.publishedAt || null,
        sourceUrl: doc.provenance?.sourceUrl || '',
        recommendationState: claim.recommendationState || null,
        verificationState: claim.verificationState || null,
        targetDate: claim.targetDate || null,
      });
    }
  }

  const conflicts = [];
  for (const [actionId, entries] of byAction.entries()) {
    if (entries.length < 2) continue;

    // Exclude baseline inspection/plan claims when later official follow-up cleanly closes.
    const statusEntries = entries.filter(
      (e) =>
        e.documentKind !== 'inspection_record' &&
        e.documentKind !== 'corrective_action_plan'
    );
    const pool = statusEntries.length >= 2 ? statusEntries : [];
    if (pool.length < 2) continue;

    const fields = [];
    const distinctVerification = new Set(pool.map((e) => e.verificationState).filter(Boolean));
    const distinctRecommendation = new Set(pool.map((e) => e.recommendationState).filter(Boolean));
    const distinctTargets = new Set(pool.map((e) => e.targetDate).filter(Boolean));

    if (distinctVerification.size > 1) fields.push('verificationState');
    if (distinctRecommendation.size > 1) fields.push('recommendationState');
    if (distinctTargets.size > 1) fields.push('targetDate');

    if (fields.length > 0) {
      conflicts.push({
        id: `conflict-${actionId}`,
        actionId,
        dataOrigin: 'derived',
        isOfficialFinding: false,
        conflictFields: fields,
        entries: [...pool].sort((a, b) => Date.parse(b.publishedAt || 0) - Date.parse(a.publishedAt || 0)),
      });
    }
  }

  return conflicts;
}

/**
 * Priority-ordered source-health classification:
 * checksum_mismatch -> missing_provenance -> conflicting -> unavailable ->
 * stale (>180d) -> due_soon (121-180d or future anomaly) -> healthy (<=120d).
 */
export function classifySourceHealth(record, asOfIso, conflictRecordIds = new Set()) {
  if (!record || typeof record !== 'object') {
    return { status: 'missing_provenance', label: 'Missing Provenance', daysSinceVerified: null };
  }

  if (record.entityKind === 'document') {
    const checksum = checkDocumentChecksum(record);
    if (checksum.status === 'mismatch' || checksum.status === 'invalid_format') {
      return {
        status: 'checksum_mismatch',
        label: 'Checksum Mismatch',
        daysSinceVerified: null,
      };
    }
  }

  const prov = record.provenance;
  const hasCoreProvenance =
    prov &&
    prov.sourceName &&
    isValidSemver(prov.documentVersion) &&
    isValidIsoDate(prov.publishedAt) &&
    isValidIsoDate(prov.retrievedAt) &&
    (record.dataOrigin !== 'official' || isOfficialGovDomainUrl(prov.sourceUrl));

  if (!hasCoreProvenance) {
    return { status: 'missing_provenance', label: 'Missing Provenance', daysSinceVerified: null };
  }

  if (conflictRecordIds.has(record.id)) {
    return { status: 'conflicting', label: 'Conflicting Disclosures', daysSinceVerified: null };
  }

  if (prov.retrievalStatus === 'unavailable' || prov.retrievalStatus === 'withdrawn') {
    return { status: 'unavailable', label: 'Source Unavailable / Withdrawn', daysSinceVerified: null };
  }

  const refDate = prov.lastVerifiedAt || prov.retrievedAt;
  const age = daysElapsed(refDate, asOfIso);
  if (age === null) {
    return { status: 'missing_provenance', label: 'Missing Verification Date', daysSinceVerified: null };
  }
  if (age < 0) {
    return { status: 'due_soon', label: 'Future Timestamp Anomaly', daysSinceVerified: age };
  }
  if (age > SOURCE_STALE_DAYS) {
    return { status: 'stale', label: `Stale (${age}d since verified)`, daysSinceVerified: age };
  }
  if (age > SOURCE_DUE_SOON_DAYS) {
    return { status: 'due_soon', label: `Review Due Soon (${age}d)`, daysSinceVerified: age };
  }
  return { status: 'healthy', label: `Verified (${age}d ago)`, daysSinceVerified: age };
}

/**
 * Classifies an action plan's operational disclosure state separately from
 * official certification, flagging stale, overdue, unverified, and conflicting items.
 */
export function classifyActionState(
  action,
  asOfIso,
  documentMap = new Map(),
  conflictedActionIds = new Set()
) {
  if (conflictedActionIds.has(action.id)) {
    return { state: 'conflicting_disclosure', label: 'Conflicting Follow-up', isStale: true };
  }
  if (action.verificationState === 'reopened') {
    return { state: 'reopened', label: 'Reopened After Review', isStale: true };
  }

  const inspectionDoc = documentMap.get(action.inspectionDocumentId);
  if (
    action.verificationState === 'unavailable' ||
    inspectionDoc?.provenance?.retrievalStatus === 'unavailable' ||
    inspectionDoc?.provenance?.retrievalStatus === 'withdrawn'
  ) {
    return { state: 'source_unavailable', label: 'Source Unavailable', isStale: true };
  }

  const hasFollowUp =
    Array.isArray(action.followUpDocumentIds) && action.followUpDocumentIds.length > 0;

  if (action.verificationState === 'verified_closed') {
    if (hasFollowUp) {
      return { state: 'verified_closed', label: 'Verified Closed (Documented)', isStale: false };
    }
    return { state: 'missing_follow_up', label: 'Missing Follow-up Doc', isStale: true };
  }

  if (
    action.recommendationState === 'agency_reported_complete' &&
    action.verificationState !== 'verified_closed'
  ) {
    return {
      state: 'agency_claim_unverified',
      label: 'Agency Self-Report (Unverified)',
      isStale: true,
    };
  }

  if (action.targetDate && isValidIsoDate(action.targetDate)) {
    const overdueDays = daysElapsed(action.targetDate, asOfIso);
    if (overdueDays !== null && overdueDays > 0) {
      return {
        state: 'overdue_unverified',
        label: `Overdue (${overdueDays}d) · Unverified`,
        isStale: true,
      };
    }
  }

  const age = daysElapsed(action.provenance?.lastVerifiedAt || action.provenance?.retrievedAt, asOfIso);
  if (age !== null && age > ACTION_STALE_DAYS) {
    return {
      state: 'stale_action',
      label: `Stale Action State (${age}d)`,
      isStale: true,
    };
  }

  if (!hasFollowUp && action.recommendationState !== 'open') {
    return { state: 'missing_follow_up', label: 'No Follow-up Document', isStale: false };
  }

  return { state: 'on_track', label: 'Within Target Window', isStale: false };
}
