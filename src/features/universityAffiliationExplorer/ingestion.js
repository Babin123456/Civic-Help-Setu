/**
 * Validated ingestion pipeline, deduplication, version superseding,
 * priority-ordered source-health evaluation, and role-checked correction
 * queue for the University Affiliation History Explorer (#5638).
 */

import {
  CURRENT_SCHEMA_VERSION,
  DATA_LAYERS,
  isOfficialPortalUrl,
  isValidIsoDate,
  isValidSemver,
  migrateRecordToCurrentVersion,
  validateEntityRecord,
} from './schemas.js';
import {
  PERMISSIONS,
  assertPermission,
  redactSensitiveText,
  resolveRole,
} from './privacy.js';

export const CORRECTION_STATUSES = Object.freeze({
  SUBMITTED: 'submitted',
  UNDER_REVIEW: 'under_review',
  NEEDS_EVIDENCE: 'needs_evidence',
  VERIFIED_FOR_DRAFT: 'verified_for_draft',
  REJECTED: 'rejected',
});

export const CORRECTION_TRANSITIONS = Object.freeze({
  submitted: ['under_review', 'needs_evidence', 'rejected'],
  under_review: ['needs_evidence', 'verified_for_draft', 'rejected'],
  needs_evidence: ['under_review', 'rejected'],
  verified_for_draft: [],
  rejected: [],
});

export const REVIEW_WINDOW_DAYS = 120;
export const STALE_THRESHOLD_DAYS = 180;

/**
 * Deterministic 32-bit FNV-1a content fingerprint for deduplication and
 * detecting mutated payloads that illegally reuse an existing document version.
 */
