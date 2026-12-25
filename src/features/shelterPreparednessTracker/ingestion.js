import {
  ACTION_CATEGORIES,
  ACTION_PRIORITIES,
  AUTHORITY_TYPES,
  CURRENT_SCHEMA_VERSION,
  DATA_LAYERS,
  DOCUMENT_TYPES,
  ENTITY_TYPES,
  FACILITY_TYPES,
  FORBIDDEN_CERTIFICATION_KEYS,
  FORBIDDEN_PII_KEYS,
  RECOMMENDATION_STATUSES,
  REPORTING_PERIOD_SEASONS,
  RETRIEVAL_STATUSES,
  SEMVER_PATTERN,
  VERIFICATION_STATUSES,
  compareSemver,
  computeRecordChecksum,
  computeSha256Checksum,
  diffRecordVersions,
  isOfficialGovUrl,
  isSafeHttpsUrl,
  isValidChecksum,
  isValidIsoDateOrTimestamp,
  migrateRecordToCurrentVersion,
} from './schemas.js';

export const SOURCE_STALE_DAYS = 180;
export const SOURCE_REVIEW_DUE_DAYS = 120;
export const ACTION_STALE_DAYS = 90;

const MS_PER_DAY = 86_400_000;
const FORBIDDEN_PII_SET = new Set(FORBIDDEN_PII_KEYS.map((k) => k.toLowerCase()));
const FORBIDDEN_CERT_SET = new Set(FORBIDDEN_CERTIFICATION_KEYS.map((k) => k.toLowerCase()));

function collectForbiddenKeys(obj, prefix = '', out = { pii: [], cert: [] }) {
  if (!obj || typeof obj !== 'object') return out;
  if (Array.isArray(obj)) {
    obj.forEach((item, idx) => collectForbiddenKeys(item, `${prefix}[${idx}]`, out));
    return out;
  }
  for (const key of Object.keys(obj)) {
    const path = prefix ? `${prefix}.${key}` : key;
    const lowered = key.toLowerCase();
    if (FORBIDDEN_PII_SET.has(lowered)) out.pii.push(path);
    if (FORBIDDEN_CERT_SET.has(lowered)) out.cert.push(path);
    collectForbiddenKeys(obj[key], path, out);
  }
  return out;
}

export function computeRecordDedupeKey(record) {
  const series = record?.logicalSeriesId || record?.id || 'unknown';
  const version = record?.provenance?.documentVersion || '0.0.0';
  return `${record?.entityType || 'unknown'}::${series}::v${version}`;
}

export function computeContentFingerprint(record) {
  return computeRecordChecksum(record);
}

export function verifyDocumentChecksum(record) {
  const declared = record?.provenance?.checksum;
  if (!declared) {
    return { status: 'missing', valid: false, expected: null, declared: null };
  }
  if (!isValidChecksum(declared)) {
    return { status: 'invalid_format', valid: false, expected: null, declared };
  }
  if (record.contentPayloadText !== undefined) {
    const computed = computeSha256Checksum(String(record.contentPayloadText));
    return {
      status: computed === declared ? 'verified' : 'mismatch',
      valid: computed === declared,
      expected: computed,
      declared,
    };
  }
  return { status: 'recorded_unverified_bytes', valid: true, expected: null, declared };
}

