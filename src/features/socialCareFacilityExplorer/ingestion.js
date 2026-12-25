import {
  ACTION_STAGES,
  COMPLAINT_PROCESS_STAGES,
  CORRECTION_STATUSES,
  CORRECTION_TYPES,
  DATA_LAYERS,
  DOCUMENT_CATEGORIES,
  ENTITY_TYPES,
  HEALTH_STATUSES,
  INSPECTION_STAGES,
  REQUIRED_ENTITY_FIELDS,
  RETRIEVAL_STATUSES,
  SCHEMA_VERSION,
  SEMVER_PATTERN,
  STANDARD_STAGES,
  SUPPORTED_LEGACY_VERSIONS,
  findForbiddenKeys,
  isOfficialGovernmentUrl,
  isValidIsoDate,
  isValidIsoDateTime,
  migrateRecordToCurrentVersion,
  toTimestampMs,
} from './schemas.js';

export const REVIEW_DUE_DAYS = 120;
export const STALE_THRESHOLD_DAYS = 180;
const DAY_MS = 24 * 60 * 60 * 1000;

export function validateRecord(rawRecord, { allowLegacyMigration = true } = {}) {
  const errors = [];
  const warnings = [];

  if (!rawRecord || typeof rawRecord !== 'object' || Array.isArray(rawRecord)) {
    return {
      valid: false,
      errors: ['Record must be a plain JSON object.'],
      warnings: [],
      normalized: null,
    };
  }

  const forbidden = findForbiddenKeys(rawRecord);
  for (const item of forbidden) {
    if (item.category === 'pii') {
      errors.push(`Forbidden personal/complainant identifier key detected at "${item.path}". Remove all personal identifiers before ingestion.`);
    } else {
      errors.push(`Forbidden rating/certification/legal-decision key detected at "${item.path}". This explorer does not issue facility ratings, accreditations, or legal decisions.`);
    }
  }

  const incomingVersion = rawRecord.schemaVersion || rawRecord.version;
  if (!incomingVersion) {
    errors.push(`Missing schemaVersion (expected "${SCHEMA_VERSION}").`);
  } else if (
    incomingVersion !== SCHEMA_VERSION &&
    !(allowLegacyMigration && SUPPORTED_LEGACY_VERSIONS.includes(incomingVersion))
  ) {
    errors.push(`Unsupported schemaVersion "${incomingVersion}".`);
  }

  let normalized = null;
  if (incomingVersion && (incomingVersion === SCHEMA_VERSION || (allowLegacyMigration && SUPPORTED_LEGACY_VERSIONS.includes(incomingVersion)))) {
    try {
      normalized = migrateRecordToCurrentVersion(rawRecord);
    } catch (err) {
      errors.push(err.message);
    }
  }

  const target = normalized || rawRecord;
  if (!ENTITY_TYPES.includes(target.entityType)) {
    errors.push(`Invalid entityType "${target.entityType}". Expected one of: ${ENTITY_TYPES.join(', ')}.`);
  } else {
    const requiredFields = REQUIRED_ENTITY_FIELDS[target.entityType] || [];
    for (const field of requiredFields) {
      const value = target[field];
      const missing =
        value === undefined ||
        value === null ||
        (typeof value === 'string' && !value.trim());
      if (missing) {
        errors.push(`Missing required field "${field}" for entityType "${target.entityType}".`);
      }
    }
  }

  if (!Object.values(DATA_LAYERS).includes(target.dataLayer)) {
    errors.push(`Invalid dataLayer "${target.dataLayer}". Expected: ${Object.values(DATA_LAYERS).join(', ')}.`);
  }

  if (target.entityType === 'project') {
    if (!STANDARD_STAGES.includes(target.standardStage)) {
      errors.push(`Invalid standardStage "${target.standardStage}".`);
    }
    if (!INSPECTION_STAGES.includes(target.inspectionStage)) {
      errors.push(`Invalid inspectionStage "${target.inspectionStage}".`);
    }
    if (!COMPLAINT_PROCESS_STAGES.includes(target.complaintProcessStage)) {
      errors.push(`Invalid complaintProcessStage "${target.complaintProcessStage}".`);
    }
    if (!ACTION_STAGES.includes(target.actionStage)) {
      errors.push(`Invalid actionStage "${target.actionStage}".`);
    }
  }

  if (target.entityType === 'document' && !DOCUMENT_CATEGORIES.includes(target.category)) {
    errors.push(`Invalid document category "${target.category}".`);
  }

  if (target.entityType === 'status') {
    if (target.isOfficialFinding === true) {
      errors.push('Derived status records must set isOfficialFinding: false.');
    }
    if (!Array.isArray(target.supportingDocumentIds)) {
      errors.push('Status records must supply supportingDocumentIds as an array.');
    } else if (target.supportingDocumentIds.length === 0 && target.availabilityBasis !== 'unavailable') {
      warnings.push('Status record has no linked supporting official documents; verify basis is marked unavailable.');
    }
  }

  const prov = target.provenance;
  if (!prov || typeof prov !== 'object') {
    errors.push('Missing provenance object.');
  } else {
    if (typeof prov.sourceName !== 'string' || !prov.sourceName.trim()) {
      errors.push('Missing provenance.sourceName.');
    }

    if (target.dataLayer === DATA_LAYERS.OFFICIAL) {
      if (!isOfficialGovernmentUrl(prov.sourceUrl)) {
        errors.push('Official records must cite an HTTPS .gov.in or .nic.in provenance.sourceUrl.');
      }
    } else if (prov.sourceUrl && !/^https:\/\//i.test(prov.sourceUrl)) {
      warnings.push('Non-official reference URL should use HTTPS.');
    }

    if (!isValidIsoDate(prov.publishedAt) && !isValidIsoDateTime(prov.publishedAt)) {
      errors.push(`Invalid or missing provenance.publishedAt "${prov.publishedAt}". Expected ISO-8601 date/timestamp.`);
    }
    if (!isValidIsoDateTime(prov.retrievedAt)) {
      errors.push(`Invalid or missing provenance.retrievedAt "${prov.retrievedAt}". Expected ISO-8601 timestamp.`);
    }
    if (!isValidIsoDate(prov.reviewedAt) && !isValidIsoDateTime(prov.reviewedAt)) {
      errors.push(`Invalid or missing provenance.reviewedAt "${prov.reviewedAt}". Expected ISO-8601 date/timestamp.`);
    }

    const pubMs = toTimestampMs(prov.publishedAt);
    const retMs = toTimestampMs(prov.retrievedAt);
    if (pubMs !== null && retMs !== null && retMs < pubMs) {
      errors.push('provenance.retrievedAt cannot be earlier than provenance.publishedAt.');
    }

    if (!SEMVER_PATTERN.test(prov.documentVersion || '')) {
      errors.push(`Invalid provenance.documentVersion "${prov.documentVersion}". Expected semantic version (e.g. 1.0.0).`);
    }

    if (!RETRIEVAL_STATUSES.includes(prov.retrievalStatus)) {
      errors.push(`Invalid provenance.retrievalStatus "${prov.retrievalStatus}".`);
    }
  }

  if (target.entityType === 'authority' && target.grievanceChannelUrl && !/^https:\/\//i.test(target.grievanceChannelUrl)) {
    errors.push('authority.grievanceChannelUrl must use HTTPS.');
  }

  if (target.migratedFromVersion) {
    warnings.push(`Record migrated from legacy schema v${target.migratedFromVersion} to v${SCHEMA_VERSION}.`);
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    normalized: errors.length === 0 ? normalized : null,
  };
}

