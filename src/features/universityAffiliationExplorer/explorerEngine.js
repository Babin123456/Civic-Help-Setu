/**
 * Search, filtering, cross-source joining, timeline assembly, KPI summaries,
 * traceability audit, and export-row builders for the University Affiliation
 * Renewal and Course Approval History Explorer (#5638).
 */

import { DATA_LAYERS, diffRecordVersions } from './schemas.js';
import { evaluateSourceHealth } from './ingestion.js';
import { DEFAULT_REFERENCE_DATE } from './catalog.js';

/**
 * Splits a unified record array into typed entity collections.
 */
export function partitionRecords(records = []) {
  return {
    authorities: records.filter((r) => r.entityType === 'authority'),
    services: records.filter((r) => r.entityType === 'service'),
    locations: records.filter((r) => r.entityType === 'location'),
    projects: records.filter((r) => r.entityType === 'project'),
    documents: records.filter((r) => r.entityType === 'document'),
    statuses: records.filter((r) => r.entityType === 'status'),
  };
}

/**
 * Enriches every institution-course project with linked authority, optional
 * statutory regulator, service category, public location, official documents,
 * derived status, computed source health, and version diff against its most
 * recent archived revision.
 */
export function buildEnrichedProjects({
  records = [],
  corrections = [],
  referenceDate = DEFAULT_REFERENCE_DATE,
}) {
  const { authorities, services, locations, projects, documents, statuses } =
    partitionRecords(records);

  const authorityMap = new Map(authorities.map((a) => [a.id, a]));
  const serviceMap = new Map(services.map((s) => [s.id, s]));
  const locationMap = new Map(locations.map((l) => [l.id, l]));

  return projects.map((project) => {
    const authority = authorityMap.get(project.authorityId) || null;
    const regulator = project.regulatorAuthorityId
      ? authorityMap.get(project.regulatorAuthorityId) || null
      : null;
    const service = serviceMap.get(project.serviceId) || null;
    const location = locationMap.get(project.locationId) || null;
    const linkedDocuments = documents
      .filter((d) => d.projectId === project.id)
      .sort((a, b) => Date.parse(b.provenance?.publishedAt || 0) - Date.parse(a.provenance?.publishedAt || 0));
    const derivedStatus = statuses.find((s) => s.projectId === project.id) || null;
    const linkedCorrections = corrections.filter((c) => c.projectId === project.id);
    const health = evaluateSourceHealth({ project, documents: linkedDocuments, referenceDate });
    const archivedHistory = Array.isArray(project.archivedHistory) ? project.archivedHistory : [];
    const latestArchived = archivedHistory.length > 0 ? archivedHistory[archivedHistory.length - 1] : null;
    const latestVersionDiff = latestArchived ? diffRecordVersions(latestArchived, project) : null;

    const traceabilityComplete = Boolean(
      authority &&
        project.effectiveFrom &&
        project.effectiveUntil &&
        project.provenance?.sourceUrl &&
        project.provenance?.reviewedAt &&
        project.provenance?.publishedAt &&
        project.provenance?.documentVersion
    );

    return {
      project,
      authority,
      regulator,
      service,
      location,
      documents: linkedDocuments,
      derivedStatus,
      corrections: linkedCorrections,
      health,
      archivedHistory,
      latestVersionDiff,
      traceabilityComplete,
    };
  });
}

/**
 * Multi-facet cross-source search and filtering.
 */
