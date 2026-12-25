import { buildHealthSummary, buildTraceabilityReport } from './ingestion.js';
import { DATA_LAYERS, HEALTH_STATUSES } from './schemas.js';

/**
 * Builds the joined project graph linking each project to its authority,
 * service, officially cited locations, linked official documents, derived
 * status note, source-health classification, and active conflict alerts.
 */
export function buildProjectGraph(records = [], asOf = new Date().toISOString()) {
  const healthSummary = buildHealthSummary(records, asOf);
  const traceability = buildTraceabilityReport(records);

  const authorities = new Map();
  const services = new Map();
  const locations = new Map();
  const documentsByProject = new Map();
  const derivedStatusesByProject = new Map();
  const projects = [];

  records.forEach((rec) => {
    if (rec.entityType === 'authority') authorities.set(rec.id, rec);
    if (rec.entityType === 'service') services.set(rec.id, rec);
    if (rec.entityType === 'location') locations.set(rec.id, rec);
    if (rec.entityType === 'project') projects.push(rec);
    if (rec.entityType === 'document') {
      const list = documentsByProject.get(rec.projectId) || [];
      list.push(rec);
      documentsByProject.set(rec.projectId, list);
    }
    if (rec.entityType === 'status') {
      const list = derivedStatusesByProject.get(rec.projectId) || [];
      list.push(rec);
      derivedStatusesByProject.set(rec.projectId, list);
    }
  });

  const conflictsByProject = new Map();
  healthSummary.conflicts.forEach((conflict) => {
    const list = conflictsByProject.get(conflict.projectId) || [];
    list.push(conflict);
    conflictsByProject.set(conflict.projectId, list);
  });

  const nodes = projects.map((project) => {
    const authority = authorities.get(project.authorityId) || null;
    const service = services.get(project.serviceId) || null;
    const linkedLocations = (project.locationIds || [])
      .map((locId) => locations.get(locId))
      .filter(Boolean);
    const linkedDocuments = (documentsByProject.get(project.id) || []).sort((a, b) =>
      String(b.provenance?.publishedAt || '').localeCompare(String(a.provenance?.publishedAt || ''))
    );
    const derivedStatuses = derivedStatusesByProject.get(project.id) || [];
    const conflicts = conflictsByProject.get(project.id) || [];
    const health = healthSummary.healthById[project.id] || {
      status: HEALTH_STATUSES.MISSING_PROVENANCE,
      reason: 'Health status unavailable.',
      ageDays: null,
    };

    const allGeoClaimsCited =
      linkedLocations.length > 0 &&
      linkedLocations.every(
        (loc) => Boolean(loc.geographicBasisDocumentId) || Boolean(loc.provenance?.sourceUrl)
      );

    return {
      project,
      authority,
      service,
      locations: linkedLocations,
      documents: linkedDocuments,
      derivedStatuses,
      conflicts,
      health,
      allGeoClaimsCited,
      hasCompletionWithoutHouseholdNotice:
        project.completionStage === 'completion_certificate_issued' &&
        (project.connectionStage === 'not_opened' ||
          project.connectionStage === 'unavailable' ||
          project.wardServiceStage === 'unavailable' ||
          project.wardServiceStage === 'not_reported'),
    };
  });

  return {
    nodes,
    authorities: Array.from(authorities.values()),
    services: Array.from(services.values()),
    locations: Array.from(locations.values()),
    healthSummary,
    traceability,
    kpis: computeKpis(nodes, healthSummary),
  };
}

function computeKpis(nodes, healthSummary) {
  return {
    totalProjects: nodes.length,
    completionCertificatesIssued: nodes.filter(
      (n) => n.project.completionStage === 'completion_certificate_issued'
    ).length,
    commissionedNoticesIssued: nodes.filter(
      (n) => n.project.commissioningStage === 'commissioned_notice_issued'
    ).length,
    connectionPhaseActiveOrDone: nodes.filter(
      (n) =>
        n.project.connectionStage === 'phase_in_progress' ||
        n.project.connectionStage === 'phase_completed_reported'
    ).length,
    missingWardServiceData: nodes.filter(
      (n) =>
        n.project.wardServiceStage === 'unavailable' ||
        n.project.wardServiceStage === 'not_reported'
    ).length,
    completionWithoutAvailability: nodes.filter((n) => n.hasCompletionWithoutHouseholdNotice)
      .length,
    conflictingProjects: healthSummary.conflictProjectIds.length,
    staleRecords: healthSummary.counts.stale,
    unavailableRecords: healthSummary.counts.unavailable,
  };
}

