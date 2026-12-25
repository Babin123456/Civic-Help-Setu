import { useMemo, useState } from 'react';
import {
  DEFAULT_AS_OF_ISO,
  createInitialTrackerState,
} from './dataset.js';
import {
  ACCESS_ROLES,
  CONTRADICTION_DISPOSITIONS,
  CORRECTION_STATUSES,
  CORRECTION_TYPES,
  advanceCorrectionStatus,
  buildPlainTextSummary,
  buildSafeCsvExport,
  buildSafeJsonExport,
  canPerform,
  createCorrectionReport,
  hasSensitiveContent,
  recordContradictionDisposition,
  resolveEffectiveRole,
} from './governance.js';
import { ingestRecordBatch } from './ingestion.js';
import {
  DATA_ORIGIN_INFO,
  VERIFICATION_STATES,
  computeRevisionDiff,
  isSafeHttpsUrl,
} from './models.js';
import {
  loadTrackerState,
  resetTrackerState,
  saveTrackerState,
} from './storage.js';
import {
  buildAssetTimeline,
  buildTrackerSnapshot,
  filterAssetSummaries,
  flattenActionExportRows,
} from './trackerEngine.js';
import './tracker.css';

const TABS = [
  { id: 'tracker', label: 'Facility Tracker' },
  { id: 'timelines', label: 'Timelines' },
  { id: 'compare', label: 'Comparison Table' },
  { id: 'sources', label: 'Sources & Health' },
  { id: 'review', label: 'Editorial Review' },
  { id: 'exports', label: 'Accessible Exports' },
];

function labelize(value) {
  return String(value ?? '').replace(/_/g, ' ');
}

function formatDate(iso) {
  return iso ? String(iso).slice(0, 10) : 'Missing';
}

function healthBadgeClass(status) {
  if (status === 'healthy' || status === 'verified_closed' || status === 'on_track') {
    return 'sit-badge sit-badge-ok';
  }
  if (status === 'due_soon') return 'sit-badge sit-badge-soon';
  if (
    status === 'conflicting' ||
    status === 'conflicting_disclosure' ||
    status === 'reopened' ||
    status === 'checksum_mismatch'
  ) {
    return 'sit-badge sit-badge-bad';
  }
  if (status === 'unavailable' || status === 'source_unavailable') {
    return 'sit-badge sit-badge-unavail';
  }
  return 'sit-badge sit-badge-warn';
}

function OriginBadge({ origin }) {
  const info = DATA_ORIGIN_INFO[origin] || DATA_ORIGIN_INFO.derived;
  const cls =
    origin === 'official'
      ? 'sit-badge sit-badge-official'
      : origin === 'community_submitted'
      ? 'sit-badge sit-badge-community'
      : 'sit-badge sit-badge-derived';
  return (
    <span className={cls} title={info.summary}>
      {info.badge}
    </span>
  );
}

