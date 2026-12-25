import {
  DATA_LAYERS,
  HEALTH_STATUSES,
  diffRecordVersions,
  isOfficialGovernmentUrl,
  isValidIsoDate,
  isValidIsoDateTime,
  toTimestampMs,
} from './schemas.js';
import { classifySourceHealth, detectRecordConflicts } from './ingestion.js';

export const STAGE_LABELS = Object.freeze({
  // Standard stages
  not_published: 'Not published',
  published_charter: 'Charter published',
  superseded_charter: 'Superseded charter',
  // Inspection stages
  not_scheduled: 'Not scheduled',
  report_published: 'Report published',
  findings_disclosed: 'Findings disclosed',
  follow_up_pending: 'Follow-up pending',
  // Complaint process stages
  published_channel: 'Complaint channel published',
  escalated_channel_published: 'Escalation channel published',
  under_revision: 'Procedure under revision',
  // Action stages
  no_action_notice: 'No action notice linked',
  action_ordered: 'Action ordered',
  in_progress_reported: 'In progress (reported)',
  closure_claimed_by_authority: 'Closure claimed by authority',
  reopened_in_follow_up: 'Reopened in follow-up',
  // Shared
  unavailable: 'Unavailable',
});

export function isMaterialStatementTraceable(record) {
  const prov = record?.provenance;
  if (!prov) return false;
  const hasUrl =
    record.dataLayer === DATA_LAYERS.OFFICIAL
      ? isOfficialGovernmentUrl(prov.sourceUrl)
      : typeof prov.sourceUrl === 'string' && /^https:\/\//i.test(prov.sourceUrl);
  const hasReviewDate = isValidIsoDate(prov.reviewedAt) || isValidIsoDateTime(prov.reviewedAt);
  const hasVersion = Boolean(prov.documentVersion);
  return hasUrl && hasReviewDate && hasVersion;
}

export function buildDerivedExplorerView(records = [], { asOf = new Date().toISOString() } = {}) {
  const authorities = records.filter((r) => r.entityType === 'authority');
  const services = records.filter((r) => r.entityType === 'service');
  const locations = records.filter((r) => r.entityType === 'location');
  const projects = records.filter((r) => r.entityType === 'project');
  const documents = records.filter((r) => r.entityType === 'document');
  const statuses = records.filter((r) => r.entityType === 'status');

  const authorityById = new Map(authorities.map((a) => [a.id, a]));
  const serviceById = new Map(services.map((s) => [s.id, s]));
  const locationById = new Map(locations.map((l) => [l.id, l]));

  const conflicts = detectRecordConflicts(documents);

  const enrichedFacilities = projects.map((project) => {
    const authority = authorityById.get(project.authorityId) || null;
    const service = serviceById.get(project.serviceId) || null;
    const location = locationById.get(project.locationId) || null;
    const linkedDocs = documents.filter((d) => d.projectId === project.id);
    const linkedStatuses = statuses.filter((s) => s.projectId === project.id);
    const facilityConflicts = conflicts.filter((c) => c.projectId === project.id);

    const projectHealth = classifySourceHealth(project, { asOf, conflicts });
    const docHealthList = linkedDocs.map((doc) => ({
      id: doc.id,
      health: classifySourceHealth(doc, { asOf, conflicts }),
    }));

    const chainCoverage = {
      charter: linkedDocs.some((d) => d.category === 'service_charter' && d.provenance?.retrievalStatus !== 'unavailable'),
      inspection: linkedDocs.some((d) => d.category === 'inspection_report' && d.provenance?.retrievalStatus !== 'unavailable'),
      complaintProcess: linkedDocs.some((d) => d.category === 'complaint_process' && d.provenance?.retrievalStatus !== 'unavailable'),
      correctiveAction: linkedDocs.some((d) => d.category === 'corrective_action_update' && d.provenance?.retrievalStatus !== 'unavailable'),
    };

    const traceableDocsCount = linkedDocs.filter(isMaterialStatementTraceable).length;
    const archivedRevisionsCount =
      (Array.isArray(project.archivedHistory) ? project.archivedHistory.length : 0) +
      linkedDocs.reduce((sum, d) => sum + (Array.isArray(d.archivedHistory) ? d.archivedHistory.length : 0), 0);

    return {
      project,
      authority,
      service,
      location,
      documents: linkedDocs,
      statuses: linkedStatuses,
      conflicts: facilityConflicts,
      health: projectHealth,
      docHealthList,
      chainCoverage,
      hasMissingChainLink: Object.values(chainCoverage).some((present) => !present),
      traceableDocsCount,
      totalDocsCount: linkedDocs.length,
      archivedRevisionsCount,
      isProjectTraceable: isMaterialStatementTraceable(project),
    };
  });

  // Strictly factual counts — zero facility ratings, scores, or grades
  const healthCounts = {
    [HEALTH_STATUSES.HEALTHY]: 0,
    [HEALTH_STATUSES.REVIEW_DUE_SOON]: 0,
    [HEALTH_STATUSES.STALE]: 0,
    [HEALTH_STATUSES.CONFLICTING]: 0,
    [HEALTH_STATUSES.UNAVAILABLE]: 0,
    [HEALTH_STATUSES.MISSING_PROVENANCE]: 0,
  };

  for (const item of enrichedFacilities) {
    healthCounts[item.health.status] = (healthCounts[item.health.status] || 0) + 1;
  }

  const officialRecords = records.filter((r) => r.dataLayer === DATA_LAYERS.OFFICIAL);
  const derivedRecords = records.filter((r) => r.dataLayer === DATA_LAYERS.DERIVED);

  const traceabilityAudit = {
    totalOfficialRecords: officialRecords.length,
    traceableOfficialRecords: officialRecords.filter(isMaterialStatementTraceable).length,
    untraceableIds: officialRecords.filter((r) => !isMaterialStatementTraceable(r)).map((r) => r.id),
  };

  return {
    dataLayer: DATA_LAYERS.DERIVED,
    authorities,
    services,
    locations,
    projects,
    documents,
    statuses,
    conflicts,
    enrichedFacilities,
    healthCounts,
    kpis: {
      facilitiesCount: projects.length,
      officialDocumentsCount: documents.filter((d) => d.dataLayer === DATA_LAYERS.OFFICIAL).length,
      authoritiesCount: authorities.length,
      conflictsCount: conflicts.length,
      staleCount: healthCounts[HEALTH_STATUSES.STALE],
      unavailableCount: healthCounts[HEALTH_STATUSES.UNAVAILABLE],
      missingChainCount: enrichedFacilities.filter((f) => f.hasMissingChainLink).length,
      derivedRecordsCount: derivedRecords.length,
    },
    traceabilityAudit,
    filterOptions: {
      states: Array.from(new Set(locations.map((l) => l.state).filter(Boolean))).sort(),
      authorities: authorities.map((a) => ({ id: a.id, name: `${a.shortCode} — ${a.name}` })),
      services: services.map((s) => ({ id: s.id, name: s.category })),
    },
  };
}