export function getFilterOptions(graph) {
  const districts = new Set();
  const states = new Set();
  const authorities = new Map();
  const completionStages = new Set();
  const commissioningStages = new Set();
  const connectionStages = new Set();
  const wardServiceStages = new Set();
  const healthStatuses = new Set();

  graph.nodes.forEach((node) => {
    node.locations.forEach((loc) => {
      if (loc.district) districts.add(loc.district);
      if (loc.state) states.add(loc.state);
    });
    if (node.authority) authorities.set(node.authority.id, node.authority.name);
    completionStages.add(node.project.completionStage);
    commissioningStages.add(node.project.commissioningStage);
    connectionStages.add(node.project.connectionStage);
    wardServiceStages.add(node.project.wardServiceStage);
    healthStatuses.add(node.health.status);
  });

  return {
    districts: Array.from(districts).sort(),
    states: Array.from(states).sort(),
    authorities: Array.from(authorities.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    completionStages: Array.from(completionStages).sort(),
    commissioningStages: Array.from(commissioningStages).sort(),
    connectionStages: Array.from(connectionStages).sort(),
    wardServiceStages: Array.from(wardServiceStages).sort(),
    healthStatuses: Array.from(healthStatuses).sort(),
  };
}

export function filterProjectNodes(nodes = [], filters = {}) {
  const query = typeof filters.query === 'string' ? filters.query.trim().toLowerCase() : '';
  const district = filters.district || 'all';
  const authorityId = filters.authorityId || 'all';
  const healthStatus = filters.healthStatus || 'all';
  const completionStage = filters.completionStage || 'all';
  const commissioningStage = filters.commissioningStage || 'all';
  const connectionStage = filters.connectionStage || 'all';
  const wardServiceStage = filters.wardServiceStage || 'all';
  const dataLayer = filters.dataLayer || 'all';

  return nodes.filter((node) => {
    if (dataLayer !== 'all') {
      if (dataLayer === DATA_LAYERS.OFFICIAL && node.project.dataLayer !== DATA_LAYERS.OFFICIAL) {
        return false;
      }
      if (dataLayer === DATA_LAYERS.DERIVED && node.derivedStatuses.length === 0) {
        return false;
      }
      if (dataLayer === DATA_LAYERS.PUBLIC_SUBMISSION) {
        return false;
      }
    }
    if (district !== 'all' && !node.locations.some((loc) => loc.district === district)) {
      return false;
    }
    if (authorityId !== 'all' && node.authority?.id !== authorityId) {
      return false;
    }
    if (healthStatus !== 'all' && node.health.status !== healthStatus) {
      return false;
    }
    if (completionStage !== 'all' && node.project.completionStage !== completionStage) {
      return false;
    }
    if (commissioningStage !== 'all' && node.project.commissioningStage !== commissioningStage) {
      return false;
    }
    if (connectionStage !== 'all' && node.project.connectionStage !== connectionStage) {
      return false;
    }
    if (wardServiceStage !== 'all' && node.project.wardServiceStage !== wardServiceStage) {
      return false;
    }

    if (query) {
      const haystack = [
        node.project.id,
        node.project.title,
        node.project.summary,
        node.project.sanctionCode,
        node.authority?.name,
        node.service?.name,
        ...node.locations.flatMap((l) => [l.state, l.district, l.wardLabel, l.boundaryNote]),
        ...node.documents.flatMap((d) => [d.title, d.referenceCode, d.category, d.summary]),
        ...node.derivedStatuses.map((s) => s.summary),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }

    return true;
  });
}

/**
 * Produces a chronological timeline across official documents and archived
 * project revisions for a given project node (or across all visible nodes).
 */
export function buildProjectTimeline(node) {
  if (!node) return [];
  const events = [];

  node.documents.forEach((doc) => {
    events.push({
      id: `evt-${doc.id}`,
      date: doc.provenance?.publishedAt || '',
      kind: 'document',
      category: doc.category,
      title: doc.title,
      referenceCode: doc.referenceCode || doc.id,
      summary: doc.summary || '',
      dataLayer: doc.dataLayer,
      sourceName: doc.provenance?.sourceName || '',
      sourceUrl: doc.provenance?.sourceUrl || '',
      documentVersion: doc.provenance?.documentVersion || '',
      retrievalStatus: doc.provenance?.retrievalStatus || 'verified',
      reviewedAt: doc.provenance?.reviewedAt || doc.provenance?.retrievedAt || '',
    });
  });

  (node.project.archivedHistory || []).forEach((rev, idx) => {
    events.push({
      id: `evt-arch-${node.project.id}-${idx}`,
      date: rev.provenance?.publishedAt || '',
      kind: 'archived_revision',
      category: 'revision',
      title: `Archived project snapshot v${rev.provenance?.documentVersion || '0.0.0'}`,
      referenceCode: node.project.sanctionCode || node.project.id,
      summary: rev.summary || 'Superseded by a newer verified official snapshot.',
      dataLayer: rev.dataLayer,
      sourceName: rev.provenance?.sourceName || '',
      sourceUrl: rev.provenance?.sourceUrl || '',
      documentVersion: rev.provenance?.documentVersion || '',
      retrievalStatus: 'archived',
      reviewedAt: rev.provenance?.reviewedAt || rev.provenance?.retrievedAt || '',
    });
  });

  return events.sort((a, b) => String(b.date).localeCompare(String(a.date)));
}
