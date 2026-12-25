import {
  diffRecordVersions,
  parseTimestamp,
  validateOfficialUrl,
} from './schemas.js';
import {
  detectConflicts,
  evaluateSourceHealth,
} from './ingestion.js';
import {
  csvEscape,
  sanitizeForExport,
} from './privacy.js';

export function buildTrackerIndex(records = [], options = {}) {
  const now = options.now || new Date().toISOString();
  const authoritiesById = new Map();
  const servicesById = new Map();
  const locationsById = new Map();
  const documentsById = new Map();
  const projectsById = new Map();
  const statusesByProjectId = new Map();

  for (const record of records) {
    if (!record || !record.id) continue;
    switch (record.entityType) {
      case 'authority':
        authoritiesById.set(record.id, record);
        break;
      case 'service':
        servicesById.set(record.id, record);
        break;
      case 'location':
        locationsById.set(record.id, record);
        break;
      case 'document':
        documentsById.set(record.id, record);
        break;
      case 'project':
        projectsById.set(record.id, record);
        break;
      case 'status':
        if (record.projectId) {
          statusesByProjectId.set(record.projectId, record);
        }
        break;
      default:
        break;
    }
  }

  const conflicts = detectConflicts(records);
  const conflictProjectIds = new Set(conflicts.map((c) => c.projectId));
  const conflictDocIds = new Set();
  for (const c of conflicts) {
    for (const v of c.values) {
      for (const id of v.documentIds) {
        conflictDocIds.add(id);
      }
    }
  }

  const healthById = new Map();
  for (const record of records) {
    healthById.set(
      record.id,
      evaluateSourceHealth(record, { now, conflictProjectIds, conflictDocIds }),
    );
  }

  const enrichedProjects = Array.from(projectsById.values()).map((project) => {
    const authority = authoritiesById.get(project.authorityId) || null;
    const service = servicesById.get(project.serviceId) || null;
    const location = locationsById.get(project.locationId) || null;
    const derivedStatus = statusesByProjectId.get(project.id) || null;
    const linkedDocuments = (project.linkedNoticeIds || [])
      .map((docId) => documentsById.get(docId))
      .filter(Boolean);
    const projectDocuments = Array.from(documentsById.values()).filter(
      (d) => d.projectId === project.id,
    );
    const allDocs = Array.from(
      new Map([...linkedDocuments, ...projectDocuments].map((d) => [d.id, d])).values(),
    );
    const projectConflicts = conflicts.filter((c) => c.projectId === project.id);

    const projectHealth = healthById.get(project.id);
    const docHealthStates = allDocs.map((d) => healthById.get(d.id)?.state).filter(Boolean);

    // Surface most severe health signal across project and linked official notices
    const priority = [
      'missing_provenance',
      'conflicting',
      'unavailable',
      'stale',
      'review_due_soon',
      'healthy',
    ];
    let effectiveHealth = projectHealth?.state || 'missing_provenance';
    for (const state of priority) {
      if (effectiveHealth === state || docHealthStates.includes(state)) {
        effectiveHealth = state;
        break;
      }
    }

    const traceability = auditProjectTraceability(project, documentsById);

    return {
      ...project,
      authority,
      service,
      location,
      derivedStatus,
      linkedDocuments: allDocs,
      conflicts: projectConflicts,
      health: {
        state: effectiveHealth,
        ownHealth: projectHealth,
      },
      traceability,
    };
  });

  return {
    authoritiesById,
    servicesById,
    locationsById,
    documentsById,
    projectsById,
    statusesByProjectId,
    healthById,
    conflicts,
    enrichedProjects,
  };
}

