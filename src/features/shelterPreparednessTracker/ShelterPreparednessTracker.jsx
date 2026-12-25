import { useMemo, useState } from 'react';
import {
  DEFAULT_AS_OF_ISO,
  createInitialTrackerState,
} from './catalog.js';
import {
  buildFacilityTimeline,
  buildTrackerSnapshot,
  filterFacilitySummaries,
  flattenActionExportRows,
} from './engine.js';
import { ingestRecordBatch } from './ingestion.js';
import {
  CONTRADICTION_REVIEW_STATUSES,
  CORRECTION_CATEGORIES,
  CORRECTION_STATUSES,
  ROLES,
  buildAccessibleTextSummary,
  buildSafeCsvExport,
  buildSafeJsonExport,
  createCorrectionSubmission,
  detectSensitiveDisclosure,
  hasPermission,
  recordContradictionReview,
  resolveEffectiveRole,
  transitionCorrectionItem,
} from './privacy.js';
import {
  DATA_LAYER_META,
  VERIFICATION_STATUSES,
  diffRecordVersions,
  isSafeHttpsUrl,
} from './schemas.js';
import {
  clearTrackerState,
  loadTrackerState,
  saveTrackerState,
} from './storage.js';
import './tracker.css';

const TABS = [
  { id: 'tracker', label: 'Facility Tracker' },
  { id: 'timelines', label: 'Timelines' },
  { id: 'compare', label: 'Comparison Table' },
  { id: 'sources', label: 'Sources & Health' },
  { id: 'review', label: 'Editorial Review & Corrections' },
  { id: 'exports', label: 'Accessible Exports' },
];

function healthBadgeClass(status) {
  if (status === 'healthy' || status === 'verified_closed_with_doc' || status === 'verified') {
    return 'spt-badge spt-badge-ok';
  }
  if (
    status === 'conflicting' ||
    status === 'conflicting_follow_up' ||
    status === 'checksum_mismatch' ||
    status === 'missing_provenance' ||
    status === 'reopened'
  ) {
    return 'spt-badge spt-badge-danger';
  }
  if (
    status === 'stale' ||
    status === 'review_due_soon' ||
    status === 'unavailable' ||
    status === 'unavailable_source' ||
    status === 'overdue_unverified' ||
    status === 'agency_claim_unverified' ||
    status === 'stale_action_state'
  ) {
    return 'spt-badge spt-badge-warn';
  }
  return 'spt-badge spt-badge-neutral';
}

function humanize(value) {
  return String(value || 'unknown').replace(/_/g, ' ');
}

function LayerBadge({ layer }) {
  const meta = DATA_LAYER_META[layer] || DATA_LAYER_META.derived;
  return (
    <span
      className={`spt-layer-chip spt-layer-${meta.id}`}
      title={meta.description}
    >
      {meta.shortLabel}
    </span>
  );
}