export function computeRecordDedupeKey(record) {
  const version = record?.provenance?.documentVersion || '0.0.0';
  const series = record?.logicalSeriesId || record?.id || 'unknown';
  const layer = record?.dataLayer || 'unknown';
  return `${record?.entityType || 'unknown'}::${layer}::${series}::${version}`;
}

function stableStringify(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(',')}}`;
}

/**
 * Deterministic 32-bit FNV-1a content fingerprint for duplicate detection
 * across browser and Node environments without requiring Node crypto.
 */
export function computeContentFingerprint(record) {
  const clone = { ...record };
  delete clone.archivedHistory;
  const serialized = stableStringify(clone);
  let hash = 0x811c9dc5;
  for (let i = 0; i < serialized.length; i += 1) {
    hash ^= serialized.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `fnv1a_${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

/**
 * Validates and ingests a batch of candidate records against an existing dataset:
 * - rejects invalid records with reasons
 * - skips exact duplicates (same dedupe key and fingerprint)
 * - archives prior active revision when a new version/update arrives for the same logicalSeriesId
 */
export function ingestRecordsBatch(existingRecords = [], candidateRecords = []) {
  const accepted = [];
  const rejected = [];
  const duplicates = [];
  const superseded = [];
  const migrations = [];

  const byKey = new Map();
  const bySeries = new Map();
  const nextRecords = existingRecords.map((rec) => {
    const copy = {
      ...rec,
      provenance: { ...(rec.provenance || {}) },
      archivedHistory: Array.isArray(rec.archivedHistory) ? [...rec.archivedHistory] : [],
    };
    byKey.set(computeRecordDedupeKey(copy), copy);
    if (copy.logicalSeriesId) {
      bySeries.set(`${copy.entityType}::${copy.dataLayer}::${copy.logicalSeriesId}`, copy);
    }
    return copy;
  });

  candidateRecords.forEach((raw, index) => {
    const result = validateRecord(raw, { allowLegacyMigration: true });
    if (!result.valid) {
      rejected.push({ index, id: raw?.id || null, errors: result.errors, warnings: result.warnings });
      return;
    }

    const rec = {
      ...result.normalized,
      archivedHistory: Array.isArray(result.normalized.archivedHistory)
        ? [...result.normalized.archivedHistory]
        : [],
    };

    if (rec.migratedFromVersion) {
      migrations.push({ id: rec.id, from: rec.migratedFromVersion, to: SCHEMA_VERSION });
    }

    const dedupeKey = computeRecordDedupeKey(rec);
    const incomingFingerprint = computeContentFingerprint(rec);

    if (byKey.has(dedupeKey)) {
      const existing = byKey.get(dedupeKey);
      if (computeContentFingerprint(existing) === incomingFingerprint) {
        duplicates.push({ index, id: rec.id, dedupeKey, reason: 'Exact duplicate record (same series, version, and content fingerprint).' });
        return;
      }
      // Same version string but materially altered payload -> reject unless version is incremented
      rejected.push({
        index,
        id: rec.id,
        errors: [
          `Conflicting payload for existing version "${dedupeKey}". Increment provenance.documentVersion to preserve revision history.`,
        ],
        warnings: result.warnings,
      });
      return;
    }

    const seriesKey = rec.logicalSeriesId ? `${rec.entityType}::${rec.dataLayer}::${rec.logicalSeriesId}` : null;
    if (seriesKey && bySeries.has(seriesKey)) {
      const prior = bySeries.get(seriesKey);
      const archivedSnapshot = {
        ...prior,
        provenance: {
          ...prior.provenance,
          retrievalStatus: 'archived',
          supersededBy: rec.id,
        },
        archivedHistory: undefined,
      };
      delete archivedSnapshot.archivedHistory;

      rec.archivedHistory = [...(prior.archivedHistory || []), archivedSnapshot];
      const replaceIdx = nextRecords.findIndex((r) => r.id === prior.id && r.entityType === prior.entityType);
      if (replaceIdx >= 0) {
        nextRecords[replaceIdx] = rec;
      } else {
        nextRecords.push(rec);
      }
      byKey.set(dedupeKey, rec);
      bySeries.set(seriesKey, rec);
      superseded.push({
        seriesId: rec.logicalSeriesId,
        previousId: prior.id,
        previousVersion: prior.provenance.documentVersion,
        newId: rec.id,
        newVersion: rec.provenance.documentVersion,
      });
      accepted.push({ index, id: rec.id, warnings: result.warnings });
      return;
    }

    nextRecords.push(rec);
    byKey.set(dedupeKey, rec);
    if (seriesKey) bySeries.set(seriesKey, rec);
    accepted.push({ index, id: rec.id, warnings: result.warnings });
  });

  return {
    records: nextRecords,
    report: {
      totalSubmitted: candidateRecords.length,
      acceptedCount: accepted.length,
      rejectedCount: rejected.length,
      duplicateCount: duplicates.length,
      supersededCount: superseded.length,
      migratedCount: migrations.length,
      accepted,
      rejected,
      duplicates,
      superseded,
      migrations,
    },
  };
}

/**
 * Detects cross-source factual conflicts among active official documents
 * tied to the same facility (`projectId`). Conflicts are surfaced visibly
 * without automatically picking a winner.
 */
export function detectRecordConflicts(documents = []) {
  const conflicts = [];
  const activeOfficialByProject = new Map();

  for (const doc of documents) {
    if (doc.dataLayer !== DATA_LAYERS.OFFICIAL) continue;
    const status = doc.provenance?.retrievalStatus;
    if (status === 'archived' || status === 'withdrawn') continue;
    if (!activeOfficialByProject.has(doc.projectId)) {
      activeOfficialByProject.set(doc.projectId, []);
    }
    activeOfficialByProject.get(doc.projectId).push(doc);
  }

  for (const [projectId, docs] of activeOfficialByProject.entries()) {
    const actionClaims = docs.filter((d) => typeof d.reportedActionStage === 'string' && d.reportedActionStage.trim());
    const distinctActionStages = Array.from(new Set(actionClaims.map((d) => d.reportedActionStage)));
    if (distinctActionStages.length > 1) {
      conflicts.push({
        id: `conflict_${projectId}_action_stage`,
        projectId,
        conflictType: 'corrective_action_status_mismatch',
        summary: `Active official documents report conflicting corrective action statuses: ${distinctActionStages.join(' vs ')}.`,
        values: distinctActionStages,
        documentIds: actionClaims.map((d) => d.id),
        documentRefs: actionClaims.map((d) => `${d.referenceNumber} (v${d.provenance.documentVersion})`),
        resolutionState: 'unresolved_flagged',
      });
    }

    const complaintCountClaims = docs.filter((d) => typeof d.reportedOpenComplaints === 'number');
    const distinctCounts = Array.from(new Set(complaintCountClaims.map((d) => d.reportedOpenComplaints)));
    if (distinctCounts.length > 1) {
      conflicts.push({
        id: `conflict_${projectId}_open_complaints`,
        projectId,
        conflictType: 'open_complaint_count_mismatch',
        summary: `Active official disclosures cite different open complaint counts: ${distinctCounts.join(' vs ')}.`,
        values: distinctCounts,
        documentIds: complaintCountClaims.map((d) => d.id),
        documentRefs: complaintCountClaims.map((d) => `${d.referenceNumber} (v${d.provenance.documentVersion})`),
        resolutionState: 'unresolved_flagged',
      });
    }
  }

  return conflicts;
}

/**
 * Classifies source health in strict priority order:
 * missing_provenance -> conflicting -> unavailable -> stale -> review_due_soon -> healthy
 */
export function classifySourceHealth(record, { asOf = new Date().toISOString(), conflicts = [] } = {}) {
  const prov = record?.provenance || {};
  const hasRequiredProvenance =
    Boolean(prov.sourceName) &&
    (record?.dataLayer !== DATA_LAYERS.OFFICIAL || isOfficialGovernmentUrl(prov.sourceUrl)) &&
    (isValidIsoDate(prov.publishedAt) || isValidIsoDateTime(prov.publishedAt)) &&
    isValidIsoDateTime(prov.retrievedAt) &&
    (isValidIsoDate(prov.reviewedAt) || isValidIsoDateTime(prov.reviewedAt)) &&
    SEMVER_PATTERN.test(prov.documentVersion || '');

  if (!hasRequiredProvenance || prov.retrievalStatus === 'missing_provenance') {
    return {
      status: HEALTH_STATUSES.MISSING_PROVENANCE,
      label: 'Missing Provenance',
      reason: 'Required official URL, dates, or semantic document version is incomplete.',
      ageDays: null,
    };
  }

  const projectConflicts = conflicts.filter(
    (c) => c.projectId === record.id || c.projectId === record.projectId || c.documentIds?.includes(record.id)
  );
  if (projectConflicts.length > 0) {
    return {
      status: HEALTH_STATUSES.CONFLICTING,
      label: 'Conflicting Records',
      reason: projectConflicts.map((c) => c.summary).join(' '),
      ageDays: computeReviewAgeDays(prov.reviewedAt, asOf),
      conflictCount: projectConflicts.length,
    };
  }

  if (prov.retrievalStatus === 'unavailable' || prov.retrievalStatus === 'withdrawn') {
    return {
      status: HEALTH_STATUSES.UNAVAILABLE,
      label: prov.retrievalStatus === 'withdrawn' ? 'Source Withdrawn' : 'Source Unavailable',
      reason: 'Official link could not be retrieved or was withdrawn at the latest health check; prior snapshot metadata is retained.',
      ageDays: computeReviewAgeDays(prov.reviewedAt, asOf),
    };
  }

  const ageDays = computeReviewAgeDays(prov.reviewedAt, asOf);
  if (ageDays === null || ageDays < 0) {
    return {
      status: HEALTH_STATUSES.REVIEW_DUE_SOON,
      label: 'Review Date Anomaly',
      reason: 'Review date is in the future relative to the evaluation timestamp.',
      ageDays,
    };
  }

  if (ageDays > STALE_THRESHOLD_DAYS) {
    return {
      status: HEALTH_STATUSES.STALE,
      label: `Stale (>${STALE_THRESHOLD_DAYS}d)`,
      reason: `Last reviewed ${ageDays} days ago, exceeding the ${STALE_THRESHOLD_DAYS}-day freshness window.`,
      ageDays,
    };
  }

  if (ageDays > REVIEW_DUE_DAYS) {
    return {
      status: HEALTH_STATUSES.REVIEW_DUE_SOON,
      label: 'Review Due Soon',
      reason: `Last reviewed ${ageDays} days ago (warning threshold: ${REVIEW_DUE_DAYS} days).`,
      ageDays,
    };
  }

  return {
    status: HEALTH_STATUSES.HEALTHY,
    label: 'Healthy',
    reason: `Provenance verified and reviewed ${ageDays} days ago within the ${REVIEW_DUE_DAYS}-day window.`,
    ageDays,
  };
}

export function computeReviewAgeDays(reviewedAt, asOf) {
  const revMs = toTimestampMs(reviewedAt);
  const nowMs = toTimestampMs(asOf);
  if (revMs === null || nowMs === null) return null;
  return Math.floor((nowMs - revMs) / DAY_MS);
}

export function validateCorrectionSubmission(input) {
  const errors = [];
  if (!input || typeof input !== 'object') {
    return { valid: false, errors: ['Submission must be an object.'] };
  }
  if (!CORRECTION_TYPES.includes(input.correctionType)) {
    errors.push(`Invalid correctionType "${input.correctionType}".`);
  }
  if (!input.targetRecordId || typeof input.targetRecordId !== 'string' || !input.targetRecordId.trim()) {
    errors.push('Select the public facility or document record ID to reference.');
  }
  if (!input.summary || typeof input.summary !== 'string' || input.summary.trim().length < 15) {
    errors.push('Provide a factual description of at least 15 characters (without complainant or resident names).');
  }
  if (input.referenceUrl && !/^https:\/\//i.test(input.referenceUrl.trim())) {
    errors.push('Optional supporting link must begin with https://.');
  }
  return { valid: errors.length === 0, errors };
}

export const ALLOWED_CORRECTION_TRANSITIONS = Object.freeze({
  queued: ['under_review', 'needs_evidence', 'rejected'],
  under_review: ['needs_evidence', 'verified_for_draft', 'rejected'],
  needs_evidence: ['under_review', 'rejected'],
  verified_for_draft: ['under_review', 'rejected'],
  rejected: ['under_review'],
});

export function canTransitionCorrectionStatus(fromStatus, toStatus) {
  if (!CORRECTION_STATUSES.includes(fromStatus) || !CORRECTION_STATUSES.includes(toStatus)) {
    return false;
  }
  return (ALLOWED_CORRECTION_TRANSITIONS[fromStatus] || []).includes(toStatus);
}