function triggerDownload(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export default function ShelterInspectionTracker({
  initialAsOf = DEFAULT_AS_OF_ISO,
}) {
  const [state, setState] = useState(() =>
    loadTrackerState(createInitialTrackerState())
  );
  const [activeTab, setActiveTab] = useState('tracker');
  const [role, setRole] = useState('public_viewer');
  const [expandedIds, setExpandedIds] = useState(() => new Set(['ast-od-bhogarai-mcs', 'ast-tn-kodiakkarai-mcs']));
  const [filters, setFilters] = useState({
    query: '',
    state: 'all',
    authorityId: 'all',
    periodId: 'all',
    sourceHealth: 'all',
    verificationState: 'all',
    staleOnly: false,
    conflictOnly: false,
  });
  const [selectedTimelineId, setSelectedTimelineId] = useState('ast-od-bhogarai-mcs');
  const [ingestionText, setIngestionText] = useState('');
  const [ingestionFeedback, setIngestionFeedback] = useState(null);
  const [includeCommunityExport, setIncludeCommunityExport] = useState(false);
  const [notice, setNotice] = useState(null);
  const [corrForm, setCorrForm] = useState({
    targetRecordId: 'act-as-roof-drain',
    category: 'conflicting_disclosure',
    summary: '',
    details: '',
    evidenceUrl: '',
  });
  const [reviewDrafts, setReviewDrafts] = useState({});
  const [contradictionNotes, setContradictionNotes] = useState({});

  const effectiveRole = resolveEffectiveRole(role);

  const snapshot = useMemo(
    () => buildTrackerSnapshot(state.records, initialAsOf),
    [state.records, initialAsOf]
  );

  const filteredAssets = useMemo(
    () => filterAssetSummaries(snapshot.assetSummaries, filters),
    [snapshot.assetSummaries, filters]
  );

  const statesList = useMemo(
    () =>
      Array.from(
        new Set(
          snapshot.assetSummaries.map((s) => s.location?.state).filter(Boolean)
        )
      ).sort(),
    [snapshot.assetSummaries]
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

  const activeTimelineAsset = useMemo(
    () =>
      snapshot.assetSummaries.find((s) => s.asset.id === selectedTimelineId) ||
      snapshot.assetSummaries[0] ||
      null,
    [snapshot.assetSummaries, selectedTimelineId]
  );

  const timelineEvents = useMemo(
    () => buildAssetTimeline(activeTimelineAsset),
    [activeTimelineAsset]
  );

  const exportRows = useMemo(
    () => flattenActionExportRows(filteredAssets),
    [filteredAssets]
  );

  const safeJson = useMemo(
    () =>
      buildSafeJsonExport({
        records: state.records,
        correctionReports: state.correctionReports,
        contradictionReviews: state.contradictionReviews,
        role: effectiveRole,
        includeCommunitySubmissions: includeCommunityExport,
        exportedAt: initialAsOf,
      }),
    [state, effectiveRole, includeCommunityExport, initialAsOf]
  );

  const safeCsv = useMemo(() => buildSafeCsvExport(exportRows), [exportRows]);

  const plainTextSummary = useMemo(
    () =>
      buildPlainTextSummary({
        assetSummaries: filteredAssets,
        totals: snapshot.totals,
        exportedAt: initialAsOf,
      }),
    [filteredAssets, snapshot.totals, initialAsOf]
  );

  const sensitivePreview = useMemo(
    () =>
      hasSensitiveContent(corrForm.summary) ||
      hasSensitiveContent(corrForm.details) ||
      corrForm.category === 'sensitive_disclosure',
    [corrForm.summary, corrForm.details, corrForm.category]
  );

  function persist(nextState) {
    setState(nextState);
    saveTrackerState(nextState);
  }

  function toggleExpanded(id) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function resetFilters() {
    setFilters({
      query: '',
      state: 'all',
      authorityId: 'all',
      periodId: 'all',
      sourceHealth: 'all',
      verificationState: 'all',
      staleOnly: false,
      conflictOnly: false,
    });
  }

  function handleSubmitCorrection(event) {
    event.preventDefault();
    const result = createCorrectionReport(corrForm, initialAsOf);
    if (!result.valid) {
      setNotice({ kind: 'error', text: result.error });
      return;
    }
    const nextState = {
      ...state,
      correctionReports: [result.submission, ...state.correctionReports],
      auditTrail: [
        {
          id: `audit-submit-${result.submission.id}`,
          action: 'submit_correction',
          actorRole: effectiveRole,
          targetId: result.submission.id,
          fromStatus: 'none',
          toStatus: result.submission.status,
          noteRedacted: result.submission.sensitiveDisclosureFlag,
          recordedAt: initialAsOf,
        },
        ...state.auditTrail,
      ],
    };
    persist(nextState);
    setCorrForm((prev) => ({ ...prev, summary: '', details: '', evidenceUrl: '' }));
    setNotice({
      kind: 'ok',
      text: result.submission.sensitiveDisclosureFlag
        ? `Submission ${result.submission.id} was automatically sanitized and placed in redacted_hold for privacy review.`
        : `Submission ${result.submission.id} queued in the community-submitted editorial review queue.`,
    });
  }

  function handleTriageCorrection(item, nextStatus) {
    const res = advanceCorrectionStatus({
      role: effectiveRole,
      item,
      nextStatus,
      reviewNote: reviewDrafts[item.id] || '',
      nowIso: initialAsOf,
    });
    if (!res.ok) {
      setNotice({ kind: 'error', text: res.error });
      return;
    }
    persist({
      ...state,
      correctionReports: state.correctionReports.map((c) =>
        c.id === item.id ? res.updated : c
      ),
      auditTrail: [res.auditEntry, ...state.auditTrail],
    });
    setReviewDrafts((prev) => ({ ...prev, [item.id]: '' }));
    setNotice({
      kind: 'ok',
      text: `Updated correction ${item.id} to "${nextStatus}".`,
    });
  }

  function handleReviewContradiction(conflict, nextStatus) {
    const prior =
      state.contradictionReviews.find((r) => r.conflictId === conflict.id) || null;
    const res = recordContradictionDisposition({
      role: effectiveRole,
      conflictId: conflict.id,
      previousStatus: prior?.status || 'pending_triage',
      nextStatus,
      reviewNote: contradictionNotes[conflict.id] || '',
      nowIso: initialAsOf,
    });
    if (!res.ok) {
      setNotice({ kind: 'error', text: res.error });
      return;
    }
    persist({
      ...state,
      contradictionReviews: [
        res.review,
        ...state.contradictionReviews.filter((r) => r.conflictId !== conflict.id),
      ],
      auditTrail: [res.auditEntry, ...state.auditTrail],
    });
    setContradictionNotes((prev) => ({ ...prev, [conflict.id]: '' }));
    setNotice({
      kind: 'ok',
      text: `Recorded contradiction disposition "${nextStatus}" for ${conflict.id}.`,
    });
  }

  function handleRunIngestion() {
    if (!canPerform(effectiveRole, 'run_ingestion_batch')) {
      setIngestionFeedback({
        ok: false,
        text: 'Only editor or maintainer roles may run ingestion batches.',
      });
      return;
    }
    try {
      const parsed = JSON.parse(ingestionText);
      const batch = Array.isArray(parsed) ? parsed : [parsed];
      const { records: nextRecords, report } = ingestRecordBatch(state.records, batch);
      persist({
        ...state,
        records: nextRecords,
        auditTrail: [
          {
            id: `audit-ingest-${Date.parse(initialAsOf) || 1}`,
            action: 'run_ingestion_batch',
            actorRole: effectiveRole,
            targetId: `batch-${batch.length}`,
            fromStatus: 'incoming',
            toStatus: `accepted:${report.accepted.length}/updated:${report.updated.length}/rejected:${report.rejected.length}`,
            noteRedacted: false,
            recordedAt: initialAsOf,
          },
          ...state.auditTrail,
        ],
      });
      setIngestionFeedback({ ok: true, report });
    } catch (err) {
      setIngestionFeedback({
        ok: false,
        text: `Invalid JSON payload: ${err.message}`,
      });
    }
  }

  function handleResetSandbox() {
    resetTrackerState();
    const fresh = createInitialTrackerState();
    setState(fresh);
    setNotice({ kind: 'ok', text: 'Local browser sandbox reset to initial catalog.' });
  }

  return (
    <div className="sit-root">
      <header className="sit-header">
        <p className="sit-eyebrow">Civic-Help-Setu · Issue #5636 · Schema v1.0.0</p>
        <h1 className="sit-title">
          Public Government Shelter Facility Disaster Preparedness Inspection &amp; Action Plan Tracker
        </h1>
        <p className="sit-subtitle">
          Links preparedness inspections, recommended actions, responsible agencies, target dates,
          and follow-up verification memos with full source provenance, checksum verification,
          version history, and editorial contradiction review.
        </p>

        <div
          className="sit-banner"
          role="note"
          aria-label="Out of Scope and Non-Certification Notice"
        >
          <strong>Out of Scope &amp; Non-Certification Notice:</strong> This tool does{' '}
          <strong>not</strong> certify facility readiness, make legal entitlement decisions, or
          trigger government transactions.{' '}
          <strong>Recommendations ≠ Agency Self-Reports ≠ Verified Closure.</strong>
        </div>

        <div className="sit-legend" aria-label="Data origin legend">
          <span>Data origins:</span>
          <OriginBadge origin="official" /> <span>Published government record</span>
          <OriginBadge origin="derived" /> <span>Computed summary / alert</span>
          <OriginBadge origin="community_submitted" /> <span>Unverified public submission</span>
        </div>

        <section className="sit-kpi-grid" aria-label="Derived factual counts">
          <div className="sit-kpi-card">
            <div className="sit-kpi-val">{snapshot.totals.assets}</div>
            <div className="sit-kpi-label">Facilities tracked</div>
          </div>
          <div className="sit-kpi-card">
            <div className="sit-kpi-val">{snapshot.totals.totalActions}</div>
            <div className="sit-kpi-label">Linked action items</div>
          </div>
          <div className="sit-kpi-card">
            <div className="sit-kpi-val">{snapshot.totals.verifiedClosed}</div>
            <div className="sit-kpi-label">Verified closed (with doc)</div>
          </div>
          <div className="sit-kpi-card">
            <div className="sit-kpi-val">{snapshot.totals.agencyReportedUnverified}</div>
            <div className="sit-kpi-label">Agency self-reports (unverified)</div>
          </div>
          <div className="sit-kpi-card">
            <div className="sit-kpi-val">{snapshot.totals.conflicts}</div>
            <div className="sit-kpi-label">Active disclosure conflicts</div>
          </div>
          <div className="sit-kpi-card">
            <div className="sit-kpi-val">
              {snapshot.totals.staleSources + snapshot.totals.unavailableSources}
            </div>
            <div className="sit-kpi-label">Stale / unavailable docs</div>
          </div>
        </section>
      </header>

      {notice && (
        <div className="sit-status-msg" role="status" aria-live="polite">
          {notice.text}
        </div>
      )}

      <div className="sit-tabs sit-no-print" role="tablist" aria-label="Tracker sections">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            id={`tab-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            aria-controls={`panel-${tab.id}`}
            className="sit-tab"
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
          className="sit-panel"
        >
          <h2>Facility Inspection &amp; Action Plan View</h2>
          <div className="sit-filters sit-no-print">
            <label className="sit-field">
              <span>Search facility, action, or document</span>
              <input
                type="search"
                className="sit-input"
                value={filters.query}
                onChange={(e) => setFilters((f) => ({ ...f, query: e.target.value }))}
                placeholder="e.g. Bhogarai, Aluva, fire..."
              />
            </label>
            <label className="sit-field">
              <span>State</span>
              <select
                className="sit-select"
                value={filters.state}
                onChange={(e) => setFilters((f) => ({ ...f, state: e.target.value }))}
              >
                <option value="all">All states</option>
                {statesList.map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
            </label>
            <label className="sit-field">
              <span>Authority</span>
              <select
                className="sit-select"
                value={filters.authorityId}
                onChange={(e) => setFilters((f) => ({ ...f, authorityId: e.target.value }))}
              >
                <option value="all">All authorities</option>
                {authoritiesList.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            </label>
            <label className="sit-field">
              <span>Reporting period</span>
              <select
                className="sit-select"
                value={filters.periodId}
                onChange={(e) => setFilters((f) => ({ ...f, periodId: e.target.value }))}
              >
                <option value="all">All periods</option>
                {periodsList.map((p) => (
                  <option key={p.id} value={p.id}>{p.label}</option>
                ))}
              </select>
            </label>
            <label className="sit-field">
              <span>Source health</span>
              <select
                className="sit-select"
                value={filters.sourceHealth}
                onChange={(e) => setFilters((f) => ({ ...f, sourceHealth: e.target.value }))}
              >
                <option value="all">All health states</option>
                <option value="healthy">Healthy</option>
                <option value="due_soon">Due soon</option>
                <option value="stale">Stale</option>
                <option value="conflicting">Conflicting</option>
                <option value="unavailable">Unavailable</option>
                <option value="checksum_mismatch">Checksum mismatch</option>
              </select>
            </label>
            <label className="sit-field">
              <span>Verification state</span>
              <select
                className="sit-select"
                value={filters.verificationState}
                onChange={(e) => setFilters((f) => ({ ...f, verificationState: e.target.value }))}
              >
                <option value="all">All verification states</option>
                {VERIFICATION_STATES.map((vs) => (
                  <option key={vs} value={vs}>{labelize(vs)}</option>
                ))}
              </select>
            </label>
            <div className="sit-checkbox-row">
              <label>
                <input
                  type="checkbox"
                  checked={filters.staleOnly}
                  onChange={(e) => setFilters((f) => ({ ...f, staleOnly: e.target.checked }))}
                />{' '}
                Stale or overdue only
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={filters.conflictOnly}
                  onChange={(e) => setFilters((f) => ({ ...f, conflictOnly: e.target.checked }))}
                />{' '}
                Conflicting disclosures only
              </label>
              <button type="button" className="sit-btn" onClick={resetFilters}>
                Reset filters
              </button>
            </div>
          </div>

          {filteredAssets.length === 0 ? (
            <p className="sit-meta">No shelter facilities match the current filter combination.</p>
          ) : (
            filteredAssets.map((entry) => {
              const isOpen = expandedIds.has(entry.asset.id);
              return (
                <article key={entry.asset.id} className="sit-card">
                  <div className="sit-card-head">
                    <div>
                      <h3 className="sit-card-title">{entry.asset.name}</h3>
                      <p className="sit-meta">
                        {entry.location?.wardOrGp}, {entry.location?.subDistrict},{' '}
                        <strong>{entry.location?.district}, {entry.location?.state}</strong> ·
                        Authority: <strong>{entry.authority?.name || 'Unknown'}</strong>
                      </p>
                      <p className="sit-meta">
                        Programme: {entry.asset.programmeName || 'Not specified'} · Last verified:{' '}
                        <strong>{formatDate(entry.lastVerifiedAt)}</strong>
                        {isSafeHttpsUrl(entry.asset.provenance?.sourceUrl) && (
                          <>
                            {' · '}
                            <a
                              href={entry.asset.provenance.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              Facility Source
                            </a>
                          </>
                        )}
                      </p>
                      <div className="sit-badges-row">
                        <OriginBadge origin={entry.asset.dataOrigin} />
                        <span className={healthBadgeClass(entry.sourceHealth)}>
                          Health: {labelize(entry.sourceHealth)}
                        </span>
                        <span
                          className={
                            entry.jurisdiction?.matched
                              ? 'sit-badge sit-badge-ok'
                              : 'sit-badge sit-badge-bad'
                          }
                        >
                          {entry.jurisdiction?.label}
                        </span>
                        {entry.counts.conflictingActions > 0 && (
                          <span className="sit-badge sit-badge-bad">
                            {entry.counts.conflictingActions} conflict(s)
                          </span>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="sit-btn sit-no-print"
                      aria-expanded={isOpen}
                      onClick={() => toggleExpanded(entry.asset.id)}
                    >
                      {isOpen ? 'Hide actions' : `Show actions (${entry.actions.length})`}
                    </button>
                  </div>

                  {isOpen && (
                    <ul className="sit-action-list">
                      {entry.actions.map((action) => {
                        const hasConflict = action.conflicts.length > 0;
                        const itemClass = hasConflict
                          ? 'sit-action-item is-conflict'
                          : action.isStale
                          ? 'sit-action-item is-stale'
                          : 'sit-action-item';
                        return (
                          <li key={action.id} className={itemClass}>
                            <div className="sit-badges-row" style={{ marginTop: 0 }}>
                              <OriginBadge origin={action.dataOrigin} />
                              <span className={healthBadgeClass(action.healthState)}>
                                {action.healthLabel}
                              </span>
                              <span className="sit-badge sit-badge-unavail">
                                Rec: {labelize(action.recommendationState)}
                              </span>
                              <span
                                className={
                                  action.verificationState === 'verified_closed'
                                    ? 'sit-badge sit-badge-ok'
                                    : 'sit-badge sit-badge-warn'
                                }
                              >
                                Verif: {labelize(action.verificationState)}
                              </span>
                            </div>
                            <p style={{ margin: '0.45rem 0 0.25rem', fontWeight: 600 }}>
                              {action.title}
                            </p>
                            <p className="sit-meta">
                              Responsible: <strong>{action.responsibleAuthority?.name || 'Unknown'}</strong> ·
                              Period: {action.reportingPeriod?.label || 'Unspecified'} ·
                              Target: <strong>{action.targetDate || 'Unspecified'}</strong> ·
                              Last verified: <strong>{formatDate(action.provenance?.lastVerifiedAt)}</strong>
                              {' · '}Follow-up docs: <strong>{action.followUpDocs.length}</strong>
                              {isSafeHttpsUrl(action.provenance?.sourceUrl) && (
                                <>
                                  {' · '}
                                  <a
                                    href={action.provenance.sourceUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                  >
                                    Official Source
                                  </a>
                                </>
                              )}
                            </p>
                            {action.conflicts.map((conflict) => (
                              <div key={conflict.id} className="sit-conflict-box">
                                <strong>
                                  Conflicting Official Disclosures ({conflict.conflictFields.join(', ')}) — shown side-by-side without auto-resolution:
                                </strong>
                                <ul>
                                  {conflict.entries.map((ce) => (
                                    <li key={`${conflict.id}-${ce.documentId}`}>
                                      <strong>{ce.documentTitle}</strong> ({formatDate(ce.publishedAt)}):
                                      rec={labelize(ce.recommendationState)}, verif={labelize(ce.verificationState)},
                                      target={ce.targetDate || 'unset'}
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            ))}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </article>
              );
            })
          )}
        </section>
      )}

      {activeTab === 'timelines' && (
        <section
          id="panel-timelines"
          role="tabpanel"
          aria-labelledby="tab-timelines"
          className="sit-panel"
        >
          <h2>Inspection-to-Verification Timeline</h2>
          <label className="sit-field" style={{ maxWidth: 420 }}>
            <span>Select facility</span>
            <select
              className="sit-select"
              value={activeTimelineAsset?.asset.id || ''}
              onChange={(e) => setSelectedTimelineId(e.target.value)}
            >
              {snapshot.assetSummaries.map((s) => (
                <option key={s.asset.id} value={s.asset.id}>
                  {s.asset.name} ({s.location?.district})
                </option>
              ))}
            </select>
          </label>
          <ol className="sit-timeline">
            {timelineEvents.map((ev) => (
              <li key={ev.id}>
                <div className="sit-badges-row" style={{ marginTop: 0 }}>
                  <OriginBadge origin={ev.dataOrigin} />
                  <strong>{formatDate(ev.date)}</strong>
                  <span className="sit-badge sit-badge-unavail">{labelize(ev.kind)}</span>
                </div>
                <p style={{ margin: '0.35rem 0 0.15rem', fontWeight: 600 }}>{ev.title}</p>
                <p className="sit-meta">
                  {ev.subtitle} · Last verified: {formatDate(ev.lastVerifiedAt)}
                  {isSafeHttpsUrl(ev.sourceUrl) && (
                    <>
                      {' · '}
                      <a href={ev.sourceUrl} target="_blank" rel="noopener noreferrer">Source</a>
                    </>
                  )}
                </p>
                {ev.checksum && <p className="sit-meta sit-mono">Checksum: {ev.checksum}</p>}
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
          className="sit-panel"
        >
          <h2>Facility Comparison Table (Factual Counts Only)</h2>
          <p className="sit-meta">
            Displays raw disclosure counts side-by-side. Does not compute composite readiness
            scores, safety grades, or rankings.
          </p>
          <div className="sit-table-wrap">
            <table className="sit-table">
              <thead>
                <tr>
                  <th>Facility</th>
                  <th>Location</th>
                  <th>Authority</th>
                  <th>Source Health</th>
                  <th>Total Actions</th>
                  <th>Verified Closed (w/ doc)</th>
                  <th>Agency Self-Report (Unverified)</th>
                  <th>Stale / Overdue</th>
                  <th>Conflicts</th>
                  <th>Last Verified</th>
                </tr>
              </thead>
              <tbody>
                {filteredAssets.map((entry) => (
                  <tr key={entry.asset.id}>
                    <td>{entry.asset.name}</td>
                    <td>{entry.location?.district}, {entry.location?.state}</td>
                    <td>{entry.authority?.name || 'Unknown'}</td>
                    <td><span className={healthBadgeClass(entry.sourceHealth)}>{labelize(entry.sourceHealth)}</span></td>
                    <td>{entry.counts.totalActions}</td>
                    <td>{entry.counts.verifiedClosed}</td>
                    <td>{entry.counts.agencyReportedUnverified}</td>
                    <td>{entry.counts.staleOrOverdue}</td>
                    <td>{entry.counts.conflictingActions}</td>
                    <td>{formatDate(entry.lastVerifiedAt)}</td>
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
          className="sit-panel"
        >
          <h2>Source Registry, Checksums &amp; Health Monitor</h2>
          <div className="sit-table-wrap">
            <table className="sit-table">
              <thead>
                <tr>
                  <th>Document</th>
                  <th>Version</th>
                  <th>Health</th>
                  <th>Checksum</th>
                  <th>Retrieved / Verified</th>
                  <th>Link</th>
                </tr>
              </thead>
              <tbody>
                {documentsList.map((doc) => {
                  const health = snapshot.recordHealthMap.get(doc.id);
                  const checksum = snapshot.checksumMap.get(doc.id);
                  return (
                    <tr key={doc.id}>
                      <td>
                        <OriginBadge origin={doc.dataOrigin} />{' '}
                        <strong>{doc.title}</strong>
                        <div className="sit-meta">{labelize(doc.documentKind)}</div>
                      </td>
                      <td>v{doc.provenance?.documentVersion}</td>
                      <td>
                        <span className={healthBadgeClass(health?.status)}>
                          {health?.label || 'Unknown'}
                        </span>
                      </td>
                      <td className="sit-mono">
                        {checksum?.status}
                        <div>{doc.provenance?.checksum || 'Missing'}</div>
                      </td>
                      <td>
                        <div>Retrieved: {formatDate(doc.provenance?.retrievedAt)}</div>
                        <div>Verified: {formatDate(doc.provenance?.lastVerifiedAt)}</div>
                      </td>
                      <td>
                        {isSafeHttpsUrl(doc.provenance?.sourceUrl) ? (
                          <a href={doc.provenance.sourceUrl} target="_blank" rel="noopener noreferrer">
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

          <h3>Archived Version History Diffs</h3>
          {documentsList.filter((d) => d.revisionHistory?.length > 0).map((doc) => {
            const prev = doc.revisionHistory[doc.revisionHistory.length - 1];
            const diffs = computeRevisionDiff(prev, doc);
            return (
              <div key={`diff-${doc.id}`} className="sit-card">
                <p style={{ margin: '0 0 0.4rem', fontWeight: 600 }}>
                  {prev.id} (v{prev.provenance?.documentVersion}) → {doc.id} (v{doc.provenance?.documentVersion})
                </p>
                <ul>
                  {diffs.map((d) => (
                    <li key={d.field} className="sit-mono">
                      {d.field}: {String(d.before)} → {String(d.after)}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}

          <h3>Validated Batch Ingestion (Editor / Maintainer Only)</h3>
          <p className="sit-meta">
            Current preview role: <strong>{effectiveRole}</strong>. Switch role in the Editorial Review tab to test ingestion validation and deduplication.
          </p>
          <textarea
            className="sit-textarea"
            aria-label="JSON ingestion payload"
            value={ingestionText}
            onChange={(e) => setIngestionText(e.target.value)}
            placeholder='[{"schemaVersion":"1.0.0","entityKind":"document",...}]'
          />
          <div style={{ marginTop: '0.5rem' }}>
            <button
              type="button"
              className="sit-btn sit-btn-primary"
              onClick={handleRunIngestion}
              disabled={!canPerform(effectiveRole, 'run_ingestion_batch')}
            >
              Validate &amp; Ingest Batch
            </button>
          </div>
          {ingestionFeedback && (
            <pre className="sit-pre" style={{ marginTop: '0.6rem' }}>
              {ingestionFeedback.ok
                ? JSON.stringify(ingestionFeedback.report, null, 2)
                : ingestionFeedback.text}
            </pre>
          )}
        </section>
      )}

      {activeTab === 'review' && (
        <section
          id="panel-review"
          role="tabpanel"
          aria-labelledby="tab-review"
          className="sit-panel"
        >
          <h2>Editorial Review &amp; Community Correction Workflow</h2>
          <p className="sit-meta">
            <strong>Security notice:</strong> The role selector below is a client-side permission-boundary preview only. Production deployments must enforce authorization via server-verified identity claims.
          </p>
          <label className="sit-field" style={{ maxWidth: 280, marginBottom: '1rem' }}>
            <span>Preview Role</span>
            <select
              className="sit-select"
              value={role}
              onChange={(e) => setRole(e.target.value)}
            >
              {ACCESS_ROLES.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </label>

          <h3>Active Contradictions Editorial Review ({snapshot.conflicts.length})</h3>
          {snapshot.conflicts.length === 0 ? (
            <p className="sit-meta">No active disclosure conflicts detected.</p>
          ) : (
            snapshot.conflicts.map((conflict) => {
              const existing = state.contradictionReviews.find(
                (r) => r.conflictId === conflict.id
              );
              return (
                <div key={conflict.id} className="sit-conflict-box" style={{ marginBottom: '0.75rem' }}>
                  <strong>
                    {conflict.id} ({conflict.conflictFields.join(', ')}) — Current disposition:{' '}
                    {existing ? labelize(existing.status) : 'pending triage'}
                  </strong>
                  <ul>
                    {conflict.entries.map((ce) => (
                      <li key={ce.documentId}>
                        {ce.documentTitle}: rec={labelize(ce.recommendationState)}, verif={labelize(ce.verificationState)}, target={ce.targetDate || 'unset'}
                      </li>
                    ))}
                  </ul>
                  {existing?.note && (
                    <p style={{ margin: '0.4rem 0 0' }}>
                      Editorial note ({existing.reviewedByRole}): {existing.note}
                    </p>
                  )}
                  {canPerform(effectiveRole, 'review_contradiction') && (
                    <div style={{ marginTop: '0.5rem', display: 'grid', gap: '0.4rem' }}>
                      <input
                        type="text"
                        className="sit-input"
                        aria-label={`Contradiction review note for ${conflict.id}`}
                        value={contradictionNotes[conflict.id] || ''}
                        onChange={(e) =>
                          setContradictionNotes((prev) => ({
                            ...prev,
                            [conflict.id]: e.target.value,
                          }))
                        }
                        placeholder="Add sanitized editorial note (no personal data)"
                      />
                      <div className="sit-badges-row">
                        {CONTRADICTION_DISPOSITIONS.map((status) => (
                          <button
                            key={status}
                            type="button"
                            className="sit-btn"
                            onClick={() => handleReviewContradiction(conflict, status)}
                          >
                            Mark: {labelize(status)}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}

          <h3>Submit Public Correction or Sensitive-Disclosure Flag</h3>
          <form onSubmit={handleSubmitCorrection} className="sit-grid-2">
            <label className="sit-field">
              <span>Target record or action ID</span>
              <input
                type="text"
                className="sit-input"
                value={corrForm.targetRecordId}
                onChange={(e) => setCorrForm((f) => ({ ...f, targetRecordId: e.target.value }))}
                required
              />
            </label>
            <label className="sit-field">
              <span>Category</span>
              <select
                className="sit-select"
                value={corrForm.category}
                onChange={(e) => setCorrForm((f) => ({ ...f, category: e.target.value }))}
              >
                {CORRECTION_TYPES.map((t) => (
                  <option key={t.id} value={t.id}>{t.label}</option>
                ))}
              </select>
            </label>
            <label className="sit-field" style={{ gridColumn: '1 / -1' }}>
              <span>Summary (no personal data)</span>
              <input
                type="text"
                className="sit-input"
                value={corrForm.summary}
                onChange={(e) => setCorrForm((f) => ({ ...f, summary: e.target.value }))}
                placeholder="Describe metadata issue or official notice update..."
                required
              />
            </label>
            <label className="sit-field" style={{ gridColumn: '1 / -1' }}>
              <span>Optional details</span>
              <textarea
                className="sit-textarea"
                value={corrForm.details}
                onChange={(e) => setCorrForm((f) => ({ ...f, details: e.target.value }))}
                placeholder="Do not enter evacuee, resident, medical, or contact information."
              />
            </label>
            <label className="sit-field" style={{ gridColumn: '1 / -1' }}>
              <span>Optional HTTPS evidence URL</span>
              <input
                type="url"
                className="sit-input"
                value={corrForm.evidenceUrl}
                onChange={(e) => setCorrForm((f) => ({ ...f, evidenceUrl: e.target.value }))}
                placeholder="https://example.gov.in/notice.pdf"
              />
            </label>
            {sensitivePreview && (
              <div className="sit-banner" style={{ gridColumn: '1 / -1', marginTop: 0 }}>
                <strong>Sensitive content detected:</strong> This submission will be automatically redacted and placed in <code>redacted_hold</code> for privacy review.
              </div>
            )}
            <div style={{ gridColumn: '1 / -1' }}>
              <button type="submit" className="sit-btn sit-btn-primary">
                Submit to Editorial Queue
              </button>
            </div>
          </form>

          {canPerform(effectiveRole, 'view_correction_queue') && (
            <>
              <h3>Correction Queue ({state.correctionReports.length})</h3>
              {state.correctionReports.map((item) => (
                <div key={item.id} className="sit-card">
                  <div className="sit-badges-row" style={{ marginTop: 0 }}>
                    <OriginBadge origin={item.dataOrigin} />
                    <span className="sit-badge sit-badge-warn">{labelize(item.status)}</span>
                    <strong>{item.id}</strong>
                    <span className="sit-meta">target: {item.targetRecordId}</span>
                  </div>
                  <p style={{ margin: '0.4rem 0 0.2rem' }}>{item.summary}</p>
                  {item.reviewNotes && <p className="sit-meta">Review note: {item.reviewNotes}</p>}
                  {canPerform(effectiveRole, 'triage_correction') && (
                    <div style={{ marginTop: '0.5rem', display: 'grid', gap: '0.4rem' }}>
                      <input
                        type="text"
                        className="sit-input"
                        aria-label={`Review note for ${item.id}`}
                        value={reviewDrafts[item.id] || ''}
                        onChange={(e) =>
                          setReviewDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                        placeholder="Editorial triage note..."
                      />
                      <div className="sit-badges-row">
                        {CORRECTION_STATUSES.map((st) => (
                          <button
                            key={st}
                            type="button"
                            className="sit-btn"
                            onClick={() => handleTriageCorrection(item, st)}
                          >
                            {labelize(st)}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </>
          )}

          {canPerform(effectiveRole, 'view_audit_trail') && (
            <>
              <h3>Editorial Audit Trail ({state.auditTrail.length})</h3>
              <ul className="sit-timeline">
                {state.auditTrail.slice(0, 15).map((entry) => (
                  <li key={entry.id}>
                    <strong>{entry.action}</strong> by <code>{entry.actorRole}</code> on{' '}
                    <code>{entry.targetId}</code> ({entry.fromStatus} → {entry.toStatus}) ·{' '}
                    {formatDate(entry.recordedAt)}
                    {entry.noteRedacted ? ' · [redacted]' : ''}
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}

      {activeTab === 'exports' && (
        <section
          id="panel-exports"
          role="tabpanel"
          aria-labelledby="tab-exports"
          className="sit-panel"
        >
          <h2>Accessible &amp; Safe Exports</h2>
          <p className="sit-meta">
            JSON exports strip forbidden PII and certification keys and exclude unverified community
            submissions unless an editor/maintainer opts in. CSV exports neutralize formula-injection prefixes.
          </p>
          <div className="sit-checkbox-row sit-no-print" style={{ marginBottom: '0.85rem' }}>
            <label>
              <input
                type="checkbox"
                checked={includeCommunityExport}
                onChange={(e) => setIncludeCommunityExport(e.target.checked)}
                disabled={!canPerform(effectiveRole, 'export_community_submissions')}
              />{' '}
              Include unverified community submissions (editor/maintainer only)
            </label>
          </div>
          <div className="sit-badges-row sit-no-print" style={{ marginBottom: '0.9rem' }}>
            <button
              type="button"
              className="sit-btn sit-btn-primary"
              onClick={() => triggerDownload('shelter-inspection-tracker.json', safeJson, 'application/json')}
            >
              Download Safe JSON
            </button>
            <button
              type="button"
              className="sit-btn sit-btn-primary"
              onClick={() => triggerDownload('shelter-inspection-actions.csv', safeCsv, 'text/csv')}
            >
              Download Safe CSV
            </button>
            <button
              type="button"
              className="sit-btn"
              onClick={() => triggerDownload('shelter-inspection-summary.txt', plainTextSummary, 'text/plain')}
            >
              Download Text Summary
            </button>
            <button type="button" className="sit-btn" onClick={() => window.print()}>
              Print View
            </button>
            <button type="button" className="sit-btn" onClick={handleResetSandbox}>
              Reset Local Sandbox
            </button>
          </div>

          <h3>Accessible Text Summary Preview</h3>
          <pre className="sit-pre">{plainTextSummary}</pre>
        </section>
      )}
    </div>
  );
}
