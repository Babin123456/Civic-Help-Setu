/**
 * Search, multi-facet filtering, comparison table builder, transition timeline,
 * family transition checklist generator, and neutral KPI engine (#5634).
 */

import { DEFAULT_STALE_AFTER_DAYS, computeDataState, matchJurisdiction } from './models.js';
import { assessSourceHealth } from './ingestion.js';

/**
 * Filter boundary notices using search text and structured facets.
 */
export function filterBoundaryNotices(dataset, filters = {}, options = {}) {
  const {
    referenceDate = dataset?.meta?.referenceDate || new Date().toISOString().slice(0, 10),
    staleAfterDays = dataset?.meta?.staleAfterDays || DEFAULT_STALE_AFTER_DAYS,
  } = options;

  const {
    query = '',
    stateCode = 'all',
    academicYear = 'all',
    dataState = 'all',
    changeType = 'all',
    status = 'all',
  } = filters;

  const normQuery = query.trim().toLowerCase();
  const authoritiesById = new Map((dataset?.authorities || []).map((a) => [a.id, a]));
  const locationsById = new Map((dataset?.locations || []).map((l) => [l.id, l]));
  const docsById = new Map((dataset?.documents || []).map((d) => [d.id, d]));

  return (dataset?.boundaryNotices || [])
    .map((notice) => {
      const authority = authoritiesById.get(notice.authorityId) || null;
      const affectedLocations = (notice.affectedLocationIds || [])
        .map((id) => locationsById.get(id))
        .filter(Boolean);
      const linkedDocs = (notice.officialDocumentIds || [])
        .map((id) => docsById.get(id))
        .filter(Boolean);
      const effectiveDataState = computeDataState(notice, { referenceDate, staleAfterDays });
      return {
        ...notice,
        effectiveDataState,
        authority,
        affectedLocations,
        linkedDocs,
      };
    })
    .filter((notice) => {
      if (stateCode !== 'all' && notice.authority?.stateCode !== stateCode) return false;
      if (academicYear !== 'all' && notice.effectiveAcademicYear !== academicYear) return false;
      if (dataState !== 'all' && notice.effectiveDataState !== dataState) return false;
      if (changeType !== 'all' && notice.changeType !== changeType) return false;
      if (status !== 'all' && notice.status !== status) return false;

      if (normQuery) {
        const haystack = [
          notice.title,
          notice.orderNumber,
          notice.summary,
          notice.transportAdvisory,
          notice.effectiveAcademicYear,
          notice.authority?.name || '',
          notice.authority?.state || '',
          notice.authority?.district || '',
          ...notice.affectedLocations.flatMap((l) => [l.block, l.ward, ...(l.habitations || [])]),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(normQuery)) return false;
      }

      return true;
    });
}

/**
 * Build flat, provenance-annotated notice/school comparison table rows.
 * Derived change classifications remain explicitly labelled "derived".
 */
export function buildComparisonRows(dataset, options = {}) {
  const {
    noticeIds = null,
    referenceDate = dataset?.meta?.referenceDate || new Date().toISOString().slice(0, 10),
    staleAfterDays = dataset?.meta?.staleAfterDays || DEFAULT_STALE_AFTER_DAYS,
  } = options;

  const allowSet = Array.isArray(noticeIds) ? new Set(noticeIds) : null;
  const noticesById = new Map((dataset?.boundaryNotices || []).map((n) => [n.id, n]));
  const authoritiesById = new Map((dataset?.authorities || []).map((a) => [a.id, a]));
  const locationsById = new Map((dataset?.locations || []).map((l) => [l.id, l]));
  const assetsById = new Map((dataset?.assets || []).map((a) => [a.id, a]));
  const docsById = new Map((dataset?.documents || []).map((d) => [d.id, d]));
  const contactsByAuthority = new Map();
  for (const cnt of dataset?.enquiryContacts || []) {
    if (!contactsByAuthority.has(cnt.authorityId)) {
      contactsByAuthority.set(cnt.authorityId, cnt);
    }
  }

  return (dataset?.schoolMappings || [])
    .filter((mapping) => !allowSet || allowSet.has(mapping.noticeId))
    .map((mapping) => {
      const notice = noticesById.get(mapping.noticeId);
      const authority = notice ? authoritiesById.get(notice.authorityId) : null;
      const location = locationsById.get(mapping.locationId) || null;
      const school = assetsById.get(mapping.schoolId) || null;
      const primaryDoc = notice?.officialDocumentIds?.length
        ? docsById.get(notice.officialDocumentIds[0])
        : null;
      const contact = authority ? contactsByAuthority.get(authority.id) : null;
      const dataState = notice
        ? computeDataState(notice, { referenceDate, staleAfterDays })
        : 'missing';

      return {
        id: mapping.id,
        noticeId: mapping.noticeId,
        noticeTitle: notice?.title || 'Unknown notice',
        orderNumber: notice?.orderNumber || 'N/A',
        noticeStatus: notice?.status || 'unknown',
        provenance: mapping.provenance || 'official',
        derivedBadge: 'derived',
        dataState,
        state: authority?.state || 'Unknown',
        stateCode: authority?.stateCode || '',
        district: authority?.district || 'Unknown',
        block: location?.block || 'Unknown',
        ward: location?.ward || 'Unknown',
        jurisdictionKey: location?.jurisdictionKey || '',
        effectiveAcademicYear: mapping.effectiveAcademicYear || notice?.effectiveAcademicYear || '',
        schoolId: mapping.schoolId,
        schoolName: school?.name || mapping.schoolId,
        schoolStage: school?.schoolStage || '',
        gradesCovered: mapping.gradesCovered || '',
        changeType: mapping.changeType,
        priorCampusLabel: mapping.priorCampusLabel || 'Not listed in order',
        note: mapping.note || '',
        transportSupportNote: school?.transportSupportNote || notice?.transportAdvisory || '',
        officialSourceUrl: primaryDoc?.sourceUrl || authority?.portalUrl || '',
        retrievedAt: primaryDoc?.retrievedAt || null,
        checksum: primaryDoc?.checksum || null,
        checksumUnavailableReason: primaryDoc?.checksumUnavailableReason || null,
        lastVerifiedDate: mapping.lastVerifiedDate || notice?.lastVerifiedDate || '',
        enquiryOffice: contact?.officeName || authority?.name || 'District Education Office',
        enquiryPortalUrl: contact?.portalUrl || authority?.portalUrl || '',
        hasConflict: Boolean(notice?.hasConflict) || mapping.changeType === 'disputed',
        missingFields: notice?.missingFields || [],
      };
    });
}

