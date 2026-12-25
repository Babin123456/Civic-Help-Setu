import {
  classifyActionHealth,
  classifyRecordHealth,
  detectConflicts,
  verifyDocumentChecksum,
} from './ingestion.js';
import { matchJurisdiction } from './schemas.js';

export function indexRecords(records = []) {
  const authorities = new Map();
  const locations = new Map();
  const periods = new Map();
  const facilities = new Map();
  const documents = new Map();
  const actions = new Map();

  for (const rec of records) {
    if (rec.entityType === 'authority') authorities.set(rec.id, rec);
    else if (rec.entityType === 'location') locations.set(rec.id, rec);
    else if (rec.entityType === 'reportingPeriod') periods.set(rec.id, rec);
    else if (rec.entityType === 'facility') facilities.set(rec.id, rec);
    else if (rec.entityType === 'document') documents.set(rec.id, rec);
    else if (rec.entityType === 'actionItem') actions.set(rec.id, rec);
  }

  return { authorities, locations, periods, facilities, documents, actions };
}

function worstHealthStatus(statuses = []) {
  const priority = [
    'checksum_mismatch',
    'missing_provenance',
    'conflicting',
    'unavailable',
    'stale',
    'review_due_soon',
    'healthy',
  ];
  for (const p of priority) {
    if (statuses.includes(p)) return p;
  }
  return 'missing_provenance';
}

export function buildTrackerSnapshot(records = [], asOfIso) {
  const index = indexRecords(records);
  const conflicts = detectConflicts(records);

  const conflictDocIds = new Set();
  const conflictedActionIds = new Set();
  for (const conflict of conflicts) {
    if (conflict.actionId) conflictedActionIds.add(conflict.actionId);
    for (const entry of conflict.entries || []) {
      if (entry.documentId) conflictDocIds.add(entry.documentId);
    }
  }

  const recordHealthMap = new Map();
  const checksumMap = new Map();
  for (const rec of records) {
    const isConflicted =
      conflictDocIds.has(rec.id) || conflictedActionIds.has(rec.id);
    const conflictSet = isConflicted ? new Set([rec.id]) : new Set();
    recordHealthMap.set(rec.id, classifyRecordHealth(rec, asOfIso, conflictSet));
    if (rec.entityType === 'document') {
      checksumMap.set(rec.id, verifyDocumentChecksum(rec));
    }
  }

  const facilitySummaries = [];
  for (const facility of index.facilities.values()) {
    const authority = index.authorities.get(facility.managingAuthorityId) || null;
    const location = index.locations.get(facility.locationId) || null;
    const jurisdiction = matchJurisdiction(authority, location, facility);

    const linkedDocs = Array.from(index.documents.values()).filter(
      (doc) =>
        (Array.isArray(doc.facilityIds) && doc.facilityIds.includes(facility.id)) ||
        location?.geographicBasisDocumentId === doc.id
    );

    const linkedActions = Array.from(index.actions.values())
      .filter((act) => act.facilityId === facility.id)
      .map((act) => {
        const health = classifyActionHealth(
          act,
          asOfIso,
          index.documents,
          conflictedActionIds
        );
        const responsibleAuthority =
          index.authorities.get(act.responsibleAuthorityId) || null;
        const reportingPeriod = index.periods.get(act.reportingPeriodId) || null;
        const inspectionDoc = index.documents.get(act.inspectionDocumentId) || null;
        const followUpDocs = (act.followUpDocumentIds || [])
          .map((id) => index.documents.get(id))
          .filter(Boolean);
        const actionConflicts = conflicts.filter((c) => c.actionId === act.id);

        return {
          ...act,
          healthState: health.state,
          healthLabel: health.label,
          isStale: health.isStale,
          responsibleAuthority,
          reportingPeriod,
          inspectionDoc,
          followUpDocs,
          conflicts: actionConflicts,
        };
      });

    const healthStatuses = [
      recordHealthMap.get(facility.id)?.status || 'missing_provenance',
      ...linkedDocs.map((d) => recordHealthMap.get(d.id)?.status || 'missing_provenance'),
    ];
    if (linkedActions.some((a) => a.conflicts.length > 0)) {
      healthStatuses.push('conflicting');
    }

    const verifiedTimestamps = [
      facility.provenance?.lastVerifiedAt,
      ...linkedDocs.map((d) => d.provenance?.lastVerifiedAt),
      ...linkedActions.map((a) => a.provenance?.lastVerifiedAt),
    ]
      .filter(Boolean)
      .sort();

    const lastVerifiedAt =
      verifiedTimestamps.length > 0
        ? verifiedTimestamps[verifiedTimestamps.length - 1]
        : null;

    const counts = {
      totalActions: linkedActions.length,
      openOrInProgress: linkedActions.filter((a) =>
        ['open', 'in_progress', 'deferred'].includes(a.recommendationStatus)
      ).length,
      agencyReportedUnverified: linkedActions.filter(
        (a) =>
          a.recommendationStatus === 'agency_reported_complete' &&
          a.verificationStatus !== 'verified_closed'
      ).length,
      verifiedClosed: linkedActions.filter(
        (a) => a.verificationStatus === 'verified_closed'
      ).length,
      overdueOrStale: linkedActions.filter((a) => a.isStale).length,
      conflictingActions: linkedActions.filter((a) => a.conflicts.length > 0).length,
      reopenedActions: linkedActions.filter(
        (a) => a.verificationStatus === 'reopened'
      ).length,
      officialDocs: linkedDocs.filter((d) => d.dataLayer === 'official').length,
      unavailableDocs: linkedDocs.filter((d) =>
        ['unavailable', 'withdrawn'].includes(d.provenance?.retrievalStatus)
      ).length,
      archivedVersions: linkedDocs.reduce(
        (sum, d) => sum + (Array.isArray(d.archivedHistory) ? d.archivedHistory.length : 0),
        0
      ),
    };

    facilitySummaries.push({
      facility,
      authority,
      location,
      jurisdiction,
      documents: linkedDocs,
      actions: linkedActions,
      sourceHealth: worstHealthStatus(healthStatuses),
      lastVerifiedAt,
      counts,
      dataLayer: 'derived',
      isOfficialFinding: false,
    });
  }

  const totals = {
    facilities: facilitySummaries.length,
    authorities: index.authorities.size,
    documents: index.documents.size,
    totalActions: facilitySummaries.reduce((s, f) => s + f.counts.totalActions, 0),
    agencyReportedUnverified: facilitySummaries.reduce(
      (s, f) => s + f.counts.agencyReportedUnverified,
      0
    ),
    verifiedClosed: facilitySummaries.reduce((s, f) => s + f.counts.verifiedClosed, 0),
    overdueOrStale: facilitySummaries.reduce((s, f) => s + f.counts.overdueOrStale, 0),
    conflicts: conflicts.length,
    staleSources: Array.from(recordHealthMap.values()).filter(
      (h) => h.status === 'stale'
    ).length,
    unavailableSources: Array.from(recordHealthMap.values()).filter(
      (h) => h.status === 'unavailable'
    ).length,
    jurisdictionMismatches: facilitySummaries.filter(
      (f) => !f.jurisdiction.matched
    ).length,
  };

  return {
    index,
    conflicts,
    recordHealthMap,
    checksumMap,
    facilitySummaries,
    totals,
  };
}