export function computeContentFingerprint(payload) {
  const canonical = stableStringify(payload);
  let hash = 0x811c9dc5;
  for (let i = 0; i < canonical.length; i += 1) {
    hash ^= canonical.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `fnv1a_${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

function stableStringify(value) {
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(',')}]`;
  }
  if (value && typeof value === 'object') {
    const keys = Object.keys(value)
      .filter((k) => k !== 'archivedHistory')
      .sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

/**
 * Computes a stable logical deduplication key across entity type, logical series,
 * document version, and order number (where present).
 */
export function computeRecordDedupeKey(record) {
  const series = record.logicalSeriesId || record.id || 'unknown';
  const version = record.provenance?.documentVersion || '0.0.0';
  const orderNumber = record.orderNumber || '';
  return `${record.entityType}::${series}::${version}::${orderNumber}`.toLowerCase();
}

export function compareSemver(a, b) {
  const pa = String(a || '0.0.0').split('.').map(Number);
  const pb = String(b || '0.0.0').split('.').map(Number);
  for (let i = 0; i < 3; i += 1) {
    if ((pa[i] || 0) > (pb[i] || 0)) return 1;
    if ((pa[i] || 0) < (pb[i] || 0)) return -1;
  }
  return 0;
}

/**
 * Validates and ingests a batch of records (migrating legacy v0.9.0 records
 * first), deduplicates identical payloads, rejects mutated version collisions,
 * and archives superseded revisions inside `archivedHistory`.
 */
export function ingestBatch({
  incomingRecords = [],
  existingRecords = [],
  actorRole = 'public_viewer',
  ingestedAt = new Date().toISOString(),
}) {
  assertPermission(actorRole, PERMISSIONS.RUN_INGESTION_BATCH);

  const nextRecords = existingRecords.map((rec) => ({
    ...rec,
    archivedHistory: Array.isArray(rec.archivedHistory) ? [...rec.archivedHistory] : [],
  }));

  const accepted = [];
  const duplicates = [];
  const superseded = [];
  const rejected = [];

  incomingRecords.forEach((raw, index) => {
    let candidate;
    try {
      candidate = migrateRecordToCurrentVersion(raw);
    } catch (err) {
      rejected.push({
        index,
        id: raw?.id || null,
        reason: err.message,
        errors: [err.message],
      });
      return;
    }

    const validation = validateEntityRecord(candidate);
    if (!validation.valid) {
      rejected.push({
        index,
        id: candidate.id || null,
        reason: 'Schema validation failed',
        errors: validation.errors,
      });
      return;
    }

    const fingerprint = computeContentFingerprint(candidate);
    const dedupeKey = computeRecordDedupeKey(candidate);

    const exactDuplicate = nextRecords.find((existing) => {
      return (
        computeRecordDedupeKey(existing) === dedupeKey &&
        computeContentFingerprint(existing) === fingerprint
      );
    });

    if (exactDuplicate) {
      duplicates.push({
        index,
        id: candidate.id,
        matchedId: exactDuplicate.id,
        dedupeKey,
      });
      return;
    }

    const versionCollision = nextRecords.find((existing) => {
      const existingSeries = existing.logicalSeriesId || existing.id;
      const candidateSeries = candidate.logicalSeriesId || candidate.id;
      return (
        existing.entityType === candidate.entityType &&
        existingSeries === candidateSeries &&
        existing.provenance?.documentVersion === candidate.provenance?.documentVersion &&
        computeContentFingerprint(existing) !== fingerprint
      );
    });

    if (versionCollision) {
      rejected.push({
        index,
        id: candidate.id,
        reason: `Version collision: ${candidate.provenance.documentVersion} already exists for series ${candidate.logicalSeriesId || candidate.id} with different content`,
        errors: ['Immutable document versions cannot be overwritten with mutated payloads'],
      });
      return;
    }

    const seriesIndex = nextRecords.findIndex((existing) => {
      const existingSeries = existing.logicalSeriesId || existing.id;
      const candidateSeries = candidate.logicalSeriesId || candidate.id;
      return (
        existing.entityType === candidate.entityType &&
        existingSeries === candidateSeries &&
        existing.provenance?.retrievalStatus === 'current'
      );
    });

    if (seriesIndex !== -1) {
      const active = nextRecords[seriesIndex];
      const versionOrder = compareSemver(
        candidate.provenance.documentVersion,
        active.provenance.documentVersion
      );

      if (versionOrder > 0) {
        if (!hasRoleSupersedePermission(actorRole)) {
          rejected.push({
            index,
            id: candidate.id,
            reason: 'Role lacks permission to supersede an active version',
            errors: ['supersede_version permission required'],
          });
          return;
        }
        const archivedSnapshot = {
          ...active,
          archivedHistory: undefined,
          provenance: {
            ...active.provenance,
            retrievalStatus: 'archived',
            supersededBy: candidate.id,
          },
        };
        const updatedRecord = {
          ...candidate,
          archivedHistory: [...(active.archivedHistory || []), archivedSnapshot],
        };
        nextRecords[seriesIndex] = updatedRecord;
        superseded.push({
          previousId: active.id,
          previousVersion: active.provenance.documentVersion,
          newId: candidate.id,
          newVersion: candidate.provenance.documentVersion,
        });
        accepted.push(updatedRecord);
        return;
      }

      // Incoming older historical version: store inside active record's archivedHistory
      const historicalEntry = {
        ...candidate,
        archivedHistory: undefined,
        provenance: {
          ...candidate.provenance,
          retrievalStatus: 'archived',
          supersededBy: active.id,
        },
      };
      nextRecords[seriesIndex] = {
        ...active,
        archivedHistory: [...(active.archivedHistory || []), historicalEntry],
      };
      accepted.push(historicalEntry);
      return;
    }

    const storedRecord = {
      ...candidate,
      archivedHistory: Array.isArray(candidate.archivedHistory) ? candidate.archivedHistory : [],
    };
    nextRecords.push(storedRecord);
    accepted.push(storedRecord);
  });

  return {
    ingestedAt,
    actorRole: resolveRole(actorRole),
    records: nextRecords,
    summary: {
      totalIncoming: incomingRecords.length,
      acceptedCount: accepted.length,
      duplicateCount: duplicates.length,
      supersededCount: superseded.length,
      rejectedCount: rejected.length,
    },
    accepted,
    duplicates,
    superseded,
    rejected,
  };
}

function hasRoleSupersedePermission(role) {
  try {
    assertPermission(role, PERMISSIONS.SUPERSEDE_VERSION);
    return true;
  } catch {
    return false;
  }
}

/**
 * Evaluates cross-source conflicts among active official documents for a project.
 * Never auto-resolves discrepancies; returns structured conflict details.
 */
export function detectProjectConflicts(project, documents = []) {
  const activeDocs = documents.filter(
    (doc) =>
      doc.projectId === project.id &&
      doc.dataLayer === DATA_LAYERS.OFFICIAL &&
      doc.provenance?.retrievalStatus === 'current'
  );

  const conflicts = [];

  const affiliationValues = new Map();
  const regulatorValues = new Map();
  const intakeValues = new Map();

  activeDocs.forEach((doc) => {
    if (doc.reportedAffiliationStage) {
      const list = affiliationValues.get(doc.reportedAffiliationStage) || [];
      list.push({ documentId: doc.id, orderNumber: doc.orderNumber, version: doc.provenance.documentVersion });
      affiliationValues.set(doc.reportedAffiliationStage, list);
    }
    if (doc.reportedRegulatorStage) {
      const list = regulatorValues.get(doc.reportedRegulatorStage) || [];
      list.push({ documentId: doc.id, orderNumber: doc.orderNumber, version: doc.provenance.documentVersion });
      regulatorValues.set(doc.reportedRegulatorStage, list);
    }
    if (typeof doc.reportedIntake === 'number') {
      const list = intakeValues.get(doc.reportedIntake) || [];
      list.push({ documentId: doc.id, orderNumber: doc.orderNumber, version: doc.provenance.documentVersion });
      intakeValues.set(doc.reportedIntake, list);
    }
  });

  if (affiliationValues.size > 1) {
    conflicts.push({
      field: 'affiliationStage',
      summary: 'Active official orders report differing university affiliation stages.',
      values: Array.from(affiliationValues.entries()).map(([value, sources]) => ({ value, sources })),
    });
  }

  if (regulatorValues.size > 1) {
    conflicts.push({
      field: 'regulatorApprovalStage',
      summary: 'Active official records report differing statutory regulator approval stages.',
      values: Array.from(regulatorValues.entries()).map(([value, sources]) => ({ value, sources })),
    });
  }

  if (intakeValues.size > 1) {
    conflicts.push({
      field: 'intakeApproved',
      summary: 'Active official orders report conflicting approved seat intake figures.',
      values: Array.from(intakeValues.entries()).map(([value, sources]) => ({ value, sources })),
    });
  }

  return conflicts;
}

/**
 * Priority-ordered source-health evaluation for an institution-course project:
 * 1. missing_provenance
 * 2. conflicting
 * 3. unavailable
 * 4. stale
 * 5. review_due_soon
 * 6. healthy
 */
export function evaluateSourceHealth({
  project,
  documents = [],
  referenceDate = '2026-12-25',
}) {
  const prov = project?.provenance;
  const reasons = [];

  if (
    !prov ||
    !isOfficialPortalUrl(prov.sourceUrl) ||
    !isValidIsoDate(prov.publishedAt) ||
    !isValidIsoDate(prov.retrievedAt) ||
    !isValidIsoDate(prov.reviewedAt) ||
    !isValidSemver(prov.documentVersion)
  ) {
    reasons.push('Missing or invalid official source URL, publication/review date, or semantic version.');
    return {
      status: 'missing_provenance',
      daysSinceReview: null,
      effectiveExpired: false,
      conflicts: [],
      reasons,
    };
  }

  const conflicts = detectProjectConflicts(project, documents);
  if (conflicts.length > 0) {
    reasons.push(...conflicts.map((c) => c.summary));
    return {
      status: 'conflicting',
      daysSinceReview: computeDaysBetween(prov.reviewedAt, referenceDate),
      effectiveExpired: isDateExpired(project.effectiveUntil, referenceDate),
      conflicts,
      reasons,
    };
  }

  const linkedDocs = documents.filter((d) => d.projectId === project.id);
  const allUnavailable =
    prov.retrievalStatus === 'unavailable' ||
    prov.retrievalStatus === 'withdrawn' ||
    (linkedDocs.length > 0 &&
      linkedDocs.every(
        (d) =>
          d.provenance?.retrievalStatus === 'unavailable' ||
          d.provenance?.retrievalStatus === 'withdrawn'
      ));

  if (allUnavailable) {
    reasons.push('Linked official order notice is currently unavailable or withdrawn; prior snapshot metadata retained.');
    return {
      status: 'unavailable',
      daysSinceReview: computeDaysBetween(prov.reviewedAt, referenceDate),
      effectiveExpired: isDateExpired(project.effectiveUntil, referenceDate),
      conflicts: [],
      reasons,
    };
  }

  const daysSinceReview = computeDaysBetween(prov.reviewedAt, referenceDate);
  const effectiveExpired = isDateExpired(project.effectiveUntil, referenceDate);

  if (daysSinceReview > STALE_THRESHOLD_DAYS || effectiveExpired) {
    if (daysSinceReview > STALE_THRESHOLD_DAYS) {
      reasons.push(`Last reviewed ${daysSinceReview} days ago (exceeds ${STALE_THRESHOLD_DAYS}-day freshness limit).`);
    }
    if (effectiveExpired) {
      reasons.push(`Effective period ended on ${project.effectiveUntil} without a newer active renewal order.`);
    }
    return {
      status: 'stale',
      daysSinceReview,
      effectiveExpired,
      conflicts: [],
      reasons,
    };
  }

  if (daysSinceReview < 0) {
    reasons.push('Review date is in the future relative to the evaluation reference date.');
    return {
      status: 'review_due_soon',
      daysSinceReview,
      effectiveExpired: false,
      conflicts: [],
      reasons,
    };
  }

  if (daysSinceReview > REVIEW_WINDOW_DAYS) {
    reasons.push(`Last reviewed ${daysSinceReview} days ago (within ${REVIEW_WINDOW_DAYS + 1}–${STALE_THRESHOLD_DAYS}-day warning window).`);
    return {
      status: 'review_due_soon',
      daysSinceReview,
      effectiveExpired: false,
      conflicts: [],
      reasons,
    };
  }

  reasons.push(`Verified within the ${REVIEW_WINDOW_DAYS}-day review window with active official links.`);
  return {
    status: 'healthy',
    daysSinceReview,
    effectiveExpired: false,
    conflicts: [],
    reasons,
  };
}

function computeDaysBetween(earlierIso, laterIso) {
  const start = Date.parse(String(earlierIso).slice(0, 10));
  const end = Date.parse(String(laterIso).slice(0, 10));
  if (Number.isNaN(start) || Number.isNaN(end)) return 0;
  return Math.floor((end - start) / 86400000);
}

function isDateExpired(untilIso, referenceDate) {
  if (!isValidIsoDate(untilIso) || !isValidIsoDate(referenceDate)) return false;
  return Date.parse(String(untilIso).slice(0, 10)) < Date.parse(String(referenceDate).slice(0, 10));
}

/**
 * Validates and creates a sanitized public correction submission.
 * Public submissions NEVER mutate official records directly.
 */
export function createCorrectionSubmission({
  projectId,
  category,
  summary,
  evidenceUrl = '',
  orderReference = '',
  submittedAt = new Date().toISOString(),
  actorRole = 'public_viewer',
  existingSubmissions = [],
}) {
  assertPermission(actorRole, PERMISSIONS.SUBMIT_CORRECTION);

  const errors = [];
  if (!projectId || typeof projectId !== 'string') {
    errors.push('Please select a target institution-course record.');
  }
  const allowedCategories = [
    'missing_renewal_order',
    'intake_discrepancy',
    'corrigendum_update',
    'broken_official_link',
    'regulator_approval_update',
    'historical_version_missing',
  ];
  if (!allowedCategories.includes(category)) {
    errors.push('Please select a valid correction category.');
  }

  const redactedSummary = redactSensitiveText(summary || '');
  if (redactedSummary.text.length < 15) {
    errors.push('Correction summary must be at least 15 characters after redaction.');
  }

  if (evidenceUrl && !isOfficialPortalUrl(evidenceUrl)) {
    errors.push('Optional evidence URL must be an HTTPS official portal (.gov.in, .nic.in, .ac.in, .edu.in, or verified regulator host).');
  }

  const redactedOrderRef = redactSensitiveText(orderReference || '');

  if (errors.length > 0) {
    return { ok: false, errors, submission: null };
  }

  const id = `cor-${computeContentFingerprint({ projectId, category, text: redactedSummary.text }).slice(6)}-${existingSubmissions.length + 1}`;
  const submission = {
    id,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    dataLayer: DATA_LAYERS.PUBLIC_SUBMISSION,
    isOfficialFinding: false,
    verifiedFinding: false,
    projectId,
    category,
    summary: redactedSummary.text,
    orderReference: redactedOrderRef.text || null,
    evidenceUrl: evidenceUrl ? evidenceUrl.trim() : null,
    status: CORRECTION_STATUSES.SUBMITTED,
    submittedAt,
    updatedAt: submittedAt,
    reviewNotes: '',
    redactionsApplied: Array.from(
      new Set([...redactedSummary.appliedRules, ...redactedOrderRef.appliedRules])
    ),
  };

  return { ok: true, errors: [], submission };
}

/**
 * Performs a role-checked editorial status transition on a queued correction
 * and records an immutable audit log entry.
 */
export function transitionCorrectionStatus({
  submissions = [],
  auditLog = [],
  submissionId,
  nextStatus,
  reviewNote = '',
  actorRole = 'public_viewer',
  actedAt = new Date().toISOString(),
}) {
  if (nextStatus === CORRECTION_STATUSES.VERIFIED_FOR_DRAFT) {
    assertPermission(actorRole, PERMISSIONS.VERIFY_CORRECTION);
  } else {
    assertPermission(actorRole, PERMISSIONS.TRIAGE_CORRECTION);
  }

  const targetIndex = submissions.findIndex((s) => s.id === submissionId);
  if (targetIndex === -1) {
    throw new Error(`Correction submission "${submissionId}" not found.`);
  }

  const current = submissions[targetIndex];
  const allowedNext = CORRECTION_TRANSITIONS[current.status] || [];
  if (!allowedNext.includes(nextStatus)) {
    throw new Error(
      `Invalid status transition from "${current.status}" to "${nextStatus}".`
    );
  }

  const redactedNote = redactSensitiveText(reviewNote || '');
  const updated = {
    ...current,
    status: nextStatus,
    reviewNotes: redactedNote.text,
    updatedAt: actedAt,
  };

  const nextSubmissions = [...submissions];
  nextSubmissions[targetIndex] = updated;

  const auditEntry = {
    id: `aud-${Date.now().toString(36)}-${auditLog.length + 1}`,
    submissionId,
    projectId: current.projectId,
    previousStatus: current.status,
    nextStatus,
    actorRole: resolveRole(actorRole),
    note: redactedNote.text,
    actedAt,
  };

  return {
    submissions: nextSubmissions,
    auditLog: [auditEntry, ...auditLog],
    updated,
    auditEntry,
  };
}
