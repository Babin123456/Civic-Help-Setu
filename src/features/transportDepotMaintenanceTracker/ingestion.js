import {
  ASSET_CATEGORIES,
  CORRECTION_STATUSES,
  DATA_LAYERS,
  DOCUMENT_TYPES,
  ENTITY_TYPES,
  IMPACT_TYPES,
  LEGACY_SCHEMA_VERSION,
  PASSENGER_INFO_STAGES,
  RETRIEVAL_STATUSES,
  SCHEMA_VERSION,
  SERVICE_DIVERSION_STAGES,
  WORK_NOTICE_STAGES,
  compareSemver,
  hasPassengerImpact,
  isValidIsoDate,
  isValidSemver,
  migrateRecordToCurrentVersion,
  parseTimestamp,
  validateOfficialUrl,
} from './schemas.js';
import {
  assertRoleAllowed,
  buildAuditEntry,
  findForbiddenKeys,
  normalizeRole,
  redactSensitiveText,
  sanitizeSubmissionPayload,
} from './privacy.js';

const MS_PER_DAY = 86_400_000;
export const REVIEW_SOON_DAYS = 120;
export const STALE_DAYS = 180;

const ALLOWED_CORRECTION_TRANSITIONS = Object.freeze({
  submitted: Object.freeze(['under_review', 'needs_evidence', 'rejected']),
  under_review: Object.freeze(['needs_evidence', 'verified_for_draft', 'rejected']),
  needs_evidence: Object.freeze(['under_review', 'verified_for_draft', 'rejected']),
  verified_for_draft: Object.freeze(['under_review']),
  rejected: Object.freeze(['under_review']),
});

function canonicalize(value) {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(canonicalize);
  const out = {};
  for (const key of Object.keys(value).sort()) {
    if (key === 'archivedHistory') continue;
    out[key] = canonicalize(value[key]);
  }
  return out;
}