export function validateRecord(rawRecord, knownRecords = []) {
  const errors = [];
  const warnings = [];

  if (!rawRecord || typeof rawRecord !== 'object' || Array.isArray(rawRecord)) {
    return { valid: false, errors: ['Record must be a plain object.'], warnings, record: null };
  }

  let record;
  try {
    record =
      rawRecord.schemaVersion === CURRENT_SCHEMA_VERSION
        ? { ...rawRecord }
        : migrateRecordToCurrentVersion(rawRecord);
    if (rawRecord.schemaVersion !== CURRENT_SCHEMA_VERSION) {
      warnings.push(
        `Migrated record "${rawRecord.id || 'unknown'}" from schema ${rawRecord.schemaVersion} to ${CURRENT_SCHEMA_VERSION}.`
      );
    }
  } catch (err) {
    return {
      valid: false,
      errors: [err instanceof Error ? err.message : 'Schema migration failed.'],
      warnings,
      record: null,
    };
  }

  if (!record.id || typeof record.id !== 'string' || !record.id.trim()) {
    errors.push('Missing required string field: id.');
  }
  if (!ENTITY_TYPES.includes(record.entityType)) {
    errors.push(`Invalid entityType "${record.entityType}".`);
  }
  if (!DATA_LAYERS.includes(record.dataLayer)) {
    errors.push(`Invalid dataLayer "${record.dataLayer}".`);
  }

  // Layer anti-spoofing checks
  if (record.dataLayer === 'official' && record.isOfficialFinding === false) {
    errors.push('Layer spoofing detected: official records cannot set isOfficialFinding to false.');
  }
  if (
    (record.dataLayer === 'derived' || record.dataLayer === 'community_submitted') &&
    record.isOfficialFinding === true
  ) {
    errors.push(
      `Layer spoofing detected: ${record.dataLayer} records cannot claim isOfficialFinding=true.`
    );
  }

  // Forbidden PII and out-of-scope certification keys
  const forbidden = collectForbiddenKeys(record);
  if (forbidden.pii.length > 0) {
    errors.push(`Forbidden PII key(s) detected: ${forbidden.pii.join(', ')}.`);
  }
  if (forbidden.cert.length > 0) {
    errors.push(
      `Out-of-scope certification/readiness key(s) detected: ${forbidden.cert.join(', ')}.`
    );
  }

  // Provenance validation
  const prov = record.provenance;
  if (!prov || typeof prov !== 'object') {
    errors.push('Missing required provenance object.');
  } else {
    if (!prov.sourceName || typeof prov.sourceName !== 'string') {
      errors.push('provenance.sourceName is required.');
    }
    if (!SEMVER_PATTERN.test(String(prov.documentVersion || ''))) {
      errors.push(`provenance.documentVersion "${prov.documentVersion}" must follow semver (e.g. 1.0.0).`);
    }
    if (!RETRIEVAL_STATUSES.includes(prov.retrievalStatus || 'active')) {
      errors.push(`Invalid provenance.retrievalStatus "${prov.retrievalStatus}".`);
    }
    if (record.dataLayer === 'official') {
      if (!isOfficialGovUrl(prov.sourceUrl)) {
        errors.push(
          `Official record requires an HTTPS .gov.in or .nic.in provenance.sourceUrl (got "${prov.sourceUrl || ''}").`
        );
      }
    } else if (prov.sourceUrl && !isSafeHttpsUrl(prov.sourceUrl)) {
      errors.push(`Non-official provenance.sourceUrl must use https:// when provided.`);
    }

    if (prov.publishedAt && !isValidIsoDateOrTimestamp(prov.publishedAt)) {
      errors.push(`Invalid provenance.publishedAt "${prov.publishedAt}".`);
    }
    if (prov.retrievedAt && !isValidIsoDateOrTimestamp(prov.retrievedAt)) {
      errors.push(`Invalid provenance.retrievedAt "${prov.retrievedAt}".`);
    }
    if (prov.lastVerifiedAt && !isValidIsoDateOrTimestamp(prov.lastVerifiedAt)) {
      errors.push(`Invalid provenance.lastVerifiedAt "${prov.lastVerifiedAt}".`);
    }
    if (
      prov.publishedAt &&
      prov.retrievedAt &&
      isValidIsoDateOrTimestamp(prov.publishedAt) &&
      isValidIsoDateOrTimestamp(prov.retrievedAt) &&
      Date.parse(prov.retrievedAt) < Date.parse(prov.publishedAt)
    ) {
      errors.push('provenance.retrievedAt cannot be earlier than provenance.publishedAt.');
    }
    if (
      prov.publishedAt &&
      prov.lastVerifiedAt &&
      isValidIsoDateOrTimestamp(prov.publishedAt) &&
      isValidIsoDateOrTimestamp(prov.lastVerifiedAt) &&
      Date.parse(prov.lastVerifiedAt) < Date.parse(prov.publishedAt)
    ) {
      errors.push('provenance.lastVerifiedAt cannot be earlier than provenance.publishedAt.');
    }
    if (prov.checksum && !isValidChecksum(prov.checksum)) {
      errors.push('provenance.checksum must match sha256:<64 lowercase hex characters>.');
    }
    if (record.entityType === 'document' && !prov.checksum) {
      warnings.push(`Document "${record.id}" has no sha256 checksum recorded.`);
    }
  }

  // Entity-specific integrity checks
  if (record.entityType === 'authority') {
    if (!record.name) errors.push('Authority name is required.');
    if (!AUTHORITY_TYPES.includes(record.authorityType)) {
      errors.push(`Invalid authorityType "${record.authorityType}".`);
    }
    if (!record.state) errors.push('Authority state is required.');
    if (record.portalUrl && !isOfficialGovUrl(record.portalUrl)) {
      errors.push('Authority portalUrl must be an HTTPS .gov.in or .nic.in URL.');
    }
  }

  if (record.entityType === 'location') {
    if (!record.state || !record.district) {
      errors.push('Location requires state and district.');
    }
    if (!record.geographicBasisDocumentId) {
      errors.push('Location requires geographicBasisDocumentId citing an official record.');
    }
  }

  if (record.entityType === 'reportingPeriod') {
    if (!record.label) errors.push('Reporting period label is required.');
    if (!REPORTING_PERIOD_SEASONS.includes(record.season)) {
      errors.push(`Invalid reportingPeriod season "${record.season}".`);
    }
    if (!isValidIsoDateOrTimestamp(record.startsAt) || !isValidIsoDateOrTimestamp(record.endsAt)) {
      errors.push('Reporting period requires valid ISO startsAt and endsAt.');
    } else if (Date.parse(record.endsAt) < Date.parse(record.startsAt)) {
      errors.push('Reporting period endsAt cannot precede startsAt.');
    }
  }

  if (record.entityType === 'facility') {
    if (!record.name) errors.push('Facility name is required.');
    if (!FACILITY_TYPES.includes(record.facilityType)) {
      errors.push(`Invalid facilityType "${record.facilityType}".`);
    }
    if (!record.managingAuthorityId) errors.push('Facility requires managingAuthorityId.');
    if (!record.locationId) errors.push('Facility requires locationId.');
  }

  if (record.entityType === 'document') {
    if (!record.title) errors.push('Document title is required.');
    if (!DOCUMENT_TYPES.includes(record.documentType)) {
      errors.push(`Invalid documentType "${record.documentType}".`);
    }
    if (!record.authorityId) errors.push('Document requires authorityId.');
    if (!record.reportingPeriodId) errors.push('Document requires reportingPeriodId.');
    const checksumCheck = verifyDocumentChecksum(record);
    if (checksumCheck.status === 'mismatch') {
      errors.push(
        `Document checksum mismatch: declared ${checksumCheck.declared} does not match payload ${checksumCheck.expected}.`
      );
    }
  }

  if (record.entityType === 'actionItem') {
    if (!record.title) errors.push('Action item title is required.');
    if (!record.facilityId) errors.push('Action item requires facilityId.');
    if (!record.inspectionDocumentId) {
      errors.push('Action item requires inspectionDocumentId.');
    }
    if (!record.responsibleAuthorityId) {
      errors.push('Action item requires responsibleAuthorityId.');
    }
    if (!ACTION_CATEGORIES.includes(record.category)) {
      errors.push(`Invalid action category "${record.category}".`);
    }
    if (!ACTION_PRIORITIES.includes(record.priority)) {
      errors.push(`Invalid action priority "${record.priority}".`);
    }
    if (!RECOMMENDATION_STATUSES.includes(record.recommendationStatus)) {
      errors.push(`Invalid recommendationStatus "${record.recommendationStatus}".`);
    }
    if (!VERIFICATION_STATUSES.includes(record.verificationStatus)) {
      errors.push(`Invalid verificationStatus "${record.verificationStatus}".`);
    }
    if (record.targetDate && !isValidIsoDateOrTimestamp(record.targetDate)) {
      errors.push(`Invalid action targetDate "${record.targetDate}".`);
    }

    // Critical acceptance criterion: verified closure must be backed by follow-up document & timestamp.
    if (record.verificationStatus === 'verified_closed') {
      const followUps = Array.isArray(record.followUpDocumentIds)
        ? record.followUpDocumentIds.filter(Boolean)
        : [];
      if (followUps.length === 0) {
        errors.push(
          'Action item cannot be marked verified_closed without at least one followUpDocumentId.'
        );
      }
      if (!record.verifiedClosedAt || !isValidIsoDateOrTimestamp(record.verifiedClosedAt)) {
        errors.push('Action item cannot be marked verified_closed without a valid verifiedClosedAt.');
      }
      if (knownRecords.length > 0 && followUps.length > 0) {
        const knownDocIds = new Set(
          knownRecords
            .filter((r) => r.entityType === 'document' && r.provenance?.retrievalStatus === 'active')
            .map((r) => r.id)
        );
        const hasActiveDoc = followUps.some((docId) => knownDocIds.has(docId));
        if (!hasActiveDoc && knownDocIds.size > 0) {
          warnings.push(
            `Action item "${record.id}" verified_closed references follow-up document IDs not currently active in batch.`
          );
        }
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    record: errors.length === 0 ? record : null,
  };
}

export function ingestRecordBatch(existingRecords = [], incomingRecords = []) {
  const records = existingRecords.map((r) => ({ ...r }));
  const report = {
    accepted: [],
    updated: [],
    skippedDuplicates: [],
    rejected: [],
    warnings: [],
    versionDiffs: [],
  };

  const knownPool = [...records];
  for (const incoming of incomingRecords) {
    const check = validateRecord(incoming, knownPool);
    if (!check.valid) {
      report.rejected.push({
        id: incoming?.id || 'unknown',
        errors: check.errors,
      });
      continue;
    }
    if (check.warnings.length > 0) {
      report.warnings.push(...check.warnings);
    }

    const candidate = check.record;
    const candidateSeries = candidate.logicalSeriesId || candidate.id;
    const candidateDedupeKey = computeRecordDedupeKey(candidate);
    const candidateFingerprint = computeContentFingerprint(candidate);

    // Check exact duplicate by dedupe key
    const sameVersionIdx = records.findIndex(
      (r) => computeRecordDedupeKey(r) === candidateDedupeKey
    );
    if (sameVersionIdx !== -1) {
      const existing = records[sameVersionIdx];
      if (computeContentFingerprint(existing) === candidateFingerprint) {
        report.skippedDuplicates.push({
          id: candidate.id,
          reason: 'Exact duplicate (same logical series, document version, and checksum fingerprint).',
          dedupeKey: candidateDedupeKey,
        });
      } else {
        report.rejected.push({
          id: candidate.id,
          errors: [
            `Mutated payload reuses existing documentVersion "${candidate.provenance.documentVersion}" for series "${candidateSeries}". Increment documentVersion to preserve history.`,
          ],
        });
      }
      continue;
    }

    // Check newer version of an existing logical series
    const seriesIdx = records.findIndex(
      (r) =>
        r.entityType === candidate.entityType &&
        (r.logicalSeriesId || r.id) === candidateSeries
    );
    if (seriesIdx !== -1) {
      const existing = records[seriesIdx];
      const versionCmp = compareSemver(
        candidate.provenance.documentVersion,
        existing.provenance.documentVersion
      );
      if (versionCmp <= 0) {
        report.rejected.push({
          id: candidate.id,
          errors: [
            `Incoming version "${candidate.provenance.documentVersion}" is not newer than active version "${existing.provenance.documentVersion}" for series "${candidateSeries}".`,
          ],
        });
        continue;
      }

      const archivedSnapshot = {
        ...existing,
        archivedHistory: undefined,
        provenance: {
          ...existing.provenance,
          retrievalStatus: 'archived',
          supersededBy: candidate.id,
        },
      };
      delete archivedSnapshot.archivedHistory;

      const diffs = diffRecordVersions(existing, candidate);
      const merged = {
        ...candidate,
        archivedHistory: [
          ...(Array.isArray(existing.archivedHistory) ? existing.archivedHistory : []),
          archivedSnapshot,
        ],
      };

      records[seriesIdx] = merged;
      knownPool.push(merged);
      report.updated.push({
        id: candidate.id,
        seriesId: candidateSeries,
        previousVersion: existing.provenance.documentVersion,
        newVersion: candidate.provenance.documentVersion,
        archivedId: existing.id,
      });
      report.versionDiffs.push({
        seriesId: candidateSeries,
        previousVersion: existing.provenance.documentVersion,
        newVersion: candidate.provenance.documentVersion,
        diffs,
      });
      continue;
    }

    const withHistory = {
      ...candidate,
      archivedHistory: Array.isArray(candidate.archivedHistory)
        ? candidate.archivedHistory
        : [],
    };
    records.push(withHistory);
    knownPool.push(withHistory);
    report.accepted.push({ id: candidate.id, entityType: candidate.entityType });
  }

  return { records, report };
}

export function daysBetween(earlierIso, laterIso) {
  const start = Date.parse(earlierIso);
  const end = Date.parse(laterIso);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  return Math.floor((end - start) / MS_PER_DAY);
}

export function detectConflicts(records = []) {
  const conflicts = [];
  const activeDocs = records.filter(
    (r) =>
      r.entityType === 'document' &&
      r.dataLayer === 'official' &&
      (r.provenance?.retrievalStatus === 'active' || !r.provenance?.retrievalStatus)
  );

  // Detect conflicting claims across active official documents referencing the same actionId
  const claimsByAction = new Map();
  for (const doc of activeDocs) {
    const claims = Array.isArray(doc.actionClaims) ? doc.actionClaims : [];
    for (const claim of claims) {
      if (!claim?.actionId) continue;
      if (!claimsByAction.has(claim.actionId)) claimsByAction.set(claim.actionId, []);
      claimsByAction.get(claim.actionId).push({
        documentId: doc.id,
        documentTitle: doc.title,
        documentType: doc.documentType,
        authorityId: doc.authorityId,
        sourceUrl: doc.provenance?.sourceUrl || '',
        publishedAt: doc.provenance?.publishedAt || null,
        lastVerifiedAt: doc.provenance?.lastVerifiedAt || null,
        verificationStatus: claim.verificationStatus || null,
        recommendationStatus: claim.recommendationStatus || null,
        targetDate: claim.targetDate || null,
        note: claim.note || '',
      });
    }
  }

  for (const [actionId, entries] of claimsByAction.entries()) {
    if (entries.length < 2) continue;

    // A later follow-up verification moving an initial unverified inspection baseline
    // to verified_closed with the same target date is normal progression, not a conflict.
    const sorted = [...entries].sort(
      (a, b) => Date.parse(a.publishedAt || 0) - Date.parse(b.publishedAt || 0)
    );
    const isCleanLifecycleProgression =
      sorted.length === 2 &&
      sorted[0].documentType === 'preparedness_inspection' &&
      sorted[0].verificationStatus === 'unverified' &&
      sorted[1].documentType === 'follow_up_verification' &&
      sorted[1].verificationStatus === 'verified_closed' &&
      sorted[0].targetDate === sorted[1].targetDate &&
      Date.parse(sorted[1].publishedAt || 0) >= Date.parse(sorted[0].publishedAt || 0);

    if (isCleanLifecycleProgression) continue;

    const verificationVals = new Set(entries.map((e) => e.verificationStatus).filter(Boolean));
    const targetVals = new Set(entries.map((e) => e.targetDate).filter(Boolean));
    const recVals = new Set(entries.map((e) => e.recommendationStatus).filter(Boolean));

    const conflictFields = [];
    if (verificationVals.size > 1) conflictFields.push('verificationStatus');
    if (targetVals.size > 1) conflictFields.push('targetDate');
    if (recVals.size > 1) conflictFields.push('recommendationStatus');

    if (conflictFields.length > 0) {
      conflicts.push({
        id: `conflict-action-${actionId}`,
        scope: 'action',
        actionId,
        facilityId: records.find((r) => r.id === actionId)?.facilityId || null,
        conflictFields,
        entries,
        resolutionStatus: 'unresolved_side_by_side',
      });
    }
  }

  return conflicts;
}

export function classifyRecordHealth(record, asOfIso, conflictRecordIds = new Set()) {
  const prov = record?.provenance;
  const hasRequiredProv = Boolean(
    prov &&
      prov.sourceName &&
      prov.sourceUrl &&
      prov.documentVersion &&
      SEMVER_PATTERN.test(prov.documentVersion) &&
      (record.dataLayer !== 'official' || isOfficialGovUrl(prov.sourceUrl)) &&
      prov.retrievedAt &&
      isValidIsoDateOrTimestamp(prov.retrievedAt)
  );

  if (!hasRequiredProv) {
    return { status: 'missing_provenance', ageDays: null, label: 'Missing Provenance' };
  }

  if (record.entityType === 'document') {
    const checksumCheck = verifyDocumentChecksum(record);
    if (checksumCheck.status === 'mismatch' || checksumCheck.status === 'invalid_format') {
      return { status: 'checksum_mismatch', ageDays: null, label: 'Checksum Mismatch' };
    }
  }

  if (conflictRecordIds.has(record.id)) {
    return { status: 'conflicting', ageDays: null, label: 'Conflicting Disclosures' };
  }

  if (prov.retrievalStatus === 'unavailable' || prov.retrievalStatus === 'withdrawn') {
    return { status: 'unavailable', ageDays: null, label: 'Source Unavailable' };
  }

  const verifiedAt = prov.lastVerifiedAt || prov.retrievedAt;
  const ageDays = daysBetween(verifiedAt, asOfIso);
  if (ageDays === null) {
    return { status: 'missing_provenance', ageDays: null, label: 'Missing Verification Date' };
  }
  if (ageDays < 0) {
    return { status: 'review_due_soon', ageDays, label: 'Future Date Anomaly' };
  }
  if (ageDays > SOURCE_STALE_DAYS) {
    return { status: 'stale', ageDays, label: `Stale (${ageDays}d old)` };
  }
  if (ageDays > SOURCE_REVIEW_DUE_DAYS) {
    return { status: 'review_due_soon', ageDays, label: `Review Due Soon (${ageDays}d)` };
  }
  return { status: 'healthy', ageDays, label: `Verified (${ageDays}d ago)` };
}

export function classifyActionHealth(action, asOfIso, documentMap = new Map(), conflictedActionIds = new Set()) {
  if (conflictedActionIds.has(action.id)) {
    return {
      state: 'conflicting_follow_up',
      isStale: true,
      label: 'Conflicting Official Follow-Up',
    };
  }

  const followUps = Array.isArray(action.followUpDocumentIds)
    ? action.followUpDocumentIds.map((id) => documentMap.get(id)).filter(Boolean)
    : [];

  if (action.verificationStatus === 'reopened') {
    return {
      state: 'reopened',
      isStale: true,
      label: 'Reopened After Prior Action',
    };
  }

  if (action.verificationStatus === 'disputed') {
    return {
      state: 'conflicting_follow_up',
      isStale: true,
      label: 'Disputed Closure Status',
    };
  }

  if (action.verificationStatus === 'verified_closed') {
    const hasActiveFollowUp = followUps.some(
      (doc) => doc.provenance?.retrievalStatus === 'active'
    );
    if (!hasActiveFollowUp) {
      return {
        state: 'missing_follow_up_doc',
        isStale: true,
        label: 'Verified Closure Missing Active Document',
      };
    }
    return {
      state: 'verified_closed_with_doc',
      isStale: false,
      label: 'Verified Closed (Follow-Up Linked)',
    };
  }

  if (action.verificationStatus === 'unavailable') {
    return {
      state: 'unavailable_source',
      isStale: true,
      label: 'Verification Source Unavailable',
    };
  }

  if (action.recommendationStatus === 'agency_reported_complete') {
    return {
      state: 'agency_claim_unverified',
      isStale: true,
      label: 'Agency Reported Complete — Awaiting Verification',
    };
  }

  const targetDays = action.targetDate ? daysBetween(action.targetDate, asOfIso) : null;
  if (targetDays !== null && targetDays > 0 && action.recommendationStatus !== 'withdrawn') {
    return {
      state: 'overdue_unverified',
      isStale: true,
      label: `Overdue (${targetDays}d past target)`,
    };
  }

  const lastVerified = action.provenance?.lastVerifiedAt || action.provenance?.retrievedAt;
  const ageDays = lastVerified ? daysBetween(lastVerified, asOfIso) : null;
  if (ageDays !== null && ageDays > ACTION_STALE_DAYS && action.recommendationStatus !== 'withdrawn') {
    return {
      state: 'stale_action_state',
      isStale: true,
      label: `Stale State (${ageDays}d since check)`,
    };
  }

  if (followUps.length === 0 && action.recommendationStatus !== 'open') {
    return {
      state: 'missing_follow_up_doc',
      isStale: false,
      label: 'No Follow-Up Document Linked',
    };
  }

  return {
    state: 'on_track',
    isStale: false,
    label: 'Active / Within Target Window',
  };
}
