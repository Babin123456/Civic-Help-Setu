import {
  COMMISSIONING_STAGES,
  COMPLETION_STAGES,
  CONNECTION_STAGES,
  DATA_LAYERS,
  DOCUMENT_CATEGORIES,
  ENTITY_TYPES,
  HEALTH_STATUSES,
  RETRIEVAL_STATUSES,
  SANCTION_STAGES,
  SCHEMA_VERSION,
  SUPPORTED_LEGACY_VERSIONS,
  WARD_SERVICE_STAGES,
  compareSemver,
  findForbiddenKeys,
  isOfficialGovernmentUrl,
  isSafeHttpUrl,
  isValidIsoDateTime,
  isValidSemver,
  migrateRecordToCurrentVersion,
  parseTimestampMs,
} from './schemas.js';

export const STALE_AFTER_DAYS = 180;
export const REVIEW_DUE_SOON_DAYS = 120;
const MS_PER_DAY = 86_400_000;

function canonicalize(value) {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (!value || typeof value !== 'object') return value;
  const sorted = {};
  Object.keys(value)
    .sort()
    .forEach((key) => {
      if (key === 'archivedHistory' || key === 'contentFingerprint') return;
      sorted[key] = canonicalize(value[key]);
    });
  return sorted;
}

/**
 * Deterministic FNV-1a content fingerprint used for duplicate detection and
 * immutable-version collision checks.
 */