export function computeContentFingerprint(record) {
  const serialized = JSON.stringify(canonicalize(record));
  let hash = 0x811c9dc5;
  for (let i = 0; i < serialized.length; i += 1) {
    hash ^= serialized.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function computeRecordDedupeKey(record) {
  const entityType = record?.entityType || 'unknown';
  const seriesKey = record?.logicalSeriesId || record?.id || 'no-id';
  const version = record?.provenance?.documentVersion || '0.0.0';
  return `${entityType}::${seriesKey}::${version}`;
}

export function validateProvenance(record) {
  const errors = [];
  const p = record?.provenance;
  if (!p || typeof p !== 'object') {
    errors.push('Missing provenance object.');
    return errors;
  }

  if (!String(p.sourceName || '').trim()) {
    errors.push('provenance.sourceName is required.');
  }

  if (record.dataLayer === 'official') {
    const urlCheck = validateOfficialUrl(p.sourceUrl);
    if (!urlCheck.valid) {
      errors.push(`provenance.sourceUrl: ${urlCheck.reason}`);
    }
  } else if (p.sourceUrl && typeof p.sourceUrl === 'string') {
    try {
      const parsed = new URL(p.sourceUrl);
      if (parsed.protocol !== 'https:') {
        errors.push('provenance.sourceUrl must use HTTPS when provided.');
      }
    } catch {
      errors.push('provenance.sourceUrl is malformed.');
    }
  }

  if (!isValidIsoDate(p.publishedAt)) {
    errors.push('provenance.publishedAt must be a valid ISO-8601 date.');
  }
  if (!isValidIsoDate(p.retrievedAt)) {
    errors.push('provenance.retrievedAt must be a valid ISO-8601 timestamp.');
  }
  if (!isValidIsoDate(p.reviewedAt)) {
    errors.push('provenance.reviewedAt must be a valid ISO-8601 date.');
  }

  const pubMs = parseTimestamp(p.publishedAt);
  const retMs = parseTimestamp(p.retrievedAt);
  if (pubMs !== null && retMs !== null && retMs < pubMs) {
    errors.push('provenance.retrievedAt cannot be earlier than provenance.publishedAt.');
  }

  if (!isValidSemver(p.documentVersion)) {
    errors.push('provenance.documentVersion must be a semantic version (x.y.z).');
  }
  if (!RETRIEVAL_STATUSES.includes(p.retrievalStatus)) {
    errors.push(`Invalid provenance.retrievalStatus: ${String(p.retrievalStatus)}.`);
  }

  return errors;
}

export function validateRecord(record, knownDocumentIds = null) {
  const errors = [];
  if (!record || typeof record !== 'object') {
    return { valid: false, errors: ['Record must be an object.'], needsMigration: false };
  }

  const needsMigration = record.schemaVersion === LEGACY_SCHEMA_VERSION;
  if (!String(record.id || '').trim()) {
    errors.push('Record id is required.');
  }
  if (!ENTITY_TYPES.includes(record.entityType)) {
    errors.push(`Unsupported entityType: ${String(record.entityType)}.`);
  }
  if (record.schemaVersion !== SCHEMA_VERSION && !needsMigration) {
    errors.push(`Unsupported schemaVersion: ${String(record.schemaVersion)}.`);
  }
  if (!DATA_LAYERS.includes(record.dataLayer)) {
    errors.push(`Invalid dataLayer: ${String(record.dataLayer)}.`);
  }

  const forbidden = findForbiddenKeys(record);
  if (forbidden.length > 0) {
    errors.push(`Forbidden PII or out-of-scope keys detected: ${forbidden.join(', ')}.`);
  }

  if (!needsMigration) {
    errors.push(...validateProvenance(record));
  }

  if (record.entityType === 'authority') {
    if (!String(record.name || '').trim()) errors.push('authority.name is required.');
    if (!String(record.jurisdiction || '').trim()) {
      errors.push('authority.jurisdiction is required.');
    }
  }

  if (record.entityType === 'service') {
    if (!String(record.name || '').trim()) errors.push('service.name is required.');
    if (!String(record.authorityId || '').trim()) errors.push('service.authorityId is required.');
  }

  if (record.entityType === 'location') {
    if (!String(record.depotName || '').trim()) errors.push('location.depotName is required.');
    if (!String(record.depotCode || '').trim()) errors.push('location.depotCode is required.');
    if (!String(record.district || '').trim()) errors.push('location.district is required.');
  }

  if (record.entityType === 'project' && !needsMigration) {
    if (!String(record.title || '').trim()) errors.push('project.title is required.');
    if (!String(record.authorityId || '').trim()) errors.push('project.authorityId is required.');
    if (!String(record.locationId || '').trim()) errors.push('project.locationId is required.');
    if (!WORK_NOTICE_STAGES.includes(record.workNoticeStage)) {
      errors.push(`Invalid project.workNoticeStage: ${String(record.workNoticeStage)}.`);
    }
    if (!SERVICE_DIVERSION_STAGES.includes(record.serviceDiversionStage)) {
      errors.push(
        `Invalid project.serviceDiversionStage: ${String(record.serviceDiversionStage)}.`,
      );
    }
    if (!PASSENGER_INFO_STAGES.includes(record.passengerInfoStage)) {
      errors.push(`Invalid project.passengerInfoStage: ${String(record.passengerInfoStage)}.`);
    }
    if (
      !record.depotAssetInventory ||
      !ASSET_CATEGORIES.includes(record.depotAssetInventory.assetCategory)
    ) {
      errors.push('project.depotAssetInventory.assetCategory must be a valid asset category.');
    }
    if (!record.maintenanceContract || !String(record.maintenanceContract.contractRef || '').trim()) {
      errors.push('project.maintenanceContract.contractRef is required.');
    }
    if (Array.isArray(record.impactTypes)) {
      const invalidImpact = record.impactTypes.filter((item) => !IMPACT_TYPES.includes(item));
      if (invalidImpact.length > 0) {
        errors.push(`Invalid project.impactTypes: ${invalidImpact.join(', ')}.`);
      }
    }

    const linkedNoticeIds = Array.isArray(record.linkedNoticeIds) ? record.linkedNoticeIds : [];
    if (hasPassengerImpact(record) && linkedNoticeIds.length === 0) {
      errors.push(
        'Every service or passenger impact must link at least one dated official notice ID.',
      );
    }
    if (knownDocumentIds instanceof Set && linkedNoticeIds.length > 0) {
      const unknown = linkedNoticeIds.filter((docId) => !knownDocumentIds.has(docId));
      if (unknown.length > 0) {
        errors.push(`Unknown linked official notice IDs: ${unknown.join(', ')}.`);
      }
    }
  }

  if (record.entityType === 'document' && !needsMigration) {
    if (!DOCUMENT_TYPES.includes(record.documentType)) {
      errors.push(`Invalid document.documentType: ${String(record.documentType)}.`);
    }
    if (!String(record.title || '').trim()) errors.push('document.title is required.');
  }

  if (record.entityType === 'status' && !needsMigration) {
    if (record.dataLayer !== 'derived') {
      errors.push('status records must have dataLayer "derived".');
    }
    if (record.isOfficialFinding !== false) {
      errors.push('status records must explicitly set isOfficialFinding to false.');
    }
    const docIds = Array.isArray(record.documentIds) ? record.documentIds : [];
    if (record.workLifecycle !== 'unavailable' && docIds.length === 0) {
      errors.push('Derived status record must cite at least one official document ID.');
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    needsMigration,
  };
}

function normalizeRouteList(routes) {
  if (!Array.isArray(routes)) return '';
  return [...routes]
    .map((r) => String(r).trim().toUpperCase())
    .filter(Boolean)
    .sort()
    .join(',');
}

export function detectConflicts(records) {
  const activeDocsByProject = new Map();
  for (const record of records || []) {
    if (record.entityType !== 'document') continue;
    if (record.dataLayer !== 'official') continue;
    if (!record.projectId) continue;
    const status = record.provenance?.retrievalStatus;
    if (status === 'archived' || status === 'withdrawn') continue;
    if (!activeDocsByProject.has(record.projectId)) {
      activeDocsByProject.set(record.projectId, []);
    }
    activeDocsByProject.get(record.projectId).push(record);
  }

  const conflicts = [];
  for (const [projectId, docs] of activeDocsByProject.entries()) {
    const workPhases = new Map();
    const diversionStatuses = new Map();
    const routeSets = new Map();

    for (const doc of docs) {
      if (doc.reportedWorkPhase) {
        if (!workPhases.has(doc.reportedWorkPhase)) workPhases.set(doc.reportedWorkPhase, []);
        workPhases.get(doc.reportedWorkPhase).push(doc);
      }
      if (doc.reportedDiversionStatus) {
        if (!diversionStatuses.has(doc.reportedDiversionStatus)) {
          diversionStatuses.set(doc.reportedDiversionStatus, []);
        }
        diversionStatuses.get(doc.reportedDiversionStatus).push(doc);
      }
      if (Array.isArray(doc.reportedAffectedRoutes) && doc.reportedAffectedRoutes.length > 0) {
        const key = normalizeRouteList(doc.reportedAffectedRoutes);
        if (!routeSets.has(key)) routeSets.set(key, []);
        routeSets.get(key).push(doc);
      }
    }

    if (workPhases.size > 1) {
      conflicts.push({
        id: `conflict-${projectId}-work-phase`,
        projectId,
        field: 'reportedWorkPhase',
        summary: 'Active official documents disagree on whether work is planned, active, or completed.',
        values: Array.from(workPhases.entries()).map(([value, group]) => ({
          value,
          documentIds: group.map((d) => d.id),
          sources: group.map((d) => d.provenance?.sourceName || d.id),
        })),
        dataLayer: 'derived',
        isOfficialFinding: false,
      });
    }

    if (diversionStatuses.size > 1) {
      conflicts.push({
        id: `conflict-${projectId}-diversion`,
        projectId,
        field: 'reportedDiversionStatus',
        summary: 'Active official documents report conflicting service diversion statuses.',
        values: Array.from(diversionStatuses.entries()).map(([value, group]) => ({
          value,
          documentIds: group.map((d) => d.id),
          sources: group.map((d) => d.provenance?.sourceName || d.id),
        })),
        dataLayer: 'derived',
        isOfficialFinding: false,
      });
    }

    if (routeSets.size > 1) {
      conflicts.push({
        id: `conflict-${projectId}-routes`,
        projectId,
        field: 'reportedAffectedRoutes',
        summary: 'Active official documents list different sets of affected bus routes.',
        values: Array.from(routeSets.entries()).map(([value, group]) => ({
          value: value.split(','),
          documentIds: group.map((d) => d.id),
          sources: group.map((d) => d.provenance?.sourceName || d.id),
        })),
        dataLayer: 'derived',
        isOfficialFinding: false,
      });
    }
  }

  return conflicts;
}

export function evaluateSourceHealth(record, options = {}) {
  const nowMs = options.now ? parseTimestamp(options.now) ?? Date.now() : Date.now();
  const conflictProjectIds = options.conflictProjectIds instanceof Set
    ? options.conflictProjectIds
    : new Set();
  const conflictDocIds = options.conflictDocIds instanceof Set
    ? options.conflictDocIds
    : new Set();

  const provenanceErrors = validateProvenance(record);
  if (provenanceErrors.length > 0) {
    return {
      state: 'missing_provenance',
      reason: provenanceErrors[0],
      ageDays: null,
    };
  }

  const projectId = record.entityType === 'project' ? record.id : record.projectId;
  if (
    conflictDocIds.has(record.id) ||
    (projectId && conflictProjectIds.has(projectId))
  ) {
    return {
      state: 'conflicting',
      reason: 'Active official notices disagree; review side-by-side before citing.',
      ageDays: null,
    };
  }

  const status = record.provenance.retrievalStatus;
  if (status === 'unavailable' || status === 'withdrawn') {
    return {
      state: 'unavailable',
      reason:
        status === 'withdrawn'
          ? 'Official notice was marked withdrawn by the issuing authority.'
          : 'Official source link is currently unavailable; last verified metadata retained.',
      ageDays: null,
    };
  }

  const reviewedMs = parseTimestamp(record.provenance.reviewedAt);
  const ageDays = Math.floor((nowMs - reviewedMs) / MS_PER_DAY);

  if (ageDays < 0) {
    return {
      state: 'review_due_soon',
      reason: 'Review date is in the future relative to reference clock; verify timestamp.',
      ageDays,
    };
  }
  if (ageDays > STALE_DAYS) {
    return {
      state: 'stale',
      reason: `Last verified ${ageDays} days ago (exceeds ${STALE_DAYS}-day review window).`,
      ageDays,
    };
  }
  if (ageDays > REVIEW_SOON_DAYS) {
    return {
      state: 'review_due_soon',
      reason: `Last verified ${ageDays} days ago (approaching ${STALE_DAYS}-day review window).`,
      ageDays,
    };
  }

  return {
    state: 'healthy',
    reason: `Verified ${ageDays} days ago within the ${REVIEW_SOON_DAYS}-day window.`,
    ageDays,
  };
}

export function ingestBatch(existingRecords = [], incomingRecords = [], options = {}) {
  const { allowMigration = true, now = new Date().toISOString(), role = 'editor' } = options;
  assertRoleAllowed(role, 'run_ingestion_batch');

  const records = existingRecords.map((item) => ({ ...item }));
  const report = {
    added: [],
    superseded: [],
    duplicates: [],
    rejected: [],
    migrated: [],
    records,
    conflicts: [],
  };

  // Pre-seed known official document IDs from both existing and incoming batches
  const knownDocIds = new Set();
  for (const r of [...records, ...incomingRecords]) {
    if (r && r.entityType === 'document' && r.id) {
      knownDocIds.add(r.id);
    }
  }

  for (const rawIncoming of incomingRecords) {
    let candidate = rawIncoming;
    if (candidate?.schemaVersion === LEGACY_SCHEMA_VERSION) {
      if (!allowMigration) {
        report.rejected.push({
          id: candidate?.id || 'unknown',
          errors: [`Legacy schema ${LEGACY_SCHEMA_VERSION} rejected (migration disabled).`],
        });
        continue;
      }
      try {
        const result = migrateRecordToCurrentVersion(candidate);
        candidate = result.record;
        if (result.migrated) {
          report.migrated.push(candidate.id);
        }
      } catch (err) {
        report.rejected.push({
          id: candidate?.id || 'unknown',
          errors: [err.message],
        });
        continue;
      }
    }

    const validation = validateRecord(candidate, knownDocIds);
    if (!validation.valid) {
      report.rejected.push({
        id: candidate?.id || 'unknown',
        errors: validation.errors,
      });
      continue;
    }

    const seriesId = candidate.logicalSeriesId || candidate.id;
    const incomingDedupeKey = computeRecordDedupeKey(candidate);
    const incomingFingerprint = computeContentFingerprint(candidate);

    const existingSameKey = records.find(
      (r) => computeRecordDedupeKey(r) === incomingDedupeKey,
    );
    if (existingSameKey) {
      const existingFingerprint = computeContentFingerprint(existingSameKey);
      if (existingFingerprint === incomingFingerprint) {
        report.duplicates.push({ id: candidate.id, dedupeKey: incomingDedupeKey });
      } else {
        report.rejected.push({
          id: candidate.id,
          errors: [
            `Mutated payload reuses existing version ${candidate.provenance.documentVersion} for series ${seriesId}. Increment documentVersion to supersede.`,
          ],
        });
      }
      continue;
    }

    const existingSeriesIndex = records.findIndex(
      (r) => r.entityType === candidate.entityType && (r.logicalSeriesId || r.id) === seriesId,
    );
    if (existingSeriesIndex >= 0) {
      const existing = records[existingSeriesIndex];
      const existingVersion = existing.provenance?.documentVersion || '0.0.0';
      const incomingVersion = candidate.provenance?.documentVersion || '0.0.0';
      if (compareSemver(incomingVersion, existingVersion) > 0) {
        const archivedSnapshot = {
          ...existing,
          provenance: {
            ...existing.provenance,
            retrievalStatus: 'archived',
            supersededBy: `${candidate.id}@${incomingVersion}`,
          },
        };
        delete archivedSnapshot.archivedHistory;
        const priorHistory = Array.isArray(existing.archivedHistory)
          ? existing.archivedHistory
          : [];
        const updated = {
          ...candidate,
          logicalSeriesId: seriesId,
          archivedHistory: [...priorHistory, archivedSnapshot],
        };
        records[existingSeriesIndex] = updated;
        report.superseded.push({
          id: updated.id,
          seriesId,
          fromVersion: existingVersion,
          toVersion: incomingVersion,
          supersededAt: now,
        });
      } else {
        report.rejected.push({
          id: candidate.id,
          errors: [
            `Incoming version ${incomingVersion} is not newer than active version ${existingVersion} for series ${seriesId}.`,
          ],
        });
      }
      continue;
    }

    records.push({
      ...candidate,
      logicalSeriesId: seriesId,
      archivedHistory: Array.isArray(candidate.archivedHistory) ? candidate.archivedHistory : [],
    });
    report.added.push(candidate.id);
  }

  report.conflicts = detectConflicts(records);
  return report;
}

export function createCorrectionItem(payload, options = {}) {
  const result = sanitizeSubmissionPayload(payload);
  if (!result.valid) {
    return { valid: false, errors: result.errors, item: null, redacted: false };
  }
  const now = options.now || new Date().toISOString();
  const id = options.id || `corr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const item = {
    id,
    dataLayer: 'public_submission',
    isOfficialFinding: false,
    verifiedFinding: false,
    status: 'submitted',
    submittedAt: now,
    updatedAt: now,
    targetRecordId: result.sanitized.targetRecordId,
    category: result.sanitized.category,
    summary: result.sanitized.summary,
    details: result.sanitized.details,
    referenceUrl: result.sanitized.referenceUrl,
    redactionApplied: result.redacted,
    reviewerNote: '',
    reviewedByRole: null,
  };
  return { valid: true, errors: [], item, redacted: result.redacted };
}

export function transitionCorrectionStatus(item, nextStatus, options = {}) {
  const role = normalizeRole(options.role);
  const now = options.now || new Date().toISOString();
  const reviewerNote = redactSensitiveText(String(options.reviewerNote || '')).slice(0, 400);

  if (!CORRECTION_STATUSES.includes(nextStatus)) {
    throw new Error(`Invalid correction status: ${String(nextStatus)}.`);
  }
  if (nextStatus === 'verified_for_draft') {
    assertRoleAllowed(role, 'verify_correction');
  } else {
    assertRoleAllowed(role, 'triage_correction');
  }

  const allowed = ALLOWED_CORRECTION_TRANSITIONS[item.status] || [];
  if (!allowed.includes(nextStatus)) {
    throw new Error(`Cannot transition correction from "${item.status}" to "${nextStatus}".`);
  }

  const updated = {
    ...item,
    status: nextStatus,
    updatedAt: now,
    reviewedByRole: role,
    reviewerNote: reviewerNote || item.reviewerNote || '',
    verifiedFinding: false,
    isOfficialFinding: false,
  };

  const audit = buildAuditEntry({
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    actorRole: role,
    action: `correction_status_${nextStatus}`,
    targetId: item.id,
    note: reviewerNote || `Status changed from ${item.status} to ${nextStatus}.`,
    timestamp: now,
  });

  return { updated, audit };
}