export function filterFacilitySummaries(summaries = [], filters = {}) {
  const query = String(filters.query || '').trim().toLowerCase();
  const state = filters.state || '';
  const district = filters.district || '';
  const authorityId = filters.authorityId || '';
  const reportingPeriodId = filters.reportingPeriodId || '';
  const sourceHealth = filters.sourceHealth || '';
  const verificationStatus = filters.verificationStatus || '';
  const staleOnly = Boolean(filters.staleOnly);
  const conflictOnly = Boolean(filters.conflictOnly);

  return summaries.filter((entry) => {
    if (state && entry.location?.state !== state) return false;
    if (district && entry.location?.district !== district) return false;
    if (
      authorityId &&
      entry.authority?.id !== authorityId &&
      !entry.actions.some((a) => a.responsibleAuthorityId === authorityId)
    ) {
      return false;
    }
    if (
      reportingPeriodId &&
      !entry.documents.some((d) => d.reportingPeriodId === reportingPeriodId) &&
      !entry.actions.some((a) => a.reportingPeriodId === reportingPeriodId)
    ) {
      return false;
    }
    if (sourceHealth && entry.sourceHealth !== sourceHealth) return false;
    if (
      verificationStatus &&
      !entry.actions.some((a) => a.verificationStatus === verificationStatus)
    ) {
      return false;
    }
    if (staleOnly && entry.counts.overdueOrStale === 0 && entry.sourceHealth !== 'stale') {
      return false;
    }
    if (conflictOnly && entry.counts.conflictingActions === 0) return false;

    if (query) {
      const haystack = [
        entry.facility.name,
        entry.facility.id,
        entry.facility.programmeName,
        entry.location?.state,
        entry.location?.district,
        entry.location?.subDistrict,
        entry.authority?.name,
        ...entry.actions.map((a) => `${a.title} ${a.id} ${a.category}`),
        ...entry.documents.map((d) => `${d.title} ${d.id}`),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }

    return true;
  });
}

export function buildFacilityTimeline(summary) {
  if (!summary) return [];
  const events = [];

  for (const doc of summary.documents || []) {
    if (doc.provenance?.publishedAt) {
      events.push({
        id: `ev-doc-${doc.id}`,
        date: doc.provenance.publishedAt,
        kind:
          doc.provenance.retrievalStatus === 'withdrawn'
            ? 'withdrawn_document'
            : doc.documentType === 'follow_up_verification'
              ? 'verification_document'
              : 'official_document',
        title: doc.title,
        detail: doc.summary || doc.documentType,
        dataLayer: doc.dataLayer,
        sourceUrl: doc.provenance.sourceUrl,
        lastVerifiedAt: doc.provenance.lastVerifiedAt,
        documentVersion: doc.provenance.documentVersion,
        checksum: doc.provenance.checksum,
      });
    }
    for (const archived of doc.archivedHistory || []) {
      if (archived.provenance?.publishedAt) {
        events.push({
          id: `ev-arch-${archived.id}`,
          date: archived.provenance.publishedAt,
          kind: 'archived_revision',
          title: `[Archived v${archived.provenance.documentVersion}] ${archived.title}`,
          detail: archived.summary || 'Superseded earlier revision preserved for audit history.',
          dataLayer: 'official',
          sourceUrl: archived.provenance.sourceUrl,
          lastVerifiedAt: archived.provenance.lastVerifiedAt,
          documentVersion: archived.provenance.documentVersion,
          checksum: archived.provenance.checksum,
        });
      }
    }
  }

  for (const action of summary.actions || []) {
    if (action.targetDate) {
      events.push({
        id: `ev-target-${action.id}`,
        date: `${action.targetDate}T00:00:00Z`,
        kind: 'target_date',
        title: `Target Date: ${action.title}`,
        detail: `Recommendation: ${action.recommendationStatus} | Verification: ${action.verificationStatus}`,
        dataLayer: 'derived',
        sourceUrl: action.provenance?.sourceUrl || '',
        lastVerifiedAt: action.provenance?.lastVerifiedAt || null,
        documentVersion: action.provenance?.documentVersion || '1.0.0',
        checksum: null,
      });
    }
    if (action.agencyReportedAt) {
      events.push({
        id: `ev-agency-${action.id}`,
        date: action.agencyReportedAt,
        kind: 'agency_report',
        title: `Agency Reported Complete: ${action.title}`,
        detail: 'Self-reported completion does not constitute verified closure.',
        dataLayer: 'official',
        sourceUrl: action.provenance?.sourceUrl || '',
        lastVerifiedAt: action.provenance?.lastVerifiedAt || null,
        documentVersion: action.provenance?.documentVersion || '1.0.0',
        checksum: null,
      });
    }
    if (action.verifiedClosedAt) {
      events.push({
        id: `ev-closed-${action.id}`,
        date: action.verifiedClosedAt,
        kind: 'verified_closure',
        title: `Verified Closure Recorded: ${action.title}`,
        detail: `Backed by ${action.followUpDocs?.length || 0} linked follow-up document(s).`,
        dataLayer: 'official',
        sourceUrl: action.followUpDocs?.[0]?.provenance?.sourceUrl || action.provenance?.sourceUrl || '',
        lastVerifiedAt: action.provenance?.lastVerifiedAt || null,
        documentVersion: action.provenance?.documentVersion || '1.0.0',
        checksum: action.followUpDocs?.[0]?.provenance?.checksum || null,
      });
    }
  }

  return events.sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
}

export function flattenActionExportRows(facilitySummaries = []) {
  const rows = [];
  for (const entry of facilitySummaries) {
    for (const action of entry.actions) {
      const primaryDoc = action.followUpDocs?.[0] || action.inspectionDoc;
      rows.push({
        facilityId: entry.facility.id,
        facilityName: entry.facility.name,
        state: entry.location?.state || '',
        district: entry.location?.district || '',
        authorityName: action.responsibleAuthority?.name || entry.authority?.name || '',
        jurisdictionStatus: entry.jurisdiction.status,
        reportingPeriod: action.reportingPeriod?.label || '',
        actionId: action.id,
        actionTitle: action.title,
        recommendationStatus: action.recommendationStatus,
        verificationStatus: action.verificationStatus,
        actionHealthState: action.healthState,
        targetDate: action.targetDate || '',
        verifiedClosedAt: action.verifiedClosedAt || '',
        followUpDocCount: action.followUpDocs?.length || 0,
        dataLayer: action.dataLayer,
        sourceHealth: entry.sourceHealth,
        hasConflict: action.conflicts.length > 0 ? 'yes' : 'no',
        sourceUrl: action.provenance?.sourceUrl || '',
        lastVerifiedAt: action.provenance?.lastVerifiedAt || '',
        documentChecksum: primaryDoc?.provenance?.checksum || '',
        nonCertificationNote: 'Informational only; does not certify facility readiness.',
      });
    }
  }
  return rows;
}