export function filterFacilities(enrichedFacilities = [], filters = {}) {
  const query = String(filters.search || '').trim().toLowerCase();
  const stateFilter = filters.state || 'all';
  const authorityFilter = filters.authorityId || 'all';
  const serviceFilter = filters.serviceId || 'all';
  const healthFilter = filters.healthStatus || 'all';
  const onlyMissingChain = Boolean(filters.onlyMissingChain);

  return enrichedFacilities.filter((item) => {
    if (stateFilter !== 'all' && item.location?.state !== stateFilter) return false;
    if (authorityFilter !== 'all' && item.authority?.id !== authorityFilter) return false;
    if (serviceFilter !== 'all' && item.service?.id !== serviceFilter) return false;
    if (healthFilter !== 'all' && item.health.status !== healthFilter) return false;
    if (onlyMissingChain && !item.hasMissingChainLink) return false;

    if (!query) return true;

    const haystack = [
      item.project.id,
      item.project.title,
      item.project.publicSummary,
      item.location?.facilityName,
      item.location?.facilityCode,
      item.location?.district,
      item.location?.state,
      item.authority?.name,
      item.authority?.shortCode,
      item.service?.name,
      item.service?.category,
      ...item.documents.flatMap((d) => [d.title, d.referenceNumber, d.summary, d.category]),
      ...item.statuses.map((s) => s.currentLabel),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    return haystack.includes(query);
  });
}

export function buildFacilityTimeline(facilityItem, { includePublicSubmissions = false, publicSubmissions = [] } = {}) {
  if (!facilityItem) return [];
  const events = [];

  const addRecordEvent = (record, labelPrefix, isArchived = false) => {
    const date = record.provenance?.publishedAt || record.provenance?.retrievedAt || '';
    events.push({
      id: `evt_${record.id}_${isArchived ? 'arch' : 'active'}`,
      date,
      sortMs: toTimestampMs(date) || 0,
      dataLayer: record.dataLayer,
      category: record.category || record.entityType,
      title: `${labelPrefix}: ${record.title}`,
      reference: record.referenceNumber || record.id,
      version: record.provenance?.documentVersion || '1.0.0',
      retrievalStatus: record.provenance?.retrievalStatus || 'verified',
      reviewedAt: record.provenance?.reviewedAt || '',
      sourceUrl: record.provenance?.sourceUrl || '',
      isArchived,
      summary: record.summary || record.publicSummary || '',
    });
  };

  addRecordEvent(facilityItem.project, 'Disclosure Record', false);
  for (const prev of facilityItem.project.archivedHistory || []) {
    addRecordEvent(prev, 'Archived Disclosure Revision', true);
  }

  for (const doc of facilityItem.documents || []) {
    addRecordEvent(doc, doc.category.replace(/_/g, ' '), false);
    for (const prev of doc.archivedHistory || []) {
      addRecordEvent(prev, `Archived ${doc.category.replace(/_/g, ' ')}`, true);
    }
  }

  if (includePublicSubmissions) {
    const docIds = new Set((facilityItem.documents || []).map((d) => d.id));
    for (const sub of publicSubmissions) {
      if (sub.targetRecordId === facilityItem.project.id || docIds.has(sub.targetRecordId)) {
        events.push({
          id: `evt_sub_${sub.id}`,
          date: (sub.submittedAt || '').slice(0, 10),
          sortMs: toTimestampMs(sub.submittedAt) || 0,
          dataLayer: DATA_LAYERS.PUBLIC_SUBMISSION,
          category: sub.correctionType,
          title: `Public Submission (${sub.status}): Unverified correction request`,
          reference: sub.id,
          version: 'submission',
          retrievalStatus: 'unverified_claim',
          reviewedAt: sub.reviewedAt || 'Pending review',
          sourceUrl: sub.referenceUrl || '',
          isArchived: false,
          summary: sub.summary,
        });
      }
    }
  }

  return events.sort((a, b) => b.sortMs - a.sortMs);
}

export function buildRevisionDiffList(facilityItem) {
  if (!facilityItem) return [];
  const diffs = [];

  const projectHistory = facilityItem.project.archivedHistory || [];
  if (projectHistory.length > 0) {
    const prev = projectHistory[projectHistory.length - 1];
    diffs.push({
      id: `diff_${facilityItem.project.id}`,
      label: `${facilityItem.project.logicalSeriesId} (v${prev.provenance?.documentVersion} → v${facilityItem.project.provenance?.documentVersion})`,
      entityType: 'project',
      previousId: prev.id,
      currentId: facilityItem.project.id,
      changes: diffRecordVersions(prev, facilityItem.project),
    });
  }

  for (const doc of facilityItem.documents || []) {
    const history = doc.archivedHistory || [];
    if (history.length > 0) {
      const prev = history[history.length - 1];
      diffs.push({
        id: `diff_${doc.id}`,
        label: `${doc.referenceNumber} (v${prev.provenance?.documentVersion} → v${doc.provenance?.documentVersion})`,
        entityType: 'document',
        previousId: prev.id,
        currentId: doc.id,
        changes: diffRecordVersions(prev, doc),
      });
    }
  }

  return diffs;
}

export function buildExportColumns() {
  return [
    { key: 'facilityCode', label: 'Facility Code' },
    { key: 'facilityName', label: 'Facility Name' },
    { key: 'state', label: 'State' },
    { key: 'district', label: 'District' },
    { key: 'authority', label: 'Oversight Authority' },
    { key: 'serviceCategory', label: 'Service Category' },
    { key: 'standardStage', label: 'Service Standard Stage' },
    { key: 'inspectionStage', label: 'Inspection Stage' },
    { key: 'complaintProcessStage', label: 'Complaint Process Stage' },
    { key: 'actionStage', label: 'Corrective Action Stage' },
    { key: 'healthStatus', label: 'Source Health' },
    { key: 'documentVersion', label: 'Version' },
    { key: 'publishedAt', label: 'Published Date' },
    { key: 'retrievedAt', label: 'Retrieved Timestamp' },
    { key: 'reviewedAt', label: 'Last Reviewed' },
    { key: 'sourceUrl', label: 'Official Source URL' },
  ];
}

export function buildExportRows(enrichedFacilities = []) {
  return enrichedFacilities.map((item) => ({
    facilityCode: item.location?.facilityCode || 'N/A',
    facilityName: item.location?.facilityName || item.project.title,
    state: item.location?.state || 'N/A',
    district: item.location?.district || 'N/A',
    authority: item.authority?.shortCode || item.project.authorityId,
    serviceCategory: item.service?.category || item.project.serviceId,
    standardStage: STAGE_LABELS[item.project.standardStage] || item.project.standardStage,
    inspectionStage: STAGE_LABELS[item.project.inspectionStage] || item.project.inspectionStage,
    complaintProcessStage: STAGE_LABELS[item.project.complaintProcessStage] || item.project.complaintProcessStage,
    actionStage: STAGE_LABELS[item.project.actionStage] || item.project.actionStage,
    healthStatus: item.health.label,
    documentVersion: item.project.provenance?.documentVersion || '',
    publishedAt: item.project.provenance?.publishedAt || '',
    retrievedAt: item.project.provenance?.retrievedAt || '',
    reviewedAt: item.project.provenance?.reviewedAt || '',
    sourceUrl: item.project.provenance?.sourceUrl || '',
  }));
}
