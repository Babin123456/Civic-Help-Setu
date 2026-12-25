import {
  checkDocumentChecksum,
  classifyActionState,
  classifySourceHealth,
  detectDisclosureConflicts,
} from './ingestion.js';
import { matchAuthorityJurisdiction } from './models.js';

const HEALTH_SEVERITY = [
  'checksum_mismatch',
  'missing_provenance',
  'conflicting',
  'unavailable',
  'stale',
  'due_soon',
  'healthy',
];

function worstHealth(statuses) {
  for (const level of HEALTH_SEVERITY) {
    if (statuses.includes(level)) return level;
  }
  return 'missing_provenance';
}

export function indexByKind(records = []) {
  const authorities = new Map();
  const locations = new Map();
  const periods = new Map();
  const assets = new Map();
  const documents = new Map();
  const actions = new Map();

  for (const rec of records) {
    if (rec.entityKind === 'authority') authorities.set(rec.id, rec);
    else if (rec.entityKind === 'location') locations.set(rec.id, rec);
    else if (rec.entityKind === 'reportingPeriod') periods.set(rec.id, rec);
    else if (rec.entityKind === 'asset') assets.set(rec.id, rec);
    else if (rec.entityKind === 'document') documents.set(rec.id, rec);
    else if (rec.entityKind === 'actionPlan') actions.set(rec.id, rec);
  }

  return { authorities, locations, periods, assets, documents, actions };
}

export function buildTrackerSnapshot(records = [], asOfIso) {
  const index = indexByKind(records);
  const conflicts = detectDisclosureConflicts(records);

  const conflictDocIds = new Set();
  const conflictedActionIds = new Set();
  for (const c of conflicts) {
    if (c.actionId) conflictedActionIds.add(c.actionId);
    for (const entry of c.entries || []) {
      if (entry.documentId) conflictDocIds.add(entry.documentId);
    }
  }

  const recordHealthMap = new Map();
  const checksumMap = new Map();
  for (const rec of records) {
    const isConflicted = conflictDocIds.has(rec.id) || conflictedActionIds.has(rec.id);
    const conflictSet = isConflicted ? new Set([rec.id]) : new Set();
    recordHealthMap.set(rec.id, classifySourceHealth(rec, asOfIso, conflictSet));
    if (rec.entityKind === 'document') {
      checksumMap.set(rec.id, checkDocumentChecksum(rec));
    }
  }

  const assetSummaries = [];
  for (const asset of index.assets.values()) {
    const authority = index.authorities.get(asset.managingAuthorityId) || null;
    const location = index.locations.get(asset.locationId) || null;
    const jurisdiction = matchAuthorityJurisdiction(authority, location, asset);

    const linkedDocuments = Array.from(index.documents.values()).filter(
      (doc) =>
        (Array.isArray(doc.assetIds) && doc.assetIds.includes(asset.id)) ||
        location?.geographicBasisDocumentId === doc.id
    );

    const linkedActions = Array.from(index.actions.values())
      .filter((act) => act.assetId === asset.id)
      .map((act) => {
        const actionHealth = classifyActionState(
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
          healthState: actionHealth.state,
          healthLabel: actionHealth.label,
          isStale: actionHealth.isStale,
          responsibleAuthority,
          reportingPeriod,
          inspectionDoc,
          followUpDocs,
          conflicts: actionConflicts,
        };
      });

    const healthPool = [
      recordHealthMap.get(asset.id)?.status || 'missing_provenance',
      ...linkedDocuments.map((d) => recordHealthMap.get(d.id)?.status || 'missing_provenance'),
    ];
    if (linkedActions.some((a) => a.conflicts.length > 0)) {
      healthPool.push('conflicting');
    }

    const lastVerifiedDates = [
      asset.provenance?.lastVerifiedAt,
      ...linkedDocuments.map((d) => d.provenance?.lastVerifiedAt),
      ...linkedActions.map((a) => a.provenance?.lastVerifiedAt),
    ]
      .filter(Boolean)
      .sort();

    const lastVerifiedAt =
      lastVerifiedDates.length > 0
        ? lastVerifiedDates[lastVerifiedDates.length - 1]
        : null;

    const counts = {
      totalActions: linkedActions.length,
      verifiedClosed: linkedActions.filter(
        (a) => a.verificationState === 'verified_closed' && a.followUpDocs.length > 0
      ).length,
      agencyReportedUnverified: linkedActions.filter(
        (a) =>
          a.recommendationState === 'agency_reported_complete' &&
          a.verificationState !== 'verified_closed'
      ).length,
      staleOrOverdue: linkedActions.filter((a) => a.isStale).length,
      conflictingActions: linkedActions.filter((a) => a.conflicts.length > 0).length,
    };

    assetSummaries.push({
      asset,
      authority,
      location,
      jurisdiction,
      documents: linkedDocuments,
      actions: linkedActions,
      sourceHealth: worstHealth(healthPool),
      lastVerifiedAt,
      counts,
    });
  }

  assetSummaries.sort((a, b) => a.asset.name.localeCompare(b.asset.name));

  const docHealthList = Array.from(index.documents.values()).map(
    (d) => recordHealthMap.get(d.id)?.status || 'missing_provenance'
  );

  const totals = {
    assets: assetSummaries.length,
    documents: index.documents.size,
    totalActions: index.actions.size,
    verifiedClosed: assetSummaries.reduce((acc, s) => acc + s.counts.verifiedClosed, 0),
    agencyReportedUnverified: assetSummaries.reduce(
      (acc, s) => acc + s.counts.agencyReportedUnverified,
      0
    ),
    staleOrOverdueActions: assetSummaries.reduce(
      (acc, s) => acc + s.counts.staleOrOverdue,
      0
    ),
    conflicts: conflicts.length,
    staleSources: docHealthList.filter((h) => h === 'stale').length,
    unavailableSources: docHealthList.filter((h) => h === 'unavailable').length,
  };

  return {
    asOfIso,
    index,
    conflicts,
    recordHealthMap,
    checksumMap,
    assetSummaries,
    totals,
  };
}