export function computeContentFingerprint(record) {
  const serialized = JSON.stringify(canonicalize(record));
  let hash = 2166136261;
  for (let i = 0; i < serialized.length; i += 1) {
    hash ^= serialized.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `fnv1a-${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

export function computeRecordDedupeKey(record) {
  const series = record.logicalSeriesId || record.id || '';
  const version = record.provenance?.documentVersion || '0.0.0';
  return `${record.entityType || 'unknown'}::${series}::${version}`;
}

function validateProvenance(record, errors) {
  const prov = record.provenance;
  if (!prov || typeof prov !== 'object') {
    errors.push('Missing provenance object.');
    return;
  }
  if (!prov.sourceName || typeof prov.sourceName !== 'string' || !prov.sourceName.trim()) {
    errors.push('provenance.sourceName is required.');
  }
  if (record.dataLayer === DATA_LAYERS.OFFICIAL) {
    if (!isOfficialGovernmentUrl(prov.sourceUrl)) {
      errors.push(
        'Official records require an HTTPS government domain URL (.gov.in, .nic.in, .gov, or .nic).'
      );
    }
  } else if (prov.sourceUrl && !isSafeHttpUrl(prov.sourceUrl)) {
    errors.push('provenance.sourceUrl must use https:// or http://.');
  }

  if (!isValidIsoDateTime(prov.publishedAt)) {
    errors.push('provenance.publishedAt must be a valid ISO-8601 date or timestamp.');
  }
  if (!isValidIsoDateTime(prov.retrievedAt)) {
    errors.push('provenance.retrievedAt must be a valid ISO-8601 date or timestamp.');
  }
  if (prov.reviewedAt && !isValidIsoDateTime(prov.reviewedAt)) {
    errors.push('provenance.reviewedAt must be a valid ISO-8601 date or timestamp.');
  }
  if (isValidIsoDateTime(prov.publishedAt) && isValidIsoDateTime(prov.retrievedAt)) {
    if (parseTimestampMs(prov.retrievedAt) < parseTimestampMs(prov.publishedAt)) {
      errors.push('provenance.retrievedAt cannot be earlier than provenance.publishedAt.');
    }
  }
  if (!isValidSemver(prov.documentVersion)) {
    errors.push('provenance.documentVersion must be a semantic version (e.g. 1.0.0).');
  }
  if (!RETRIEVAL_STATUSES.includes(prov.retrievalStatus)) {
    errors.push(`provenance.retrievalStatus must be one of: ${RETRIEVAL_STATUSES.join(', ')}.`);
  }
}

export function validateRecord(record) {
  const errors = [];
  const warnings = [];

  if (!record || typeof record !== 'object') {
    return { ok: false, errors: ['Record must be an object.'], warnings };
  }

  if (
    record.schemaVersion !== SCHEMA_VERSION &&
    !SUPPORTED_LEGACY_VERSIONS.includes(record.schemaVersion)
  ) {
    errors.push(`Unsupported schemaVersion: ${String(record.schemaVersion)}.`);
  }

  if (!record.id || typeof record.id !== 'string' || !record.id.trim()) {
    errors.push('Record id is required.');
  }

  if (!ENTITY_TYPES.includes(record.entityType)) {
    errors.push(`entityType must be one of: ${ENTITY_TYPES.join(', ')}.`);
  }

  if (!Object.values(DATA_LAYERS).includes(record.dataLayer)) {
    errors.push(`dataLayer must be one of: ${Object.values(DATA_LAYERS).join(', ')}.`);
  }

  const forbiddenHits = findForbiddenKeys(record);
  if (forbiddenHits.length > 0) {
    errors.push(`Forbidden PII or out-of-scope keys detected: ${forbiddenHits.join(', ')}.`);
  }

  // Prevent layer spoofing.
  if (record.dataLayer === DATA_LAYERS.OFFICIAL && record.isOfficialFinding === false) {
    errors.push('Official records cannot be marked isOfficialFinding: false.');
  }
  if (
    (record.dataLayer === DATA_LAYERS.DERIVED ||
      record.dataLayer === DATA_LAYERS.PUBLIC_SUBMISSION) &&
    record.isOfficialFinding === true
  ) {
    errors.push('Derived or public submission records cannot claim isOfficialFinding: true.');
  }

  validateProvenance(record, errors);

  switch (record.entityType) {
    case 'authority':
      if (!record.name || !String(record.name).trim()) errors.push('authority.name is required.');
      if (!record.jurisdiction || !String(record.jurisdiction).trim()) {
        errors.push('authority.jurisdiction is required.');
      }
      if (record.portalUrl && !isOfficialGovernmentUrl(record.portalUrl)) {
        errors.push('authority.portalUrl must be an HTTPS government portal URL.');
      }
      break;
    case 'service':
      if (!record.name || !String(record.name).trim()) errors.push('service.name is required.');
      if (!record.category || !String(record.category).trim()) {
        errors.push('service.category is required.');
      }
      if (!record.authorityId || !String(record.authorityId).trim()) {
        errors.push('service.authorityId is required.');
      }
      break;
    case 'project':
      if (!record.title || !String(record.title).trim()) errors.push('project.title is required.');
      if (!record.authorityId) errors.push('project.authorityId is required.');
      if (!record.serviceId) errors.push('project.serviceId is required.');
      if (!SANCTION_STAGES.includes(record.sanctionStage)) {
        errors.push(`project.sanctionStage must be valid: ${SANCTION_STAGES.join(', ')}.`);
      }
      if (!COMPLETION_STAGES.includes(record.completionStage)) {
        errors.push(`project.completionStage must be valid: ${COMPLETION_STAGES.join(', ')}.`);
      }
      if (!COMMISSIONING_STAGES.includes(record.commissioningStage)) {
        errors.push(
          `project.commissioningStage must be valid: ${COMMISSIONING_STAGES.join(', ')}.`
        );
      }
      if (!CONNECTION_STAGES.includes(record.connectionStage)) {
        errors.push(`project.connectionStage must be valid: ${CONNECTION_STAGES.join(', ')}.`);
      }
      if (!WARD_SERVICE_STAGES.includes(record.wardServiceStage)) {
        errors.push(`project.wardServiceStage must be valid: ${WARD_SERVICE_STAGES.join(', ')}.`);
      }
      break;
    case 'location':
      if (!record.district || !String(record.district).trim()) {
        errors.push('location.district is required.');
      }
      if (!record.state || !String(record.state).trim()) {
        errors.push('location.state is required.');
      }
      if (!record.wardLabel || !String(record.wardLabel).trim()) {
        errors.push('location.wardLabel is required.');
      }
      if (
        record.dataLayer === DATA_LAYERS.OFFICIAL &&
        !record.geographicBasisDocumentId &&
        !isOfficialGovernmentUrl(record.provenance?.sourceUrl)
      ) {
        errors.push(
          'Geographic claims must cite an official record (geographicBasisDocumentId or HTTPS government sourceUrl).'
        );
      }
      if (record.dataLayer === DATA_LAYERS.OFFICIAL && !record.geographicBasisDocumentId) {
        warnings.push('location.geographicBasisDocumentId is recommended to link exact source order.');
      }
      break;
    case 'document':
      if (!record.title || !String(record.title).trim()) errors.push('document.title is required.');
      if (!record.projectId) errors.push('document.projectId is required.');
      if (!DOCUMENT_CATEGORIES.includes(record.category)) {
        errors.push(`document.category must be one of: ${DOCUMENT_CATEGORIES.join(', ')}.`);
      }
      if (
        record.reportedCompletionStage &&
        !COMPLETION_STAGES.includes(record.reportedCompletionStage)
      ) {
        errors.push('document.reportedCompletionStage is invalid.');
      }
      if (
        record.reportedCommissioningStage &&
        !COMMISSIONING_STAGES.includes(record.reportedCommissioningStage)
      ) {
        errors.push('document.reportedCommissioningStage is invalid.');
      }
      if (
        record.reportedConnectionStage &&
        !CONNECTION_STAGES.includes(record.reportedConnectionStage)
      ) {
        errors.push('document.reportedConnectionStage is invalid.');
      }
      if (
        record.reportedWardServiceStage &&
        !WARD_SERVICE_STAGES.includes(record.reportedWardServiceStage)
      ) {
        errors.push('document.reportedWardServiceStage is invalid.');
      }
      if (
        record.reportedConnectedHouseholds !== null &&
        record.reportedConnectedHouseholds !== undefined &&
        (typeof record.reportedConnectedHouseholds !== 'number' ||
          Number.isNaN(record.reportedConnectedHouseholds) ||
          record.reportedConnectedHouseholds < 0)
      ) {
        errors.push('document.reportedConnectedHouseholds must be a non-negative number or null.');
      }
      if (
        record.reportedSupplyHoursPerDay !== null &&
        record.reportedSupplyHoursPerDay !== undefined &&
        (typeof record.reportedSupplyHoursPerDay !== 'number' ||
          Number.isNaN(record.reportedSupplyHoursPerDay) ||
          record.reportedSupplyHoursPerDay < 0 ||
          record.reportedSupplyHoursPerDay > 24)
      ) {
        errors.push('document.reportedSupplyHoursPerDay must be between 0 and 24 or null.');
      }
      break;
    case 'status':
      if (!record.projectId) errors.push('status.projectId is required.');
      if (record.dataLayer !== DATA_LAYERS.DERIVED) {
        errors.push('status summary entities must use dataLayer: "derived".');
      }
      if (record.isOfficialFinding !== false) {
        errors.push('Derived status summaries must set isOfficialFinding: false.');
      }
      if (!Array.isArray(record.supportingDocumentIds)) {
        errors.push('status.supportingDocumentIds must be an array.');
      }
      break;
    default:
      break;
  }

  return { ok: errors.length === 0, errors, warnings };
}

/**
 * Detects conflicting claims among active official documents linked to the
 * same project. Conflicts are surfaced side-by-side and never auto-resolved.
 */
export function detectConflicts(records = []) {
  const docsByProject = new Map();
  records.forEach((rec) => {
    if (
      rec.entityType === 'document' &&
      rec.dataLayer === DATA_LAYERS.OFFICIAL &&
      rec.provenance?.retrievalStatus === 'verified' &&
      !rec.provenance?.supersededBy
    ) {
      const list = docsByProject.get(rec.projectId) || [];
      list.push(rec);
      docsByProject.set(rec.projectId, list);
    }
  });

  const comparedFields = [
    {
      key: 'reportedCompletionStage',
      label: 'Reported completion stage',
      categories: new Set(['completion_certificate', 'corrigendum', 'withdrawal_notice']),
    },
    {
      key: 'reportedCommissioningStage',
      label: 'Reported commissioning stage',
      categories: new Set(['commissioning_notice', 'corrigendum', 'withdrawal_notice']),
    },
    {
      key: 'reportedConnectionStage',
      label: 'Reported household connection stage',
      categories: new Set([
        'connection_programme',
        'commissioning_notice',
        'corrigendum',
        'withdrawal_notice',
      ]),
    },
    {
      key: 'reportedWardServiceStage',
      label: 'Reported ward service status',
      categories: new Set([
        'ward_service_update',
        'commissioning_notice',
        'connection_programme',
        'corrigendum',
      ]),
    },
    {
      key: 'reportedConnectedHouseholds',
      label: 'Reported connected households',
      categories: null,
    },
    {
      key: 'reportedSupplyHoursPerDay',
      label: 'Reported supply hours/day',
      categories: null,
    },
  ];

  const conflicts = [];
  docsByProject.forEach((docs, projectId) => {
    if (docs.length < 2) return;
    comparedFields.forEach(({ key, label, categories }) => {
      const present = docs.filter(
        (d) =>
          (!categories || categories.has(d.category)) &&
          d[key] !== undefined &&
          d[key] !== null &&
          d[key] !== 'unavailable' &&
          d[key] !== 'not_reported'
      );
      if (present.length < 2) return;
      const distinct = new Set(present.map((d) => JSON.stringify(d[key])));
      if (distinct.size > 1) {
        conflicts.push({
          id: `conflict-${projectId}-${key}`,
          projectId,
          field: key,
          label,
          dataLayer: DATA_LAYERS.DERIVED,
          isOfficialFinding: false,
          claims: present.map((d) => ({
            documentId: d.id,
            title: d.title,
            category: d.category,
            value: d[key],
            publishedAt: d.provenance?.publishedAt || '',
            documentVersion: d.provenance?.documentVersion || '',
            sourceName: d.provenance?.sourceName || '',
            sourceUrl: d.provenance?.sourceUrl || '',
          })),
        });
      }
    });
  });

  return conflicts;
}

/**
 * Priority-ordered source-health check:
 * 1. missing_provenance
 * 2. conflicting
 * 3. unavailable
 * 4. stale (> 180 days)
 * 5. review_due_soon (121–180 days or future date anomaly)
 * 6. healthy (<= 120 days)
 */
export function evaluateSourceHealth(record, options = {}) {
  const {
    asOf = new Date().toISOString(),
    conflictProjectIds = new Set(),
    conflictDocumentIds = new Set(),
  } = options;
  const prov = record?.provenance || {};

  const hasRequiredProvenance =
    Boolean(prov.sourceName && String(prov.sourceName).trim()) &&
    isValidIsoDateTime(prov.publishedAt) &&
    isValidIsoDateTime(prov.retrievedAt) &&
    isValidSemver(prov.documentVersion) &&
    (record.dataLayer !== DATA_LAYERS.OFFICIAL || isOfficialGovernmentUrl(prov.sourceUrl));

  if (!hasRequiredProvenance || prov.retrievalStatus === 'missing_provenance') {
    return {
      status: HEALTH_STATUSES.MISSING_PROVENANCE,
      reason: 'Missing or invalid source URL, publication/retrieval date, or document version.',
      ageDays: null,
    };
  }

  const isConflicting =
    (record.entityType === 'project' && conflictProjectIds.has(record.id)) ||
    (record.entityType === 'status' && conflictProjectIds.has(record.projectId)) ||
    (record.entityType === 'document' && conflictDocumentIds.has(record.id));

  if (isConflicting) {
    return {
      status: HEALTH_STATUSES.CONFLICTING,
      reason: 'Active official documents disagree on reported stage or service metrics.',
      ageDays: null,
    };
  }

  if (prov.retrievalStatus === 'unavailable' || prov.retrievalStatus === 'withdrawn') {
    return {
      status: HEALTH_STATUSES.UNAVAILABLE,
      reason:
        prov.retrievalStatus === 'withdrawn'
          ? 'Official notice was withdrawn; prior snapshot retained for audit.'
          : 'Official source document could not be retrieved; no data inferred.',
      ageDays: null,
    };
  }

  const reviewRef = prov.reviewedAt || prov.retrievedAt;
  const asOfMs = parseTimestampMs(asOf);
  const reviewMs = parseTimestampMs(reviewRef);

  if (Number.isNaN(asOfMs) || Number.isNaN(reviewMs)) {
    return {
      status: HEALTH_STATUSES.MISSING_PROVENANCE,
      reason: 'Unable to parse review timestamp.',
      ageDays: null,
    };
  }

  const ageDays = Math.floor((asOfMs - reviewMs) / MS_PER_DAY);
  if (ageDays < 0) {
    return {
      status: HEALTH_STATUSES.REVIEW_DUE_SOON,
      reason: `Review date (${reviewRef}) is ahead of reference date; check clock/timestamp.`,
      ageDays,
    };
  }
  if (ageDays > STALE_AFTER_DAYS) {
    return {
      status: HEALTH_STATUSES.STALE,
      reason: `Last reviewed ${ageDays} days ago (threshold: ${STALE_AFTER_DAYS} days).`,
      ageDays,
    };
  }
  if (ageDays > REVIEW_DUE_SOON_DAYS) {
    return {
      status: HEALTH_STATUSES.REVIEW_DUE_SOON,
      reason: `Last reviewed ${ageDays} days ago; re-verification due soon.`,
      ageDays,
    };
  }

  return {
    status: HEALTH_STATUSES.HEALTHY,
    reason: `Verified within ${REVIEW_DUE_SOON_DAYS}-day review window (${ageDays} days ago).`,
    ageDays,
  };
}

/**
 * Ingests a batch of candidate records with:
 * - Legacy schema migration (0.9.0 -> 1.0.0)
 * - Schema & domain validation
 * - Exact duplicate deduplication
 * - Immutable version collision rejection
 * - Superseding version archival (`archivedHistory`)
 */
export function ingestBatch(existingRecords = [], incomingRecords = []) {
  const nextRecords = existingRecords.map((r) => structuredClone(r));
  const bySeries = new Map();
  const byDedupeKey = new Map();

  nextRecords.forEach((rec, index) => {
    const series = `${rec.entityType}::${rec.logicalSeriesId || rec.id}`;
    bySeries.set(series, index);
    byDedupeKey.set(computeRecordDedupeKey(rec), {
      index,
      fingerprint: rec.contentFingerprint || computeContentFingerprint(rec),
    });
  });

  const report = {
    accepted: [],
    migrated: [],
    superseded: [],
    duplicatesSkipped: [],
    rejected: [],
  };

  incomingRecords.forEach((rawCandidate) => {
    let candidate;
    try {
      const migrated = migrateRecordToCurrentVersion(rawCandidate);
      candidate = migrated.record;
      if (migrated.migrated) {
        report.migrated.push({
          id: candidate.id,
          fromVersion: migrated.fromVersion,
          toVersion: migrated.toVersion,
        });
      }
    } catch (err) {
      report.rejected.push({
        id: rawCandidate?.id || '(unknown)',
        errors: [err instanceof Error ? err.message : 'Migration failed.'],
      });
      return;
    }

    const validation = validateRecord(candidate);
    if (!validation.ok) {
      report.rejected.push({
        id: candidate.id,
        errors: validation.errors,
      });
      return;
    }

    candidate.logicalSeriesId = candidate.logicalSeriesId || candidate.id;
    candidate.contentFingerprint = computeContentFingerprint(candidate);

    const dedupeKey = computeRecordDedupeKey(candidate);
    const existingExact = byDedupeKey.get(dedupeKey);
    if (existingExact) {
      if (existingExact.fingerprint === candidate.contentFingerprint) {
        report.duplicatesSkipped.push({
          id: candidate.id,
          dedupeKey,
          reason: 'Exact duplicate content fingerprint.',
        });
      } else {
        report.rejected.push({
          id: candidate.id,
          errors: [
            `Immutable version collision: ${dedupeKey} already exists with different content. Bump provenance.documentVersion.`,
          ],
        });
      }
      return;
    }

    const seriesKey = `${candidate.entityType}::${candidate.logicalSeriesId}`;
    if (bySeries.has(seriesKey)) {
      const idx = bySeries.get(seriesKey);
      const current = nextRecords[idx];
      const currentVersion = current.provenance?.documentVersion || '0.0.0';
      const incomingVersion = candidate.provenance?.documentVersion || '0.0.0';

      if (compareSemver(incomingVersion, currentVersion) <= 0) {
        report.rejected.push({
          id: candidate.id,
          errors: [
            `Incoming version ${incomingVersion} must be newer than active version ${currentVersion} for series ${candidate.logicalSeriesId}.`,
          ],
        });
        return;
      }

      const priorHistory = Array.isArray(current.archivedHistory)
        ? structuredClone(current.archivedHistory)
        : [];
      const archivedCopy = structuredClone(current);
      delete archivedCopy.archivedHistory;
      archivedCopy.provenance = {
        ...archivedCopy.provenance,
        retrievalStatus: 'archived',
        supersededBy: candidate.provenance.documentVersion,
      };

      const replacement = {
        ...candidate,
        archivedHistory: [...priorHistory, archivedCopy],
      };

      nextRecords[idx] = replacement;
      byDedupeKey.set(dedupeKey, {
        index: idx,
        fingerprint: replacement.contentFingerprint,
      });
      report.superseded.push({
        id: replacement.id,
        series: candidate.logicalSeriesId,
        previousVersion: currentVersion,
        newVersion: incomingVersion,
      });
      return;
    }

    const newIndex = nextRecords.length;
    candidate.archivedHistory = Array.isArray(candidate.archivedHistory)
      ? candidate.archivedHistory
      : [];
    nextRecords.push(candidate);
    bySeries.set(seriesKey, newIndex);
    byDedupeKey.set(dedupeKey, {
      index: newIndex,
      fingerprint: candidate.contentFingerprint,
    });
    report.accepted.push({
      id: candidate.id,
      entityType: candidate.entityType,
      version: candidate.provenance.documentVersion,
    });
  });

  return { records: nextRecords, report };
}

export function buildHealthSummary(records = [], asOf = new Date().toISOString()) {
  const conflicts = detectConflicts(records);
  const conflictProjectIds = new Set(conflicts.map((c) => c.projectId));
  const conflictDocumentIds = new Set();
  conflicts.forEach((c) => c.claims.forEach((claim) => conflictDocumentIds.add(claim.documentId)));

  const counts = {
    healthy: 0,
    review_due_soon: 0,
    stale: 0,
    unavailable: 0,
    conflicting: 0,
    missing_provenance: 0,
  };

  const healthById = {};
  records.forEach((rec) => {
    const result = evaluateSourceHealth(rec, {
      asOf,
      conflictProjectIds,
      conflictDocumentIds,
    });
    healthById[rec.id] = result;
    if (Object.prototype.hasOwnProperty.call(counts, result.status)) {
      counts[result.status] += 1;
    }
  });

  return {
    asOf,
    counts,
    conflicts,
    conflictProjectIds: Array.from(conflictProjectIds),
    healthById,
  };
}

/**
 * Audits whether every material official record and geographic claim is
 * traceable to an official HTTPS government source and review date.
 */
export function buildTraceabilityReport(records = []) {
  const items = [];
  records.forEach((rec) => {
    if (rec.dataLayer !== DATA_LAYERS.OFFICIAL) return;
    const prov = rec.provenance || {};
    const hasOfficialUrl = isOfficialGovernmentUrl(prov.sourceUrl);
    const hasReviewDate = isValidIsoDateTime(prov.reviewedAt || prov.retrievedAt);
    const hasVersion = isValidSemver(prov.documentVersion);
    const hasGeoCitation =
      rec.entityType !== 'location' ||
      Boolean(rec.geographicBasisDocumentId) ||
      hasOfficialUrl;

    items.push({
      id: rec.id,
      entityType: rec.entityType,
      title: rec.title || rec.name || rec.wardLabel || rec.id,
      traceable: hasOfficialUrl && hasReviewDate && hasVersion && hasGeoCitation,
      hasOfficialUrl,
      hasReviewDate,
      hasVersion,
      hasGeoCitation,
      sourceUrl: prov.sourceUrl || '',
      reviewedAt: prov.reviewedAt || prov.retrievedAt || '',
      documentVersion: prov.documentVersion || '',
    });
  });

  const traceableCount = items.filter((item) => item.traceable).length;
  return {
    totalOfficialRecords: items.length,
    traceableCount,
    untraceableCount: items.length - traceableCount,
    items,
  };
}