export function filterEnrichedProjects(
  enrichedProjects = [],
  {
    query = '',
    state = 'all',
    authorityId = 'all',
    regulatorFilter = 'all',
    healthStatus = 'all',
    affiliationStage = 'all',
    dataLayer = 'all',
  } = {}
) {
  const q = query.trim().toLowerCase();

  return enrichedProjects.filter((entry) => {
    const { project, authority, regulator, location, documents, health, corrections } = entry;

    if (state !== 'all' && location?.state !== state) return false;
    if (
      authorityId !== 'all' &&
      project.authorityId !== authorityId &&
      project.regulatorAuthorityId !== authorityId
    ) {
      return false;
    }
    if (regulatorFilter === 'required' && !project.regulatorAuthorityId) return false;
    if (regulatorFilter === 'not_applicable' && Boolean(project.regulatorAuthorityId)) return false;
    if (healthStatus !== 'all' && health.status !== healthStatus) return false;
    if (affiliationStage !== 'all' && project.affiliationStage !== affiliationStage) return false;
    if (dataLayer === DATA_LAYERS.PUBLIC_SUBMISSION && corrections.length === 0) return false;

    if (q) {
      const haystack = [
        project.id,
        project.title,
        project.courseName,
        project.academicYear,
        project.affiliationStage,
        project.regulatorApprovalStage,
        location?.institutionName,
        location?.publicCode,
        location?.district,
        location?.state,
        authority?.name,
        authority?.shortName,
        regulator?.name,
        regulator?.shortName,
        ...documents.flatMap((d) => [d.id, d.title, d.orderNumber, d.documentType]),
        ...entry.archivedHistory.flatMap((h) => [h.id, h.academicYear, h.provenance?.documentVersion]),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      if (!haystack.includes(q)) return false;
    }

    return true;
  });
}

/**
 * Builds a unified cross-source chronological timeline across documents,
 * archived institution-course versions, and optional queued correction notices.
 */
export function buildCrossSourceTimeline(
  enrichedProjects = [],
  { includeArchived = true, includeCorrections = false } = {}
) {
  const events = [];

  enrichedProjects.forEach((entry) => {
    const { project, authority, documents, archivedHistory, corrections } = entry;

    documents.forEach((doc) => {
      if (!includeArchived && doc.provenance?.retrievalStatus === 'archived') return;
      events.push({
        id: `tl-doc-${doc.id}`,
        date: doc.provenance?.publishedAt || doc.effectiveFrom,
        sortMs: Date.parse(doc.provenance?.publishedAt || doc.effectiveFrom || 0) || 0,
        dataLayer: doc.dataLayer,
        eventType: doc.documentType,
        title: doc.title,
        projectTitle: project.title,
        projectId: project.id,
        orderNumber: doc.orderNumber,
        sourceName: doc.provenance?.sourceName || authority?.name || 'Unknown source',
        sourceUrl: doc.provenance?.sourceUrl || '',
        documentVersion: doc.provenance?.documentVersion || '',
        retrievalStatus: doc.provenance?.retrievalStatus || 'current',
        effectivePeriod: `${doc.effectiveFrom} to ${doc.effectiveUntil}`,
        reviewedAt: doc.provenance?.reviewedAt || '',
        summary: doc.summary || '',
      });
    });

    if (includeArchived) {
      archivedHistory.forEach((arch) => {
        events.push({
          id: `tl-arch-${arch.id}`,
          date: arch.provenance?.publishedAt || arch.effectiveFrom,
          sortMs: Date.parse(arch.provenance?.publishedAt || arch.effectiveFrom || 0) || 0,
          dataLayer: DATA_LAYERS.OFFICIAL,
          eventType: 'archived_version',
          title: `Archived snapshot v${arch.provenance?.documentVersion || '0.0.0'} (${arch.academicYear})`,
          projectTitle: project.title,
          projectId: project.id,
          orderNumber: arch.id,
          sourceName: arch.provenance?.sourceName || authority?.name || 'Archived record',
          sourceUrl: arch.provenance?.sourceUrl || '',
          documentVersion: arch.provenance?.documentVersion || '',
          retrievalStatus: 'archived',
          effectivePeriod: `${arch.effectiveFrom} to ${arch.effectiveUntil}`,
          reviewedAt: arch.provenance?.reviewedAt || '',
          summary: `Historical affiliation stage: ${arch.affiliationStage}; regulator: ${arch.regulatorApprovalStage}; intake: ${arch.intakeApproved ?? 'N/A'}.`,
        });
      });
    }

    if (includeCorrections) {
      corrections.forEach((cor) => {
        events.push({
          id: `tl-cor-${cor.id}`,
          date: String(cor.submittedAt || '').slice(0, 10),
          sortMs: Date.parse(cor.submittedAt || 0) || 0,
          dataLayer: DATA_LAYERS.PUBLIC_SUBMISSION,
          eventType: `correction_${cor.category}`,
          title: `Queued public correction (${cor.status.replace(/_/g, ' ')})`,
          projectTitle: project.title,
          projectId: project.id,
          orderNumber: cor.orderReference || cor.id,
          sourceName: 'Public submission queue (unverified)',
          sourceUrl: cor.evidenceUrl || '',
          documentVersion: 'N/A',
          retrievalStatus: 'queued',
          effectivePeriod: 'Pending editorial verification',
          reviewedAt: String(cor.updatedAt || '').slice(0, 10),
          summary: cor.summary,
        });
      });
    }
  });

  return events.sort((a, b) => b.sortMs - a.sortMs);
}

/**
 * Factual KPI counts derived strictly from loaded records (zero unsupported ratings).
 */
export function computeSummaryMetrics(enrichedProjects = [], corrections = []) {
  const byHealth = {
    healthy: 0,
    review_due_soon: 0,
    stale: 0,
    unavailable: 0,
    conflicting: 0,
    missing_provenance: 0,
  };

  let archivedVersionCount = 0;
  let traceableCount = 0;
  let totalDocuments = 0;

  enrichedProjects.forEach((entry) => {
    const status = entry.health.status;
    byHealth[status] = (byHealth[status] || 0) + 1;
    archivedVersionCount += entry.archivedHistory.length;
    totalDocuments += entry.documents.length;
    if (entry.traceabilityComplete) traceableCount += 1;
  });

  return {
    totalPrograms: enrichedProjects.length,
    totalDocuments,
    archivedVersionCount,
    traceableCount,
    openCorrections: corrections.filter(
      (c) => c.status === 'submitted' || c.status === 'under_review' || c.status === 'needs_evidence'
    ).length,
    byHealth,
  };
}

/**
 * Formats a plain-text citation string referencing the issuing authority,
 * effective period, source URL, version, publication date, and review date.
 */
export function formatReferenceCitation(entry) {
  const { project, authority, regulator, location, health } = entry;
  const parts = [
    `${project.title} [${location?.publicCode || project.id}]`,
    `Issuing University: ${authority?.name || project.authorityId}`,
    regulator ? `Regulator: ${regulator.name}` : 'Regulator: Not applicable',
    `Affiliation Stage: ${project.affiliationStage}`,
    `Regulator Stage: ${project.regulatorApprovalStage}`,
    `Effective Period: ${project.effectiveFrom} to ${project.effectiveUntil}`,
    `Version: v${project.provenance.documentVersion}`,
    `Published: ${project.provenance.publishedAt}`,
    `Retrieved: ${project.provenance.retrievedAt}`,
    `Reviewed: ${project.provenance.reviewedAt}`,
    `Health Check (derived): ${health.status}`,
    `Source: ${project.provenance.sourceUrl}`,
    'Note: Reference record only; does not accredit institutions or certify compliance.',
  ];
  return parts.join(' | ');
}

/**
 * Builds flat rows and columns suitable for CSV export with formula-injection protection.
 */
export const EXPORT_CSV_COLUMNS = Object.freeze([
  { key: 'id', label: 'Record ID' },
  { key: 'dataLayer', label: 'Data Layer' },
  { key: 'publicCode', label: 'Public Code' },
  { key: 'institutionName', label: 'Institution' },
  { key: 'courseName', label: 'Course / Program' },
  { key: 'state', label: 'State' },
  { key: 'authorityName', label: 'Issuing University' },
  { key: 'regulatorName', label: 'Statutory Regulator' },
  { key: 'affiliationStage', label: 'Affiliation Stage' },
  { key: 'regulatorApprovalStage', label: 'Regulator Approval Stage' },
  { key: 'intakeApproved', label: 'Reported Intake' },
  { key: 'effectiveFrom', label: 'Effective From' },
  { key: 'effectiveUntil', label: 'Effective Until' },
  { key: 'documentVersion', label: 'Document Version' },
  { key: 'publishedAt', label: 'Published Date' },
  { key: 'retrievedAt', label: 'Retrieved Timestamp' },
  { key: 'reviewedAt', label: 'Reviewed Date' },
  { key: 'healthStatus', label: 'Derived Health Status' },
  { key: 'sourceUrl', label: 'Official Source URL' },
]);

export function buildExportRows(enrichedProjects = [], corrections = []) {
  const projectRows = enrichedProjects.map((entry) => ({
    id: entry.project.id,
    dataLayer: entry.project.dataLayer,
    publicCode: entry.location?.publicCode || '',
    institutionName: entry.location?.institutionName || '',
    courseName: entry.project.courseName,
    state: entry.location?.state || '',
    authorityName: entry.authority?.name || entry.project.authorityId,
    regulatorName: entry.regulator?.name || 'Not applicable',
    affiliationStage: entry.project.affiliationStage,
    regulatorApprovalStage: entry.project.regulatorApprovalStage,
    intakeApproved: entry.project.intakeApproved ?? '',
    effectiveFrom: entry.project.effectiveFrom,
    effectiveUntil: entry.project.effectiveUntil,
    documentVersion: entry.project.provenance?.documentVersion || '',
    publishedAt: entry.project.provenance?.publishedAt || '',
    retrievedAt: entry.project.provenance?.retrievedAt || '',
    reviewedAt: entry.project.provenance?.reviewedAt || '',
    healthStatus: entry.health.status,
    sourceUrl: entry.project.provenance?.sourceUrl || '',
  }));

  const correctionRows = corrections.map((cor) => ({
    id: cor.id,
    dataLayer: DATA_LAYERS.PUBLIC_SUBMISSION,
    publicCode: cor.projectId,
    institutionName: 'Public submission (unverified)',
    courseName: cor.category,
    state: '',
    authorityName: 'Pending editorial verification',
    regulatorName: 'N/A',
    affiliationStage: cor.status,
    regulatorApprovalStage: 'unverified',
    intakeApproved: '',
    effectiveFrom: '',
    effectiveUntil: '',
    documentVersion: 'N/A',
    publishedAt: String(cor.submittedAt || '').slice(0, 10),
    retrievedAt: cor.submittedAt || '',
    reviewedAt: String(cor.updatedAt || '').slice(0, 10),
    healthStatus: 'public_submission',
    sourceUrl: cor.evidenceUrl || '',
  }));

  return [...projectRows, ...correctionRows];
}

export function extractFilterOptions(enrichedProjects = []) {
  const states = Array.from(
    new Set(enrichedProjects.map((e) => e.location?.state).filter(Boolean))
  ).sort();

  const authorityMap = new Map();
  enrichedProjects.forEach((e) => {
    if (e.authority) authorityMap.set(e.authority.id, e.authority.name);
    if (e.regulator) authorityMap.set(e.regulator.id, e.regulator.name);
  });

  const authorities = Array.from(authorityMap.entries())
    .map(([id, name]) => ({ id, name }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const stages = Array.from(
    new Set(enrichedProjects.map((e) => e.project.affiliationStage).filter(Boolean))
  ).sort();

  return { states, authorities, stages };
}