export function auditProjectTraceability(project, documentsById) {
  const missingNoticeIds = [];
  const invalidUrls = [];
  const undatedDocs = [];
  const linkedNoticeIds = Array.isArray(project?.linkedNoticeIds) ? project.linkedNoticeIds : [];

  for (const docId of linkedNoticeIds) {
    const doc = documentsById.get(docId);
    if (!doc) {
      missingNoticeIds.push(docId);
      continue;
    }
    if (!validateOfficialUrl(doc.provenance?.sourceUrl).valid) {
      invalidUrls.push(docId);
    }
    if (!doc.provenance?.publishedAt || !doc.provenance?.reviewedAt) {
      undatedDocs.push(docId);
    }
  }

  const requiresNotice =
    (Array.isArray(project?.affectedRoutes) && project.affectedRoutes.length > 0) ||
    project?.serviceDiversionStage === 'planned_diversion' ||
    project?.serviceDiversionStage === 'active_diversion';

  const complete =
    (!requiresNotice || linkedNoticeIds.length > 0) &&
    missingNoticeIds.length === 0 &&
    invalidUrls.length === 0 &&
    undatedDocs.length === 0;

  return {
    complete,
    requiresNotice,
    linkedNoticeCount: linkedNoticeIds.length,
    missingNoticeIds,
    invalidUrls,
    undatedDocs,
  };
}

