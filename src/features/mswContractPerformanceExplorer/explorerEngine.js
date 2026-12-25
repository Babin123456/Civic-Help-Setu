/**
 * Search, multi-facet filtering, jurisdiction matching, timelines, and
 * unit-preserving comparison table builders (#5635).
 */

import {
  FACILITY_TYPE_LABELS,
  FRESHNESS_STATUS,
  PROVENANCE,
  indexById,
  matchJurisdiction,
} from './models.js';
import { reconcileDisclosures } from './ingestion.js';

export const DEFAULT_FILTERS = Object.freeze({
  search: '',
  state: '',
  district: '',
  authorityId: '',
  facilityType: '',
  reportingPeriodId: '',
  freshnessStatus: '',
  provenance: '',
  ward: '',
  onlyConflicts: false,
  onlyWithNotices: false,
});

export function getFilterOptions(dataset) {
  const states = Array.from(new Set(dataset.locations.map((l) => l.state))).sort();
  const districts = Array.from(new Set(dataset.locations.map((l) => l.district))).sort();
  const reportingPeriods = Array.from(new Set(dataset.reportingPeriods.map((p) => p.periodId))).sort().reverse();
  const facilityTypes = Array.from(new Set(dataset.assets.map((a) => a.facilityType))).sort();
  const authorities = [...dataset.authorities].sort((a, b) => a.name.localeCompare(b.name));
  return { states, districts, reportingPeriods, facilityTypes, authorities };
}

export function enrichContracts(dataset) {
  const authoritiesById = indexById(dataset.authorities);
  const locationsById = indexById(dataset.locations);
  const assetsById = indexById(dataset.assets);
  const documentsById = indexById(dataset.documents);
  const comparisons = reconcileDisclosures(dataset);

  return dataset.contracts.map((contract) => {
    const authority = authoritiesById.get(contract.authorityId) || null;
    const location = locationsById.get(contract.locationId) || null;
    const asset = assetsById.get(contract.assetId) || null;
    const periods = dataset.reportingPeriods
      .filter((p) => p.contractId === contract.id)
      .sort((a, b) => b.periodId.localeCompare(a.periodId));
    const disclosures = dataset.performanceDisclosures
      .filter((d) => d.contractId === contract.id)
      .sort((a, b) => b.reportingPeriodId.localeCompare(a.reportingPeriodId));
    const inspections = dataset.inspectionFindings
      .filter((i) => i.contractId === contract.id)
      .sort((a, b) => b.issuedDate.localeCompare(a.issuedDate));
    const notices = dataset.correctiveNotices
      .filter((n) => n.contractId === contract.id)
      .sort((a, b) => b.issuedDate.localeCompare(a.issuedDate));
    const linkedDocs = (contract.documentIds || [])
      .map((id) => documentsById.get(id))
      .filter(Boolean);
    const contractComparisons = comparisons.filter((c) => c.contractId === contract.id);

    const hasConflict =
      periods.some((p) => p.status === FRESHNESS_STATUS.CONFLICTING) ||
      contractComparisons.some((c) => c.status === FRESHNESS_STATUS.CONFLICTING);
    const hasMissing = periods.some((p) => p.status === FRESHNESS_STATUS.MISSING);
    const hasStale = periods.some((p) => p.status === FRESHNESS_STATUS.STALE);

    let overallDataStatus = FRESHNESS_STATUS.CURRENT;
    if (hasConflict) overallDataStatus = FRESHNESS_STATUS.CONFLICTING;
    else if (hasMissing) overallDataStatus = FRESHNESS_STATUS.MISSING;
    else if (hasStale) overallDataStatus = FRESHNESS_STATUS.STALE;

    return {
      contract,
      authority,
      location,
      asset,
      periods,
      disclosures,
      inspections,
      notices,
      documents: linkedDocs,
      comparisons: contractComparisons,
      hasConflict,
      hasMissing,
      hasStale,
      overallDataStatus,
      communityObservationCount: dataset.communityObservations.filter((o) => o.contractId === contract.id).length,
    };
  });
}