/**
 * Build a derived side-by-side diff comparing a prior notice with a revised notice.
 */
export function buildNoticeDiff(dataset, revisedNoticeId) {
  const notices = dataset?.boundaryNotices || [];
  const revised = notices.find((n) => n.id === revisedNoticeId);
  if (!revised) return null;

  const prior = revised.priorNoticeId
    ? notices.find((n) => n.id === revised.priorNoticeId) || null
    : null;
  const assetsById = new Map((dataset?.assets || []).map((a) => [a.id, a]));
  const mappings = dataset?.schoolMappings || [];

  const priorSchoolIds = new Set(
    prior ? mappings.filter((m) => m.noticeId === prior.id).map((m) => m.schoolId) : []
  );
  const revisedMappings = mappings.filter((m) => m.noticeId === revised.id);
  const revisedSchoolIds = new Set(revisedMappings.map((m) => m.schoolId));

  const added = [];
  const retained = [];
  const removed = [];
  const disputed = [];

  for (const mapping of revisedMappings) {
    const label = assetsById.get(mapping.schoolId)?.name || mapping.schoolId;
    if (mapping.changeType === 'disputed') {
      disputed.push({ id: mapping.schoolId, name: label, note: mapping.note });
    } else if (!prior || !priorSchoolIds.has(mapping.schoolId)) {
      if (mapping.changeType === 'retained') {
        retained.push({ id: mapping.schoolId, name: label, note: mapping.note });
      } else {
        added.push({ id: mapping.schoolId, name: label, note: mapping.note, changeType: mapping.changeType });
      }
    } else {
      retained.push({ id: mapping.schoolId, name: label, note: mapping.note });
    }
  }

  if (prior) {
    for (const sid of priorSchoolIds) {
      if (!revisedSchoolIds.has(sid)) {
        removed.push({ id: sid, name: assetsById.get(sid)?.name || sid });
      }
    }
  }

  return {
    provenance: 'derived',
    revisedNoticeId: revised.id,
    revisedOrderNumber: revised.orderNumber,
    revisedAcademicYear: revised.effectiveAcademicYear,
    priorNoticeId: prior?.id || null,
    priorOrderNumber: prior?.orderNumber || null,
    priorAcademicYear: prior?.effectiveAcademicYear || null,
    hasPriorBaseline: Boolean(prior),
    added,
    retained,
    removed,
    disputed,
    note: prior
      ? 'Derived diff compares listed schools between prior baseline and revised order. Verify final applicability with the authority.'
      : 'No prior baseline order linked; showing current notice school listings only.',
  };
}

/**
 * Build chronological timeline entries across all filtered or selected notices.
 */