export function filterProjects(enrichedProjects = [], filters = {}) {
  const query = String(filters.query || '').trim().toLowerCase();
  const authorityId = filters.authorityId || 'all';
  const district = filters.district || 'all';
  const workStage = filters.workStage || 'all';
  const healthState = filters.healthState || 'all';
  const assetCategory = filters.assetCategory || 'all';
  const impactType = filters.impactType || 'all';

  return enrichedProjects.filter((project) => {
    if (authorityId !== 'all' && project.authorityId !== authorityId) return false;
    if (district !== 'all' && project.location?.district !== district) return false;
    if (workStage !== 'all' && project.workNoticeStage !== workStage) return false;
    if (healthState !== 'all' && project.health?.state !== healthState) return false;
    if (
      assetCategory !== 'all' &&
      project.depotAssetInventory?.assetCategory !== assetCategory
    ) {
      return false;
    }
    if (
      impactType !== 'all' &&
      !(Array.isArray(project.impactTypes) && project.impactTypes.includes(impactType))
    ) {
      return false;
    }

    if (query) {
      const haystack = [
        project.id,
        project.title,
        project.summary,
        project.authority?.name,
        project.location?.depotName,
        project.location?.depotCode,
        project.location?.district,
        project.maintenanceContract?.contractRef,
        project.maintenanceContract?.contractorLabel,
        project.depotAssetInventory?.assetTag,
        project.depotAssetInventory?.assetSummary,
        ...(project.affectedRoutes || []),
        ...project.linkedDocuments.map((d) => `${d.id} ${d.title} ${d.provenance?.sourceName || ''}`),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }

    return true;
  });
}

export function buildTimelineEvents(records = [], options = {}) {
  const filterProjectId = options.projectId || 'all';
  const events = [];

  for (const record of records) {
    if (record.entityType !== 'document' && record.entityType !== 'project') continue;
    const projectId = record.entityType === 'project' ? record.id : record.projectId;
    if (filterProjectId !== 'all' && projectId !== filterProjectId) continue;

    events.push({
      id: `evt-${record.id}-${record.provenance?.documentVersion || '1.0.0'}`,
      recordId: record.id,
      projectId,
      entityType: record.entityType,
      documentType: record.documentType || null,
      title: record.title,
      date: record.provenance?.publishedAt || '',
      reviewedAt: record.provenance?.reviewedAt || '',
      documentVersion: record.provenance?.documentVersion || '',
      retrievalStatus: record.provenance?.retrievalStatus || 'available',
      lifecycleBadge:
        record.entityType === 'project'
          ? record.workNoticeStage
          : record.reportedWorkPhase || null,
      diversionBadge:
        record.entityType === 'project'
          ? record.serviceDiversionStage
          : record.reportedDiversionStatus || null,
      sourceName: record.provenance?.sourceName || '',
      sourceUrl: record.provenance?.sourceUrl || '',
      dataLayer: record.dataLayer,
      isArchived: false,
    });

    if (Array.isArray(record.archivedHistory)) {
      for (const old of record.archivedHistory) {
        events.push({
          id: `evt-arch-${old.id}-${old.provenance?.documentVersion || '0.0.0'}`,
          recordId: old.id,
          projectId,
          entityType: old.entityType,
          documentType: old.documentType || null,
          title: `${old.title} (Archived revision)`,
          date: old.provenance?.publishedAt || '',
          reviewedAt: old.provenance?.reviewedAt || '',
          documentVersion: old.provenance?.documentVersion || '',
          retrievalStatus: 'archived',
          lifecycleBadge:
            old.entityType === 'project'
              ? old.workNoticeStage
              : old.reportedWorkPhase || null,
          diversionBadge:
            old.entityType === 'project'
              ? old.serviceDiversionStage
              : old.reportedDiversionStatus || null,
          sourceName: old.provenance?.sourceName || '',
          sourceUrl: old.provenance?.sourceUrl || '',
          dataLayer: old.dataLayer,
          isArchived: true,
        });
      }
    }
  }

  return events.sort((a, b) => {
    const ta = parseTimestamp(a.date) ?? 0;
    const tb = parseTimestamp(b.date) ?? 0;
    if (tb !== ta) return tb - ta;
    return a.id.localeCompare(b.id);
  });
}

export function computeKpiSummary(enrichedProjects = [], conflicts = [], correctionQueue = []) {
  return {
    totalProjects: enrichedProjects.length,
    plannedWork: enrichedProjects.filter((p) => p.workNoticeStage === 'planned').length,
    activeWork: enrichedProjects.filter((p) => p.workNoticeStage === 'active').length,
    activeDiversions: enrichedProjects.filter(
      (p) => p.serviceDiversionStage === 'active_diversion',
    ).length,
    conflicts: conflicts.length,
    staleOrUnavailable: enrichedProjects.filter(
      (p) =>
        p.health?.state === 'stale' ||
        p.health?.state === 'unavailable' ||
        p.health?.state === 'missing_provenance',
    ).length,
    pendingCorrections: correctionQueue.filter(
      (c) => c.status === 'submitted' || c.status === 'under_review' || c.status === 'needs_evidence',
    ).length,
    traceableCount: enrichedProjects.filter((p) => p.traceability?.complete).length,
  };
}

export function buildVersionComparison(record) {
  const history = Array.isArray(record?.archivedHistory) ? record.archivedHistory : [];
  if (history.length === 0) return null;
  const previous = history[history.length - 1];
  return {
    previousVersion: previous.provenance?.documentVersion || 'unknown',
    currentVersion: record.provenance?.documentVersion || 'unknown',
    changes: diffRecordVersions(previous, record),
  };
}

export function exportReferencesJson(records, options = {}) {
  const { includeUnverified = false, correctionQueue = [], exportedAt = new Date().toISOString() } =
    options;
  const payload = {
    schema: 'civic-help-setu/transport-depot-maintenance-tracker',
    schemaVersion: '1.0.0',
    exportedAt,
    notice:
      'Derived reference export. Not an official accreditation, compliance certification, legal decision, or live operational status feed.',
    includesUnverifiedPublicSubmissions: Boolean(includeUnverified),
    records: sanitizeForExport(records, { includeUnverified }),
    ...(includeUnverified
      ? {
          publicSubmissions: sanitizeForExport(correctionQueue, { includeUnverified: true }),
        }
      : {}),
  };
  return JSON.stringify(payload, null, 2);
}

export function exportReferencesCsv(enrichedProjects = []) {
  const headers = [
    'Project ID',
    'Depot Code',
    'Depot Name',
    'District',
    'Authority',
    'Asset Category',
    'Contract Ref',
    'Work Stage (Planned vs Active)',
    'Service Diversion Stage',
    'Passenger Info Stage',
    'Affected Routes',
    'Source Health',
    'Linked Notice IDs',
    'Last Reviewed',
    'Document Version',
    'Official Source URL',
    'Data Layer',
  ];

  const rows = enrichedProjects.map((p) => [
    p.id,
    p.location?.depotCode || '',
    p.location?.depotName || '',
    p.location?.district || '',
    p.authority?.name || '',
    p.depotAssetInventory?.assetCategory || '',
    p.maintenanceContract?.contractRef || '',
    p.workNoticeStage,
    p.serviceDiversionStage,
    p.passengerInfoStage,
    (p.affectedRoutes || []).join('; '),
    p.health?.state || '',
    (p.linkedNoticeIds || []).join('; '),
    p.provenance?.reviewedAt || '',
    p.provenance?.documentVersion || '',
    p.provenance?.sourceUrl || '',
    p.dataLayer,
  ]);

  return [headers, ...rows]
    .map((row) => row.map(csvEscape).join(','))
    .join('\n');
}