export function filterAssetSummaries(assetSummaries = [], filters = {}) {
  const query = String(filters.query ?? '').trim().toLowerCase();
  const state = filters.state || 'all';
  const authorityId = filters.authorityId || 'all';
  const periodId = filters.periodId || 'all';
  const sourceHealth = filters.sourceHealth || 'all';
  const verificationState = filters.verificationState || 'all';
  const staleOnly = Boolean(filters.staleOnly);
  const conflictOnly = Boolean(filters.conflictOnly);

  return assetSummaries.filter((entry) => {
    if (state !== 'all' && entry.location?.state !== state) return false;
    if (authorityId !== 'all') {
      const manages = entry.authority?.id === authorityId;
      const ownsAction = entry.actions.some(
        (a) => a.responsibleAuthority?.id === authorityId
      );
      if (!manages && !ownsAction) return false;
    }
    if (periodId !== 'all') {
      const matchesDoc = entry.documents.some((d) => d.reportingPeriodId === periodId);
      const matchesAct = entry.actions.some((a) => a.reportingPeriodId === periodId);
      if (!matchesDoc && !matchesAct) return false;
    }
    if (sourceHealth !== 'all' && entry.sourceHealth !== sourceHealth) return false;
    if (
      verificationState !== 'all' &&
      !entry.actions.some((a) => a.verificationState === verificationState)
    ) {
      return false;
    }
    if (staleOnly && entry.counts.staleOrOverdue === 0 && entry.sourceHealth !== 'stale') {
      return false;
    }
    if (conflictOnly && entry.counts.conflictingActions === 0) return false;

    if (query) {
      const haystack = [
        entry.asset.id,
        entry.asset.name,
        entry.asset.programmeName,
        entry.location?.state,
        entry.location?.district,
        entry.location?.subDistrict,
        entry.location?.wardOrGp,
        entry.authority?.name,
        ...entry.documents.map((d) => `${d.id} ${d.title}`),
        ...entry.actions.map(
          (a) => `${a.id} ${a.title} ${a.domain} ${a.responsibleAuthority?.name || ''}`
        ),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }

    return true;
  });
}

export function buildAssetTimeline(entry) {
  if (!entry) return [];
  const events = [];

  for (const doc of entry.documents || []) {
    events.push({
      id: `doc-${doc.id}`,
      kind: doc.provenance?.retrievalStatus === 'withdrawn' ? 'withdrawal' : doc.documentKind,
      date: doc.provenance?.publishedAt || doc.provenance?.retrievedAt || '',
      title: doc.title,
      subtitle: `${doc.documentKind.replace(/_/g, ' ')} · v${doc.provenance?.documentVersion || '0.0.0'}`,
      dataOrigin: doc.dataOrigin,
      sourceUrl: doc.provenance?.sourceUrl || '',
      lastVerifiedAt: doc.provenance?.lastVerifiedAt || null,
      checksum: doc.provenance?.checksum || null,
    });

    for (const old of doc.revisionHistory || []) {
      events.push({
        id: `arch-${old.id}`,
        kind: 'archived_revision',
        date: old.provenance?.publishedAt || old.provenance?.retrievedAt || '',
        title: `Archived revision: ${old.title}`,
        subtitle: `v${old.provenance?.documentVersion || '0.0.0'} superseded by ${old.provenance?.supersededBy || doc.id}`,
        dataOrigin: old.dataOrigin || 'official',
        sourceUrl: old.provenance?.sourceUrl || '',
        lastVerifiedAt: old.provenance?.lastVerifiedAt || null,
        checksum: old.provenance?.checksum || null,
      });
    }
  }

  for (const act of entry.actions || []) {
    if (act.recommendationState === 'agency_reported_complete' && act.verificationState !== 'verified_closed') {
      events.push({
        id: `agency-${act.id}`,
        kind: 'agency_self_report',
        date: act.provenance?.publishedAt || '',
        title: `Agency self-report (unverified): ${act.title}`,
        subtitle: `Responsible: ${act.responsibleAuthority?.name || 'Unknown'}`,
        dataOrigin: act.dataOrigin,
        sourceUrl: act.provenance?.sourceUrl || '',
        lastVerifiedAt: act.provenance?.lastVerifiedAt || null,
        checksum: null,
      });
    }
    if (act.verificationState === 'verified_closed' && act.verifiedClosedAt) {
      events.push({
        id: `closed-${act.id}`,
        kind: 'verified_closure',
        date: act.verifiedClosedAt,
        title: `Verified closure (documented): ${act.title}`,
        subtitle: `${act.followUpDocs.length} follow-up doc(s) linked`,
        dataOrigin: act.dataOrigin,
        sourceUrl: act.provenance?.sourceUrl || '',
        lastVerifiedAt: act.provenance?.lastVerifiedAt || null,
        checksum: act.followUpDocs[0]?.provenance?.checksum || null,
      });
    }
  }

  return events
    .filter((e) => e.date)
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
}

export function flattenActionExportRows(assetSummaries = []) {
  const rows = [];
  for (const entry of assetSummaries) {
    for (const act of entry.actions) {
      rows.push({
        assetId: entry.asset.id,
        assetName: entry.asset.name,
        state: entry.location?.state || '',
        district: entry.location?.district || '',
        reportingPeriod: act.reportingPeriod?.label || '',
        actionId: act.id,
        actionTitle: act.title,
        responsibleAuthority: act.responsibleAuthority?.name || '',
        recommendationState: act.recommendationState,
        verificationState: act.verificationState,
        actionHealthState: act.healthState,
        targetDate: act.targetDate || '',
        followUpDocCount: act.followUpDocs.length,
        sourceUrl: act.provenance?.sourceUrl || '',
        lastVerifiedAt: act.provenance?.lastVerifiedAt || '',
        dataOrigin: act.dataOrigin,
      });
    }
  }
  return rows;
}