export function buildTransitionTimeline(dataset, noticeId = null) {
  const docsById = new Map((dataset?.documents || []).map((d) => [d.id, d]));
  const notices = (dataset?.boundaryNotices || []).filter((n) => !noticeId || n.id === noticeId);
  const events = [];

  for (const notice of notices) {
    for (const ev of notice.timelineEvents || []) {
      const doc = ev.sourceDocumentId ? docsById.get(ev.sourceDocumentId) : null;
      events.push({
        id: `${notice.id}-${ev.date}-${ev.label}`,
        date: ev.date,
        label: ev.label,
        detail: ev.detail,
        noticeId: notice.id,
        noticeTitle: notice.title,
        orderNumber: notice.orderNumber,
        effectiveAcademicYear: notice.effectiveAcademicYear,
        dataState: notice.dataState,
        provenance: 'official',
        sourceUrl: doc?.sourceUrl || null,
        checksumPrefix: doc?.checksum ? doc.checksum.slice(0, 12) : null,
        lastVerifiedDate: doc?.lastVerifiedDate || notice.lastVerifiedDate,
      });
    }
  }

  return events.sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Generate a practical, non-binding family transition checklist tailored to a notice state.
 */
export function buildFamilyTransitionChecklist(notice, matchResult = null) {
  const items = [
    {
      id: 'chk-verify-order',
      label: 'Download or inspect the official boundary order',
      detail: notice
        ? `Check order ${notice.orderNumber} (last verified ${notice.lastVerifiedDate}) on the official education portal.`
        : 'Confirm the latest district circular or corrigendum before relying on summaries.',
    },
    {
      id: 'chk-confirm-address',
      label: 'Confirm address-level school applicability with DEO/BEO',
      detail: matchResult?.referralRequired
        ? 'Referral flagged: ask the officer in writing which school code covers your street/habitation.'
        : 'Even on matched wards, re-confirm street/pocket boundaries before submission.',
    },
    {
      id: 'chk-academic-year',
      label: 'Check effective academic year & admission enquiry window',
      detail: notice
        ? `Note effective academic year ${notice.effectiveAcademicYear}${notice.objectionDeadline ? ` and enquiry window date ${notice.objectionDeadline}` : ''}.`
        : 'Confirm whether changes apply mid-year or from the next April/June academic session.',
    },
    {
      id: 'chk-transport-safety',
      label: 'Verify transport routes, bus passes & walking safety',
      detail:
        notice?.transportAdvisory ||
        'Confirm feeder bus routes, pedestrian crossings, and walking-distance norms with the school.',
    },
    {
      id: 'chk-record-continuity',
      label: 'Ask about sibling, TC & mid-day meal / scholarship continuity',
      detail:
        'Keep copies of school-level enquiry notes locally. Do not share child IDs or Aadhaar in public feedback forms.',
    },
  ];

  if (notice?.hasConflict) {
    items.unshift({
      id: 'chk-resolve-conflict',
      label: 'Request written clarification on conflicting notices',
      detail:
        'Multiple official circulars disagree for this area. Obtain a signed or portal-published clarification before purchasing uniforms or transport passes.',
    });
  }

  if (notice?.dataState === 'missing' || notice?.missingFields?.length > 0) {
    items.unshift({
      id: 'chk-request-annex',
      label: 'Request the missing affected-school annex PDF',
      detail: `Missing field(s): ${(notice.missingFields || []).join(', ')}. Contact the Block/District Education Office directly.`,
    });
  }

  if (notice?.dataState === 'stale') {
    items.unshift({
      id: 'chk-check-newer',
      label: 'Ask whether a newer order superseded this stale notice',
      detail: `Last verified on ${notice.lastVerifiedDate} (> 90 days ago). Confirm active status with the education office.`,
    });
  }

  return items;
}

/**
 * Compute neutral, factual KPI counts without scores, grades, or verdicts.
 */
export function computePlannerSummary(dataset, options = {}) {
  const referenceDate = dataset?.meta?.referenceDate || new Date().toISOString().slice(0, 10);
  const staleAfterDays = dataset?.meta?.staleAfterDays || DEFAULT_STALE_AFTER_DAYS;

  const notices = dataset?.boundaryNotices || [];
  const states = notices.map((n) => computeDataState(n, { referenceDate, staleAfterDays }));
  const health = assessSourceHealth(dataset, { referenceDate, staleAfterDays });

  return {
    totalNotices: notices.length,
    totalSchoolsTracked: (dataset?.assets || []).filter((a) => a.assetType === 'government_school').length,
    totalAuthorities: (dataset?.authorities || []).length,
    currentCount: states.filter((s) => s === 'current').length,
    staleCount: states.filter((s) => s === 'stale').length,
    missingCount: states.filter((s) => s === 'missing').length,
    conflictingCount: states.filter((s) => s === 'conflicting').length,
    openReviewsCount: (dataset?.editorialReviews || []).filter(
      (r) => r.status !== 'approved_public' && r.status !== 'withdrawn'
    ).length,
    communityNotesCount: (dataset?.communityObservations || []).length,
    sourceHealth: health,
  };
}

export { matchJurisdiction };