function downloadFile(filename, content, mimeType) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export default function ShelterPreparednessTracker({
  initialAsOf = DEFAULT_AS_OF_ISO,
}) {
  const [state, setState] = useState(() =>
    loadTrackerState(createInitialTrackerState())
  );
  const [activeTab, setActiveTab] = useState('tracker');
  const [role, setRole] = useState('public_viewer');
  const [expandedFacilities, setExpandedFacilities] = useState(() => ({
    'fac-od-analia-mcs': true,
    'fac-tn-vedaranyam-cs': true,
  }));
  const [selectedTimelineFacilityId, setSelectedTimelineFacilityId] =
    useState('fac-od-analia-mcs');
  const [filters, setFilters] = useState({
    query: '',
    state: '',
    district: '',
    authorityId: '',
    reportingPeriodId: '',
    sourceHealth: '',
    verificationStatus: '',
    staleOnly: false,
    conflictOnly: false,
  });

  // Correction submission state
  const [corrForm, setCorrForm] = useState({
    targetRecordId: 'act-tn-fire-exit',
    facilityId: 'fac-tn-vedaranyam-cs',
    category: 'conflicting_disclosure',
    summary: '',
    details: '',
    evidenceUrl: '',
  });
  const [corrMessage, setCorrMessage] = useState(null);
  const [reviewNoteDrafts, setReviewNoteDrafts] = useState({});
  const [contradictionDrafts, setContradictionDrafts] = useState({});

  // Ingestion sandbox state
  const [ingestionInput, setIngestionInput] = useState('');
  const [ingestionResult, setIngestionResult] = useState(null);

  // Export options
  const [includeCommunityExport, setIncludeCommunityExport] = useState(false);

  const effectiveRole = resolveEffectiveRole(role);

  const snapshot = useMemo(
    () => buildTrackerSnapshot(state.records, initialAsOf),
    [state.records, initialAsOf]
  );

  const filteredSummaries = useMemo(
    () => filterFacilitySummaries(snapshot.facilitySummaries, filters),
    [snapshot.facilitySummaries, filters]
  );

  const statesList = useMemo(
    () =>
      Array.from(
        new Set(
          snapshot.facilitySummaries
            .map((s) => s.location?.state)
            .filter(Boolean)
        )
      ).sort(),
    [snapshot.facilitySummaries]
  );

  const districtsList = useMemo(
    () =>
      Array.from(
        new Set(
          snapshot.facilitySummaries
            .filter((s) => !filters.state || s.location?.state === filters.state)
            .map((s) => s.location?.district)
            .filter(Boolean)
        )
      ).sort(),
    [snapshot.facilitySummaries, filters.state]
  );

  const authoritiesList = useMemo(
    () => Array.from(snapshot.index.authorities.values()),
    [snapshot.index.authorities]
  );

  const periodsList = useMemo(
    () => Array.from(snapshot.index.periods.values()),
    [snapshot.index.periods]
  );

  const documentsList = useMemo(
    () => Array.from(snapshot.index.documents.values()),
    [snapshot.index.documents]
  );

  const timelineSummary = useMemo(
    () =>
      snapshot.facilitySummaries.find(
        (s) => s.facility.id === selectedTimelineFacilityId
      ) || snapshot.facilitySummaries[0] || null,
    [snapshot.facilitySummaries, selectedTimelineFacilityId]
  );

  const timelineEvents = useMemo(
    () => buildFacilityTimeline(timelineSummary),
    [timelineSummary]
  );

  const liveSensitivePreview = useMemo(
    () => detectSensitiveDisclosure(`${corrForm.summary}\n${corrForm.details}`),
    [corrForm.summary, corrForm.details]
  );

  const exportRows = useMemo(
    () => flattenActionExportRows(filteredSummaries),
    [filteredSummaries]
  );

  const jsonExportPreview = useMemo(
    () =>
      buildSafeJsonExport({
        records: state.records,
        correctionQueue: state.correctionQueue,
        role: effectiveRole,
        includeCommunitySubmissions: includeCommunityExport,
        exportedAt: initialAsOf,
      }),
    [state.records, state.correctionQueue, effectiveRole, includeCommunityExport, initialAsOf]
  );

  const csvExportPreview = useMemo(
    () => buildSafeCsvExport(exportRows),
    [exportRows]
  );

  const textSummaryPreview = useMemo(
    () =>
      buildAccessibleTextSummary({
        facilitySummaries: filteredSummaries,
        exportedAt: initialAsOf,
      }),
    [filteredSummaries, initialAsOf]
  );

  function persistState(nextState) {
    setState(nextState);
    saveTrackerState(nextState);
  }

  function toggleFacility(id) {
    setExpandedFacilities((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function handleResetFilters() {
    setFilters({
      query: '',
      state: '',
      district: '',
      authorityId: '',
      reportingPeriodId: '',
      sourceHealth: '',
      verificationStatus: '',
      staleOnly: false,
      conflictOnly: false,
    });
  }

  function handleResetSandbox() {
    clearTrackerState();
    setState(createInitialTrackerState());
    setIngestionResult(null);
    setCorrMessage({ type: 'ok', text: 'Sandbox reset to initial illustrative catalog.' });
  }

  function handleCorrectionSubmit(e) {
    e.preventDefault();
    const res = createCorrectionSubmission(corrForm, new Date().toISOString());
    if (!res.valid) {
      setCorrMessage({ type: 'error', text: res.errors.join(' ') });
      return;
    }
    const nextState = {
      ...state,
      correctionQueue: [res.submission, ...state.correctionQueue],
    };
    persistState(nextState);
    setCorrForm((prev) => ({ ...prev, summary: '', details: '', evidenceUrl: '' }));
    setCorrMessage({
      type: 'ok',
      text: res.submission.sensitiveDisclosureFlag
        ? `Submission ${res.submission.id} sanitized and automatically placed in redacted_hold for privacy review.`
        : `Submission ${res.submission.id} added to the community-submitted correction queue.`,
    });
  }

  function handleTriage(item, nextStatus) {
    const note = reviewNoteDrafts[item.id] || '';
    const result = transitionCorrectionItem({
      role: effectiveRole,
      item,
      nextStatus,
      reviewNote: note,
      nowIso: new Date().toISOString(),
    });
    if (!result.ok) {
      setCorrMessage({ type: 'error', text: result.error });
      return;
    }
    const nextState = {
      ...state,
      correctionQueue: state.correctionQueue.map((c) =>
        c.id === item.id ? result.updated : c
      ),
      auditLog: [result.auditEntry, ...state.auditLog],
    };
    persistState(nextState);
    setCorrMessage({
      type: 'ok',
      text: `Updated ${item.id} to "${nextStatus}" as ${effectiveRole}.`,
    });
  }

  function handleContradictionReview(conflict, nextStatus) {
    const existing =
      (state.contradictionReviews || []).find((r) => r.conflictId === conflict.id) || null;
    const note = contradictionDrafts[conflict.id] || '';
    const result = recordContradictionReview({
      role: effectiveRole,
      conflictId: conflict.id,
      existingReview: existing,
      nextStatus,
      reviewNote: note,
      nowIso: new Date().toISOString(),
    });
    if (!result.ok) {
      setCorrMessage({ type: 'error', text: result.error });
      return;
    }
    const remaining = (state.contradictionReviews || []).filter(
      (r) => r.conflictId !== conflict.id
    );
    const nextState = {
      ...state,
      contradictionReviews: [result.review, ...remaining],
      auditLog: [result.auditEntry, ...state.auditLog],
    };
    persistState(nextState);
    setContradictionDrafts((prev) => ({ ...prev, [conflict.id]: '' }));
    setCorrMessage({
      type: 'ok',
      text: `Recorded contradiction review for ${conflict.id} as "${nextStatus}".`,
    });
  }

  function handleRunIngestion() {
    if (!hasPermission(effectiveRole, 'run_ingestion_batch')) {
      setIngestionResult({
        error: `Role "${effectiveRole}" cannot run ingestion batches. Switch preview role to "editor" or "maintainer".`,
      });
      return;
    }
    let parsed;
    try {
      const json = JSON.parse(ingestionInput);
      parsed = Array.isArray(json) ? json : [json];
    } catch {
      setIngestionResult({ error: 'Input must be valid JSON object or array of records.' });
      return;
    }
    const { records, report } = ingestRecordBatch(state.records, parsed);
    persistState({ ...state, records });
    setIngestionResult({ report });
  }

  return (
    <main className="spt-page">
      <div className="spt-container">
        <header className="spt-header">
          <p className="spt-eyebrow">Civic-Help-Setu · Issue #5636 · Schema v1.0.0</p>
          <h1 className="spt-title">
            Public Government Shelter Facility Disaster Preparedness Inspection &amp; Action Plan Tracker
          </h1>
          <p className="spt-subtitle">
            Unified facility-level tracker linking published preparedness inspections, recommended
            corrective actions, responsible agencies, target dates, and follow-up verification
            documents with checksums, version history, and source-health monitoring.
          </p>
        </header>

        <section
          className="spt-notice-banner"
          aria-label="Out of Scope and Non-Certification Notice"
        >
          <strong>Out of Scope &amp; Non-Certification Notice:</strong> This informational
          public-record tracker does <strong>not</strong> certify facility readiness, issue legal
          entitlement decisions, or submit automatic government transactions.{' '}
          <strong>Recommendations ≠ Agency Self-Reports ≠ Verified Closure.</strong> Catalog
          entries use authentic Indian government portal references (<code>.gov.in</code> /{' '}
          <code>.nic.in</code>) as illustrative schema records — always verify live operational
          status directly with the responsible district disaster management authority.
        </section>

        <div className="spt-layer-legend" aria-label="Data layer legend">
          <span className="spt-meta-line"><strong>Data layers:</strong></span>
          <LayerBadge layer="official" />
          <LayerBadge layer="derived" />
          <LayerBadge layer="community_submitted" />
          <span className="spt-meta-line">
            Reference snapshot date: <strong>{initialAsOf.slice(0, 10)}</strong>
          </span>
        </div>

        <section className="spt-kpi-grid" aria-label="Derived factual disclosure counts">
          <div className="spt-kpi-card">
            <div className="spt-kpi-value">{snapshot.totals.facilities}</div>
            <div className="spt-kpi-label">Tracked shelter facilities <LayerBadge layer="derived" /></div>
          </div>
          <div className="spt-kpi-card">
            <div className="spt-kpi-value">{snapshot.totals.documents}</div>
            <div className="spt-kpi-label">Linked official documents</div>
          </div>
          <div className="spt-kpi-card">
            <div className="spt-kpi-value">{snapshot.totals.agencyReportedUnverified}</div>
            <div className="spt-kpi-label">Agency-claimed (unverified)</div>
          </div>
          <div className="spt-kpi-card">
            <div className="spt-kpi-value">{snapshot.totals.verifiedClosed}</div>
            <div className="spt-kpi-label">Verified closed (with doc)</div>
          </div>
          <div className="spt-kpi-card">
            <div className="spt-kpi-value">{snapshot.totals.overdueOrStale}</div>
            <div className="spt-kpi-label">Flagged stale / overdue actions</div>
          </div>
          <div className="spt-kpi-card">
            <div className="spt-kpi-value">{snapshot.totals.conflicts}</div>
            <div className="spt-kpi-label">Active disclosure conflicts</div>
          </div>
        </section>

        <div className="spt-tabs spt-no-print" role="tablist" aria-label="Tracker views">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`tab-${tab.id}`}
              aria-selected={activeTab === tab.id}
              aria-controls={`panel-${tab.id}`}
              className="spt-tab"
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === 'tracker' && (
          <section
            id="panel-tracker"
            role="tabpanel"
            aria-labelledby="tab-tracker"
          >
            <div className="spt-filters">
              <div className="spt-field">
                <label htmlFor="spt-search">Search facility, action, or document</label>
                <input
                  id="spt-search"
                  className="spt-input"
                  type="search"
                  placeholder="e.g. cyclone, ramp, fire exit, Balasore"
                  value={filters.query}
                  onChange={(e) => setFilters((f) => ({ ...f, query: e.target.value }))}
                />
              </div>
              <div className="spt-field">
                <label htmlFor="spt-state">State</label>
                <select
                  id="spt-state"
                  className="spt-select"
                  value={filters.state}
                  onChange={(e) =>
                    setFilters((f) => ({ ...f, state: e.target.value, district: '' }))
                  }
                >
                  <option value="">All states</option>
                  {statesList.map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
              </div>
              <div className="spt-field">
                <label htmlFor="spt-district">District</label>
                <select
                  id="spt-district"
                  className="spt-select"
                  value={filters.district}
                  onChange={(e) => setFilters((f) => ({ ...f, district: e.target.value }))}
                >
                  <option value="">All districts</option>
                  {districtsList.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>
              <div className="spt-field">
                <label htmlFor="spt-authority">Authority / Agency</label>
                <select
                  id="spt-authority"
                  className="spt-select"
                  value={filters.authorityId}
                  onChange={(e) =>
                    setFilters((f) => ({ ...f, authorityId: e.target.value }))
                  }
                >
                  <option value="">All authorities</option>
                  {authoritiesList.map((auth) => (
                    <option key={auth.id} value={auth.id}>{auth.shortName || auth.name}</option>
                  ))}
                </select>
              </div>
              <div className="spt-field">
                <label htmlFor="spt-period">Reporting Period</label>
                <select
                  id="spt-period"
                  className="spt-select"
                  value={filters.reportingPeriodId}
                  onChange={(e) =>
                    setFilters((f) => ({ ...f, reportingPeriodId: e.target.value }))
                  }
                >
                  <option value="">All periods</option>
                  {periodsList.map((p) => (
                    <option key={p.id} value={p.id}>{p.label}</option>
                  ))}
                </select>
              </div>
              <div className="spt-field">
                <label htmlFor="spt-health">Source Health</label>
                <select
                  id="spt-health"
                  className="spt-select"
                  value={filters.sourceHealth}
                  onChange={(e) =>
                    setFilters((f) => ({ ...f, sourceHealth: e.target.value }))
                  }
                >
                  <option value="">Any health state</option>
                  <option value="healthy">Healthy (≤120d)</option>
                  <option value="review_due_soon">Review due soon</option>
                  <option value="stale">Stale (&gt;180d)</option>
                  <option value="conflicting">Conflicting</option>
                  <option value="unavailable">Unavailable / withdrawn</option>
                  <option value="missing_provenance">Missing provenance</option>
                </select>
              </div>
              <div className="spt-field">
                <label htmlFor="spt-verification">Verification Status</label>
                <select
                  id="spt-verification"
                  className="spt-select"
                  value={filters.verificationStatus}
                  onChange={(e) =>
                    setFilters((f) => ({ ...f, verificationStatus: e.target.value }))
                  }
                >
                  <option value="">Any verification status</option>
                  {VERIFICATION_STATUSES.map((st) => (
                    <option key={st} value={st}>{humanize(st)}</option>
                  ))}
                </select>
              </div>
              <div className="spt-checkbox-row">
                <label>
                  <input
                    type="checkbox"
                    checked={filters.staleOnly}
                    onChange={(e) =>
                      setFilters((f) => ({ ...f, staleOnly: e.target.checked }))
                    }
                  />
                  Flagged stale / overdue only
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={filters.conflictOnly}
                    onChange={(e) =>
                      setFilters((f) => ({ ...f, conflictOnly: e.target.checked }))
                    }
                  />
                  Conflicting disclosures only
                </label>
                <button
                  type="button"
                  className="spt-btn spt-btn-secondary spt-btn-sm"
                  onClick={handleResetFilters}
                >
                  Reset filters
                </button>
              </div>
            </div>

            <p className="spt-meta-line" role="status">
              Showing <strong>{filteredSummaries.length}</strong> of{' '}
              <strong>{snapshot.facilitySummaries.length}</strong> shelter facilities.
            </p>

            {filteredSummaries.length === 0 && (
              <div className="spt-card">
                <p>No facilities match the active filters. Try clearing filters above.</p>
              </div>
            )}

            {filteredSummaries.map((entry) => {
              const isOpen = Boolean(expandedFacilities[entry.facility.id]);
              return (
                <article key={entry.facility.id} className="spt-card">
                  <div className="spt-facility-head">
                    <div>
                      <h2 className="spt-facility-title">{entry.facility.name}</h2>
                      <p className="spt-meta-line">
                        {entry.location?.wardOrGramPanchayat}, {entry.location?.subDistrict},{' '}
                        <strong>{entry.location?.district}, {entry.location?.state}</strong> ·{' '}
                        Managing Authority: <strong>{entry.authority?.name || 'Unknown'}</strong>
                      </p>
                      <p className="spt-meta-line">
                        Programme: {entry.facility.programmeName || 'Not disclosed'} · Last verified:{' '}
                        <strong>{entry.lastVerifiedAt ? entry.lastVerifiedAt.slice(0, 10) : 'Unavailable'}</strong>
                        {isSafeHttpsUrl(entry.facility.provenance?.sourceUrl) && (
                          <>
                            {' '}·{' '}
                            <a
                              href={entry.facility.provenance.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              Facility Source
                            </a>
                          </>
                        )}
                      </p>
                      <div className="spt-badges-row">
                        <LayerBadge layer={entry.facility.dataLayer} />
                        <span className={healthBadgeClass(entry.sourceHealth)}>
                          Health: {humanize(entry.sourceHealth)}
                        </span>
                        <span
                          className={
                            entry.jurisdiction.matched
                              ? 'spt-badge spt-badge-ok'
                              : 'spt-badge spt-badge-danger'
                          }
                        >
                          Jurisdiction: {humanize(entry.jurisdiction.status)}
                        </span>
                        <span className="spt-badge spt-badge-neutral">
                          {entry.counts.verifiedClosed}/{entry.counts.totalActions} verified closed
                        </span>
                        {entry.counts.agencyReportedUnverified > 0 && (
                          <span className="spt-badge spt-badge-warn">
                            {entry.counts.agencyReportedUnverified} agency-reported (unverified)
                          </span>
                        )}
                        {entry.counts.conflictingActions > 0 && (
                          <span className="spt-badge spt-badge-danger">
                            {entry.counts.conflictingActions} conflict(s)
                          </span>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="spt-btn spt-btn-secondary spt-btn-sm spt-no-print"
                      aria-expanded={isOpen}
                      onClick={() => toggleFacility(entry.facility.id)}
                    >
                      {isOpen ? 'Hide actions & documents' : `Inspect (${entry.counts.totalActions} actions)`}
                    </button>
                  </div>

                  {isOpen && (
                    <div className="spt-action-list">
                      {entry.actions.map((action) => {
                        const hasConflict = action.conflicts.length > 0;
                        const itemClass = hasConflict
                          ? 'spt-action-item is-conflict'
                          : action.isStale
                            ? 'spt-action-item is-stale'
                            : 'spt-action-item';
                        return (
                          <div key={action.id} className={itemClass}>
                            <div className="spt-facility-head">
                              <strong>{action.title}</strong>
                              <div className="spt-badges-row">
                                <LayerBadge layer={action.dataLayer} />
                                <span className={healthBadgeClass(action.healthState)}>
                                  {action.healthLabel}
                                </span>
                                <span className="spt-badge spt-badge-neutral">
                                  Priority: {action.priority}
                                </span>
                              </div>
                            </div>

                            <div className="spt-status-split">
                              <div>
                                <strong>Recommendation Status:</strong>{' '}
                                <span>{humanize(action.recommendationStatus)}</span>
                                <div className="spt-meta-line">
                                  Responsible: {action.responsibleAuthority?.shortName || 'Unknown'}
                                </div>
                                <div className="spt-meta-line">
                                  Target date: {action.targetDate || 'Missing'}
                                </div>
                              </div>
                              <div>
                                <strong>Verification / Closure Status:</strong>{' '}
                                <span>{humanize(action.verificationStatus)}</span>
                                <div className="spt-meta-line">
                                  Verified closed at:{' '}
                                  {action.verifiedClosedAt
                                    ? action.verifiedClosedAt.slice(0, 10)
                                    : 'Not verified closed'}
                                </div>
                                <div className="spt-meta-line">
                                  Follow-up docs linked: {action.followUpDocs.length}
                                </div>
                              </div>
                            </div>

                            <p className="spt-meta-line">{action.summary}</p>

                            {hasConflict &&
                              action.conflicts.map((conflict) => (
                                <div key={conflict.id} className="spt-conflict-box">
                                  <strong>
                                    Conflicting Official Disclosures ({conflict.conflictFields.join(', ')}) — displayed side-by-side without auto-resolution:
                                  </strong>
                                  <ul>
                                    {conflict.entries.map((ce) => (
                                      <li key={`${conflict.id}-${ce.documentId}`}>
                                        <strong>{ce.documentTitle}</strong>: rec=
                                        {humanize(ce.recommendationStatus)}, verification=
                                        {humanize(ce.verificationStatus)}, target=
                                        {ce.targetDate || 'missing'} ({ce.note})
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              ))}

                            <div className="spt-provenance">
                              Provenance: <strong>{action.provenance?.sourceName}</strong> · Last
                              verified:{' '}
                              <strong>
                                {action.provenance?.lastVerifiedAt
                                  ? action.provenance.lastVerifiedAt.slice(0, 10)
                                  : 'Missing'}
                              </strong>{' '}
                              ·{' '}
                              {isSafeHttpsUrl(action.provenance?.sourceUrl) ? (
                                <a
                                  href={action.provenance.sourceUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                >
                                  Official Source URL
                                </a>
                              ) : (
                                <span>Source URL unavailable</span>
                              )}
                              {action.followUpDocs.map((doc) => (
                                <div key={doc.id}>
                                  Follow-up: <em>{doc.title}</em> ({humanize(doc.provenance?.retrievalStatus)}){' '}
                                  {doc.provenance?.checksum && (
                                    <span className="spt-checksum">
                                      {doc.provenance.checksum.slice(0, 23)}…
                                    </span>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </article>
              );
            })}
          </section>
        )}

        {activeTab === 'timelines' && (
          <section
            id="panel-timelines"
            role="tabpanel"
            aria-labelledby="tab-timelines"
            className="spt-card"
          >
            <div className="spt-field" style={{ maxWidth: 420, marginBottom: '1rem' }}>
              <label htmlFor="spt-timeline-facility">Select Shelter Facility</label>
              <select
                id="spt-timeline-facility"
                className="spt-select"
                value={timelineSummary?.facility.id || ''}
                onChange={(e) => setSelectedTimelineFacilityId(e.target.value)}
              >
                {snapshot.facilitySummaries.map((s) => (
                  <option key={s.facility.id} value={s.facility.id}>
                    {s.facility.name} ({s.location?.district})
                  </option>
                ))}
              </select>
            </div>

            <h2>
              Inspection-to-Verification Timeline: {timelineSummary?.facility.name}
            </h2>
            <p className="spt-meta-line">
              Chronological view showing official documents, archived revisions, target dates,
              agency self-reports, withdrawals, and verified closures distinctly.
            </p>

            <ol className="spt-timeline">
              {timelineEvents.map((ev) => (
                <li key={ev.id} className="spt-timeline-item">
                  <div className="spt-badges-row">
                    <strong>{ev.date.slice(0, 10)}</strong>
                    <LayerBadge layer={ev.dataLayer} />
                    <span className="spt-badge spt-badge-neutral">{humanize(ev.kind)}</span>
                    <span className="spt-meta-line">v{ev.documentVersion}</span>
                  </div>
                  <div><strong>{ev.title}</strong></div>
                  <div className="spt-meta-line">{ev.detail}</div>
                  <div className="spt-provenance">
                    Last verified: {ev.lastVerifiedAt ? ev.lastVerifiedAt.slice(0, 10) : 'Missing'}{' '}
                    {isSafeHttpsUrl(ev.sourceUrl) && (
                      <>
                        ·{' '}
                        <a href={ev.sourceUrl} target="_blank" rel="noopener noreferrer">
                          Source
                        </a>
                      </>
                    )}
                    {ev.checksum && (
                      <>
                        {' '}
                        · <span className="spt-checksum">{ev.checksum.slice(0, 23)}…</span>
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        )}

        {activeTab === 'compare' && (
          <section
            id="panel-compare"
            role="tabpanel"
            aria-labelledby="tab-compare"
            className="spt-card"
          >
            <h2>
              Facility Comparison Table (Factual Counts Only — No Readiness Score){' '}
              <LayerBadge layer="derived" />
            </h2>
            <p className="spt-meta-line">
              Compares facilities across separate recommendation, agency self-report, and verified
              closure columns alongside source-health and jurisdiction checks.
            </p>
            <div className="spt-table-wrap">
              <table className="spt-table">
                <thead>
                  <tr>
                    <th scope="col">Facility</th>
                    <th scope="col">Location / Jurisdiction</th>
                    <th scope="col">Managing Authority</th>
                    <th scope="col">Total Actions</th>
                    <th scope="col">Agency-Reported (Unverified)</th>
                    <th scope="col">Verified Closed</th>
                    <th scope="col">Stale / Overdue</th>
                    <th scope="col">Conflicts</th>
                    <th scope="col">Unavailable Docs</th>
                    <th scope="col">Source Health</th>
                    <th scope="col">Last Verified</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSummaries.map((entry) => (
                    <tr key={entry.facility.id}>
                      <td><strong>{entry.facility.name}</strong></td>
                      <td>
                        {entry.location?.district}, {entry.location?.state}
                        <div className="spt-meta-line">
                          Match: {humanize(entry.jurisdiction.status)}
                        </div>
                      </td>
                      <td>{entry.authority?.shortName || 'Unknown'}</td>
                      <td>{entry.counts.totalActions}</td>
                      <td>{entry.counts.agencyReportedUnverified}</td>
                      <td>{entry.counts.verifiedClosed}</td>
                      <td>{entry.counts.overdueOrStale}</td>
                      <td>{entry.counts.conflictingActions}</td>
                      <td>{entry.counts.unavailableDocs}</td>
                      <td>
                        <span className={healthBadgeClass(entry.sourceHealth)}>
                          {humanize(entry.sourceHealth)}
                        </span>
                      </td>
                      <td>{entry.lastVerifiedAt ? entry.lastVerifiedAt.slice(0, 10) : 'Unavailable'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {activeTab === 'sources' && (
          <section
            id="panel-sources"
            role="tabpanel"
            aria-labelledby="tab-sources"
          >
            <div className="spt-card">
              <h2>Document Checksums, Source Health &amp; Version History</h2>
              <div className="spt-table-wrap">
                <table className="spt-table">
                  <thead>
                    <tr>
                      <th scope="col">Document</th>
                      <th scope="col">Version / Status</th>
                      <th scope="col">Health</th>
                      <th scope="col">Checksum</th>
                      <th scope="col">Retrieved / Verified</th>
                      <th scope="col">Source</th>
                    </tr>
                  </thead>
                  <tbody>
                    {documentsList.map((doc) => {
                      const health = snapshot.recordHealthMap.get(doc.id);
                      const check = snapshot.checksumMap.get(doc.id);
                      return (
                        <tr key={doc.id}>
                          <td>
                            <strong>{doc.title}</strong>
                            <div className="spt-meta-line">{doc.id} · {humanize(doc.documentType)}</div>
                          </td>
                          <td>
                            v{doc.provenance?.documentVersion}
                            <div className="spt-meta-line">
                              {humanize(doc.provenance?.retrievalStatus)}
                            </div>
                          </td>
                          <td>
                            <span className={healthBadgeClass(health?.status)}>
                              {health?.label || 'Unknown'}
                            </span>
                          </td>
                          <td>
                            <span className={healthBadgeClass(check?.status)}>
                              {humanize(check?.status)}
                            </span>
                            {doc.provenance?.checksum && (
                              <div className="spt-checksum">
                                {doc.provenance.checksum.slice(0, 22)}…
                              </div>
                            )}
                          </td>
                          <td>
                            Ret: {doc.provenance?.retrievedAt?.slice(0, 10) || 'Missing'}
                            <div className="spt-meta-line">
                              Ver: {doc.provenance?.lastVerifiedAt?.slice(0, 10) || 'Missing'}
                            </div>
                          </td>
                          <td>
                            {isSafeHttpsUrl(doc.provenance?.sourceUrl) ? (
                              <a
                                href={doc.provenance.sourceUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                Portal Link
                              </a>
                            ) : (
                              'Invalid/Missing'
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {documentsList.some((d) => d.archivedHistory?.length > 0) && (
                <div style={{ marginTop: '1rem' }}>
                  <h3>Archived Version History Diffs</h3>
                  {documentsList
                    .filter((d) => d.archivedHistory?.length > 0)
                    .map((doc) => {
                      const prev = doc.archivedHistory[doc.archivedHistory.length - 1];
                      const diffs = diffRecordVersions(prev, doc);
                      return (
                        <div key={`diff-${doc.id}`} className="spt-card">
                          <strong>
                            {doc.title} (v{prev.provenance?.documentVersion} → v
                            {doc.provenance?.documentVersion})
                          </strong>
                          <table className="spt-diff-table">
                            <thead>
                              <tr>
                                <th scope="col">Field</th>
                                <th scope="col">Previous (Archived)</th>
                                <th scope="col">Active</th>
                              </tr>
                            </thead>
                            <tbody>
                              {diffs.slice(0, 8).map((row) => (
                                <tr key={`${doc.id}-${row.field}`}>
                                  <td><code>{row.field}</code></td>
                                  <td>{String(row.before)}</td>
                                  <td>{String(row.after)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>

            <div className="spt-card">
              <h2>Ingestion Validation Sandbox (Editor / Maintainer Preview)</h2>
              <p className="spt-meta-line">
                Validates schema v1.0.0 (and migrates v0.9.0), HTTPS <code>.gov.in</code> /{' '}
                <code>.nic.in</code> URLs, checksums, duplicate detection, version monotonicity, and
                blocks premature verified closure or PII/certification fields. Current preview role:{' '}
                <strong>{effectiveRole}</strong>.
              </p>
              <textarea
                aria-label="JSON payload for ingestion validation"
                className="spt-textarea"
                rows={6}
                placeholder='[{"schemaVersion":"1.0.0","id":"doc-demo-1","entityType":"document",...}]'
                value={ingestionInput}
                onChange={(e) => setIngestionInput(e.target.value)}
              />
              <div className="spt-badges-row" style={{ marginTop: '0.6rem' }}>
                <button
                  type="button"
                  className="spt-btn"
                  onClick={handleRunIngestion}
                >
                  Validate &amp; Ingest Batch
                </button>
                <button
                  type="button"
                  className="spt-btn spt-btn-secondary"
                  onClick={handleResetSandbox}
                >
                  Reset Sandbox Data
                </button>
              </div>
              {ingestionResult?.error && (
                <div className="spt-alert-error" role="alert">{ingestionResult.error}</div>
              )}
              {ingestionResult?.report && (
                <div className="spt-alert-ok" role="status">
                  Accepted: {ingestionResult.report.accepted.length} · Updated:{' '}
                  {ingestionResult.report.updated.length} · Duplicates skipped:{' '}
                  {ingestionResult.report.skippedDuplicates.length} · Rejected:{' '}
                  {ingestionResult.report.rejected.length}
                  {ingestionResult.report.rejected.length > 0 && (
                    <ul>
                      {ingestionResult.report.rejected.map((r) => (
                        <li key={r.id}>
                          <strong>{r.id}</strong>: {r.errors.join(' ')}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </section>
        )}

        {activeTab === 'review' && (
          <section id="panel-review" role="tabpanel" aria-labelledby="tab-review">
            <div className="spt-card">
              <div className="spt-facility-head">
                <div>
                  <h2>Editorial Review, Contradictions &amp; Correction Workflow</h2>
                  <p className="spt-meta-line">
                    <strong>Client-side role preview only.</strong> Production deployments must
                    enforce RBAC via server-verified identity claims. Unknown roles fail closed to{' '}
                    <code>public_viewer</code>.
                  </p>
                </div>
                <div className="spt-field" style={{ minWidth: 200 }}>
                  <label htmlFor="spt-role-select">Preview Role</label>
                  <select
                    id="spt-role-select"
                    className="spt-select"
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                  >
                    {ROLES.map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </div>
              </div>
              {corrMessage && (
                <div
                  className={corrMessage.type === 'error' ? 'spt-alert-error' : 'spt-alert-ok'}
                  role="status"
                >
                  {corrMessage.text}
                </div>
              )}
            </div>

            <div className="spt-grid-2">
              <div className="spt-card">
                <h3>Submit Correction or Flag Sensitive Disclosure</h3>
                <p className="spt-meta-line">
                  Submissions enter the <strong>community-submitted</strong> layer and never
                  overwrite official records directly. Personal IDs, phone numbers, emails, and
                  identities are automatically redacted.
                </p>
                <form onSubmit={handleCorrectionSubmit}>
                  <div className="spt-field" style={{ marginBottom: '0.6rem' }}>
                    <label htmlFor="spt-corr-target">Target Record / Action ID</label>
                    <input
                      id="spt-corr-target"
                      className="spt-input"
                      value={corrForm.targetRecordId}
                      onChange={(e) =>
                        setCorrForm((f) => ({ ...f, targetRecordId: e.target.value }))
                      }
                    />
                  </div>
                  <div className="spt-field" style={{ marginBottom: '0.6rem' }}>
                    <label htmlFor="spt-corr-cat">Category</label>
                    <select
                      id="spt-corr-cat"
                      className="spt-select"
                      value={corrForm.category}
                      onChange={(e) =>
                        setCorrForm((f) => ({ ...f, category: e.target.value }))
                      }
                    >
                      {CORRECTION_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>{humanize(cat)}</option>
                      ))}
                    </select>
                  </div>
                  <div className="spt-field" style={{ marginBottom: '0.6rem' }}>
                    <label htmlFor="spt-corr-summary">Summary (no personal data)</label>
                    <input
                      id="spt-corr-summary"
                      className="spt-input"
                      placeholder="Describe the discrepancy or updated notice"
                      value={corrForm.summary}
                      onChange={(e) =>
                        setCorrForm((f) => ({ ...f, summary: e.target.value }))
                      }
                    />
                  </div>
                  <div className="spt-field" style={{ marginBottom: '0.6rem' }}>
                    <label htmlFor="spt-corr-details">Details (optional)</label>
                    <textarea
                      id="spt-corr-details"
                      className="spt-textarea"
                      rows={3}
                      value={corrForm.details}
                      onChange={(e) =>
                        setCorrForm((f) => ({ ...f, details: e.target.value }))
                      }
                    />
                  </div>
                  <div className="spt-field" style={{ marginBottom: '0.6rem' }}>
                    <label htmlFor="spt-corr-url">Supporting HTTPS URL (optional)</label>
                    <input
                      id="spt-corr-url"
                      className="spt-input"
                      type="url"
                      placeholder="https://example.gov.in/notice.pdf"
                      value={corrForm.evidenceUrl}
                      onChange={(e) =>
                        setCorrForm((f) => ({ ...f, evidenceUrl: e.target.value }))
                      }
                    />
                  </div>
                  {liveSensitivePreview.hasSensitiveContent && (
                    <div className="spt-alert-error" role="alert">
                      Sensitive content detected ({liveSensitivePreview.findings.map((f) => f.type).join(', ')}).
                      This submission will be automatically redacted and placed in{' '}
                      <strong>redacted_hold</strong>.
                    </div>
                  )}
                  <button type="submit" className="spt-btn">
                    Submit to Editorial Queue
                  </button>
                </form>
              </div>

              <div className="spt-card">
                <h3>Editorial Queue ({state.correctionQueue.length})</h3>
                {!hasPermission(effectiveRole, 'view_correction_queue') && (
                  <p className="spt-meta-line">
                    Queue details require <code>contributor</code> or higher role preview. Public
                    viewers may submit sanitized corrections.
                  </p>
                )}
                {hasPermission(effectiveRole, 'view_correction_queue') &&
                  state.correctionQueue.map((item) => (
                    <div key={item.id} className="spt-action-item" style={{ marginBottom: '0.7rem' }}>
                      <div className="spt-badges-row">
                        <LayerBadge layer="community_submitted" />
                        <span
                          className={
                            item.sensitiveDisclosureFlag
                              ? 'spt-badge spt-badge-danger'
                              : 'spt-badge spt-badge-warn'
                          }
                        >
                          {humanize(item.status)}
                        </span>
                        <span className="spt-meta-line">{humanize(item.category)}</span>
                      </div>
                      <div><strong>{item.summary}</strong></div>
                      {item.details && <div className="spt-meta-line">{item.details}</div>}
                      {item.reviewNotes && (
                        <div className="spt-meta-line">
                          <em>Review note: {item.reviewNotes}</em>
                        </div>
                      )}
                      {hasPermission(effectiveRole, 'triage_correction') && (
                        <div style={{ marginTop: '0.5rem' }}>
                          <input
                            aria-label={`Review note for ${item.id}`}
                            className="spt-input"
                            placeholder="Add sanitized editorial note"
                            value={reviewNoteDrafts[item.id] || ''}
                            onChange={(e) =>
                              setReviewNoteDrafts((prev) => ({
                                ...prev,
                                [item.id]: e.target.value,
                              }))
                            }
                          />
                          <div className="spt-badges-row">
                            {CORRECTION_STATUSES.map((st) => (
                              <button
                                key={st}
                                type="button"
                                className="spt-btn spt-btn-secondary spt-btn-sm"
                                onClick={() => handleTriage(item, st)}
                              >
                                Mark {humanize(st)}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
              </div>
            </div>

            <div className="spt-card">
              <h3>Active Contradictions Editorial Review ({snapshot.conflicts.length})</h3>
              <p className="spt-meta-line">
                Conflicting official disclosures are preserved side-by-side and never
                auto-resolved. Editorial review notes are stored in the{' '}
                <LayerBadge layer="derived" /> layer and do not override official sources.
              </p>
              {snapshot.conflicts.length === 0 && (
                <p className="spt-meta-line">No active disclosure conflicts detected.</p>
              )}
              {snapshot.conflicts.map((conflict) => {
                const review = (state.contradictionReviews || []).find(
                  (r) => r.conflictId === conflict.id
                );
                return (
                  <div key={conflict.id} className="spt-conflict-box" style={{ marginBottom: '0.75rem' }}>
                    <div className="spt-badges-row">
                      <LayerBadge layer="derived" />
                      <span className="spt-badge spt-badge-danger">
                        Fields: {conflict.conflictFields.join(', ')}
                      </span>
                      <span className="spt-badge spt-badge-warn">
                        Review: {humanize(review?.status || 'open_editorial_review')}
                      </span>
                    </div>
                    <div>
                      <strong>Conflict {conflict.id}</strong> (action: <code>{conflict.actionId}</code>)
                    </div>
                    <ul>
                      {conflict.entries.map((ce) => (
                        <li key={`${conflict.id}-rev-${ce.documentId}`}>
                          <strong>{ce.documentTitle}</strong> — rec:{' '}
                          {humanize(ce.recommendationStatus)}, verification:{' '}
                          {humanize(ce.verificationStatus)}, target: {ce.targetDate || 'missing'}
                        </li>
                      ))}
                    </ul>
                    {review?.note && (
                      <div className="spt-meta-line">
                        <em>
                          Editorial note ({review.reviewerRole || 'reviewer'},{' '}
                          {review.updatedAt?.slice(0, 10) || 'undated'}): {review.note}
                        </em>
                      </div>
                    )}
                    {hasPermission(effectiveRole, 'review_contradiction') && (
                      <div style={{ marginTop: '0.5rem' }}>
                        <input
                          aria-label={`Contradiction review note for ${conflict.id}`}
                          className="spt-input"
                          placeholder="Add sanitized contradiction review note"
                          value={contradictionDrafts[conflict.id] || ''}
                          onChange={(e) =>
                            setContradictionDrafts((prev) => ({
                              ...prev,
                              [conflict.id]: e.target.value,
                            }))
                          }
                        />
                        <div className="spt-badges-row">
                          {CONTRADICTION_REVIEW_STATUSES.map((st) => (
                            <button
                              key={st}
                              type="button"
                              className="spt-btn spt-btn-secondary spt-btn-sm"
                              onClick={() => handleContradictionReview(conflict, st)}
                            >
                              Set {humanize(st)}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="spt-card">
              <h3>Editorial Audit Log ({state.auditLog.length})</h3>
              {!hasPermission(effectiveRole, 'view_audit_log') ? (
                <p className="spt-meta-line">
                  Audit log viewing requires <code>reviewer</code> or higher role preview.
                </p>
              ) : (
                <div className="spt-table-wrap">
                  <table className="spt-table">
                    <thead>
                      <tr>
                        <th scope="col">Timestamp</th>
                        <th scope="col">Role</th>
                        <th scope="col">Action</th>
                        <th scope="col">Target</th>
                        <th scope="col">Transition</th>
                        <th scope="col">Note</th>
                      </tr>
                    </thead>
                    <tbody>
                      {state.auditLog.map((entry) => (
                        <tr key={entry.id}>
                          <td>{entry.at?.slice(0, 19).replace('T', ' ') || 'Unknown'}</td>
                          <td>{entry.actorRole}</td>
                          <td>{humanize(entry.action)}</td>
                          <td><code>{entry.targetId}</code></td>
                          <td>
                            {humanize(entry.fromStatus)} → {humanize(entry.toStatus)}
                          </td>
                          <td>{entry.note}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        )}

        {activeTab === 'exports' && (
          <section id="panel-exports" role="tabpanel" aria-labelledby="tab-exports" className="spt-card">
            <h2>Accessible &amp; Safe Exports</h2>
            <p className="spt-meta-line">
              JSON exports strip forbidden PII/certification keys and exclude unverified community
              submissions unless an <code>editor</code> or <code>maintainer</code> explicitly opts
              in. CSV exports neutralize spreadsheet formula-injection prefixes.
            </p>
            <div className="spt-badges-row spt-no-print" style={{ marginBottom: '0.85rem' }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.85rem' }}>
                <input
                  type="checkbox"
                  checked={includeCommunityExport}
                  disabled={!hasPermission(effectiveRole, 'export_community_opt_in')}
                  onChange={(e) => setIncludeCommunityExport(e.target.checked)}
                />
                Include unverified community submissions (editor/maintainer only)
              </label>
            </div>
            <div className="spt-badges-row spt-no-print" style={{ marginBottom: '1rem' }}>
              <button
                type="button"
                className="spt-btn"
                onClick={() =>
                  downloadFile(
                    'shelter-preparedness-tracker.json',
                    jsonExportPreview,
                    'application/json'
                  )
                }
              >
                Download JSON
              </button>
              <button
                type="button"
                className="spt-btn spt-btn-secondary"
                onClick={() =>
                  downloadFile(
                    'shelter-preparedness-actions.csv',
                    csvExportPreview,
                    'text/csv;charset=utf-8'
                  )
                }
              >
                Download CSV (Formula-Safe)
              </button>
              <button
                type="button"
                className="spt-btn spt-btn-secondary"
                onClick={() =>
                  downloadFile(
                    'shelter-preparedness-summary.txt',
                    textSummaryPreview,
                    'text/plain;charset=utf-8'
                  )
                }
              >
                Download Accessible Text Summary
              </button>
              <button
                type="button"
                className="spt-btn spt-btn-secondary"
                onClick={() => {
                  if (typeof window !== 'undefined' && window.print) window.print();
                }}
              >
                Print View
              </button>
            </div>

            <h3>Accessible Text Summary Preview</h3>
            <pre className="spt-pre">{textSummaryPreview}</pre>
          </section>
        )}

        <footer className="spt-footer">
          Maintainer docs: <code>docs/issue-5636-shelter-preparedness-tracker.md</code> · All
          material fields retain source provenance, retrieval timestamps, checksums, and last-verified
          dates. Browser sandbox changes remain local and are not transmitted remotely.
        </footer>
      </div>
    </main>
  );
}