export function filterContractRecords(dataset, filters = {}) {
  const merged = { ...DEFAULT_FILTERS, ...filters };
  const enriched = enrichContracts(dataset);
  const query = merged.search.trim().toLowerCase();

  return enriched.filter((entry) => {
    const { contract, authority, location, asset, periods, notices, comparisons } = entry;

    if (
      !matchJurisdiction(location, {
        state: merged.state,
        district: merged.district,
        ward: merged.ward,
      })
    ) {
      return false;
    }

    if (merged.authorityId && contract.authorityId !== merged.authorityId) return false;
    if (merged.facilityType && asset?.facilityType !== merged.facilityType) return false;

    if (merged.reportingPeriodId) {
      const hasPeriod = periods.some((p) => p.periodId === merged.reportingPeriodId);
      if (!hasPeriod) return false;
    }

    if (merged.freshnessStatus) {
      const periodMatch = periods.some((p) => p.status === merged.freshnessStatus);
      const cmpMatch = comparisons.some((c) => c.status === merged.freshnessStatus);
      if (!periodMatch && !cmpMatch && entry.overallDataStatus !== merged.freshnessStatus) {
        return false;
      }
    }

    if (merged.provenance === PROVENANCE.COMMUNITY && entry.communityObservationCount === 0) {
      return false;
    }

    if (merged.onlyConflicts && !entry.hasConflict) return false;
    if (merged.onlyWithNotices && notices.length === 0) return false;

    if (query) {
      const haystack = [
        contract.contractCode,
        contract.title,
        contract.serviceScope,
        authority?.name,
        location?.state,
        location?.district,
        location?.ulbName,
        location?.zone,
        location?.locality,
        ...(location?.wards || []),
        asset?.name,
        asset?.programme,
        FACILITY_TYPE_LABELS[asset?.facilityType] || '',
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }

    return true;
  });
}

export function buildComparisonRows(filteredEntries, filters = {}) {
  const rows = [];
  for (const entry of filteredEntries) {
    for (const cmp of entry.comparisons) {
      if (filters.reportingPeriodId && cmp.reportingPeriodId !== filters.reportingPeriodId) continue;
      if (filters.freshnessStatus && cmp.status !== filters.freshnessStatus) continue;
      if (filters.onlyConflicts && cmp.status !== FRESHNESS_STATUS.CONFLICTING) continue;
      if (filters.provenance === PROVENANCE.COMMUNITY) continue;
      rows.push({
        ...cmp,
        contractCode: entry.contract.contractCode,
        contractTitle: entry.contract.title,
        facilityName: entry.asset?.name || entry.contract.assetId,
        state: entry.location?.state || '',
        district: entry.location?.district || '',
        authorityName: entry.authority?.name || '',
      });
    }
  }
  return rows.sort((a, b) => {
    const periodSort = b.reportingPeriodId.localeCompare(a.reportingPeriodId);
    if (periodSort !== 0) return periodSort;
    return a.contractCode.localeCompare(b.contractCode);
  });
}

/**
 * Builds a unified chronological timeline for a selected contract (or all filtered contracts),
 * preserving distinct provenance labels for official, derived, and community entries.
 */
export function buildTimelineEvents(dataset, contractIds = null) {
  const allowed = contractIds ? new Set(contractIds) : null;
  const contractsById = indexById(dataset.contracts);
  const docsById = indexById(dataset.documents);
  const events = [];

  for (const contract of dataset.contracts) {
    if (allowed && !allowed.has(contract.id)) continue;
    events.push({
      id: `tl-contract-${contract.id}`,
      date: contract.startDate,
      contractId: contract.id,
      contractCode: contract.contractCode,
      category: 'contract_start',
      provenance: PROVENANCE.OFFICIAL,
      title: `Contract commenced: ${contract.title}`,
      detail: `Scope targets: ${contract.serviceTargets.map((t) => `${t.metric} (${t.value} ${t.unit})`).join('; ')}`,
      sourceUrl: contract.sourceUrl,
      lastVerifiedDate: contract.lastVerifiedDate,
      checksum: null,
    });
  }

  for (const doc of dataset.documents) {
    if (allowed && !allowed.has(doc.contractId)) continue;
    const contract = contractsById.get(doc.contractId);
    for (const versionEntry of doc.versionHistory || []) {
      events.push({
        id: `tl-doc-${doc.id}-v${versionEntry.version}`,
        date: versionEntry.publishedDate || doc.publishedDate || doc.lastVerifiedDate,
        contractId: doc.contractId,
        contractCode: contract?.contractCode || '',
        category: versionEntry.superseded ? 'document_version_superseded' : 'document_version',
        provenance: doc.provenance,
        title: `${doc.title} (v${versionEntry.version}${versionEntry.superseded ? ' — superseded' : ''})`,
        detail: `${versionEntry.changeNote} • SHA-256: ${versionEntry.checksum ? `${versionEntry.checksum.slice(0, 12)}…` : 'unavailable'}`,
        sourceUrl: doc.sourceUrl,
        lastVerifiedDate: doc.lastVerifiedDate,
        checksum: versionEntry.checksum || null,
      });
    }
  }

  for (const ins of dataset.inspectionFindings) {
    if (allowed && !allowed.has(ins.contractId)) continue;
    const contract = contractsById.get(ins.contractId);
    const doc = docsById.get(ins.documentId);
    events.push({
      id: `tl-insp-${ins.id}`,
      date: ins.issuedDate,
      contractId: ins.contractId,
      contractCode: contract?.contractCode || '',
      category: 'inspection',
      provenance: PROVENANCE.OFFICIAL,
      title: `Inspection finding (${ins.reportingPeriodId}) — ${ins.inspectorAgency}`,
      detail: `${ins.findingText} Observed: ${ins.observedMetrics.map((m) => `${m.metric}: ${m.value} ${m.unit}`).join('; ')}`,
      sourceUrl: doc?.sourceUrl || null,
      lastVerifiedDate: ins.lastVerifiedDate,
      checksum: doc?.checksum || null,
    });
  }

  for (const notice of dataset.correctiveNotices) {
    if (allowed && !allowed.has(notice.contractId)) continue;
    const contract = contractsById.get(notice.contractId);
    const doc = docsById.get(notice.documentId);
    events.push({
      id: `tl-notice-${notice.id}`,
      date: notice.issuedDate,
      contractId: notice.contractId,
      contractCode: contract?.contractCode || '',
      category: 'corrective_notice',
      provenance: PROVENANCE.OFFICIAL,
      title: `Corrective notice (${notice.officialNoticeStatus}) — Due ${notice.dueDate}`,
      detail: notice.directiveText,
      sourceUrl: doc?.sourceUrl || null,
      lastVerifiedDate: notice.lastVerifiedDate,
      checksum: doc?.checksum || null,
    });
  }

  for (const obs of dataset.communityObservations) {
    if (allowed && !allowed.has(obs.contractId)) continue;
    const contract = contractsById.get(obs.contractId);
    events.push({
      id: `tl-com-${obs.id}`,
      date: obs.observedDate,
      contractId: obs.contractId,
      contractCode: contract?.contractCode || '',
      category: 'community_observation',
      provenance: PROVENANCE.COMMUNITY,
      title: `Community observation (separate, unverified) — ${obs.category.replace(/_/g, ' ')}`,
      detail: obs.summary,
      sourceUrl: null,
      lastVerifiedDate: obs.lastVerifiedDate,
      checksum: null,
    });
  }

  return events.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
}

export function summarizeExplorerMetrics(filteredEntries, comparisons, editorialReviews = [], communityObservations = []) {
  const periodStatuses = filteredEntries.flatMap((e) => e.periods.map((p) => p.status));
  return {
    contractCount: filteredEntries.length,
    currentCount: periodStatuses.filter((s) => s === FRESHNESS_STATUS.CURRENT).length,
    staleCount: periodStatuses.filter((s) => s === FRESHNESS_STATUS.STALE).length,
    missingCount: periodStatuses.filter((s) => s === FRESHNESS_STATUS.MISSING).length,
    conflictingCount: periodStatuses.filter((s) => s === FRESHNESS_STATUS.CONFLICTING).length,
    comparisonRowCount: comparisons.length,
    noticeCount: filteredEntries.reduce((sum, e) => sum + e.notices.length, 0),
    communityCount: communityObservations.filter((o) =>
      filteredEntries.some((e) => e.contract.id === o.contractId),
    ).length,
    openReviewCount: editorialReviews.filter((r) =>
      ['pending_review', 'contradiction_flagged', 'held_sensitive'].includes(r.status),
    ).length,
  };
}
