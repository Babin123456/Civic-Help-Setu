import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { INITIAL_DATASET } from './dataset.js';
import { DATA_STATE_META, PROVENANCE_META } from './models.js';
import {
  ALLOWED_EDITORIAL_TRANSITIONS,
  RETENTION_POLICY,
  SECURITY_CONTROLS,
  createCommunityObservation,
  createCorrectionRequest,
  exportComparisonCsv,
  exportFamilyBriefText,
  exportPlannerJson,
  transitionEditorialReview,
} from './governance.js';
import {
  buildComparisonRows,
  buildFamilyTransitionChecklist,
  buildNoticeDiff,
  buildTransitionTimeline,
  computePlannerSummary,
  filterBoundaryNotices,
  matchJurisdiction,
} from './plannerEngine.js';
import {
  STORAGE_KEY,
  clearLocalState,
  createEmptyLocalState,
  loadLocalState,
  saveLocalState,
} from './storage.js';
import './planner.css';

const TABS = [
  { id: 'overview', label: 'Notices & Boundary Links' },
  { id: 'compare', label: 'Compare & Exports' },
  { id: 'lookup', label: 'Jurisdiction & Family Planner' },
  { id: 'timeline', label: 'Timeline & Source Health' },
  { id: 'governance', label: 'Community & Editorial Review' },
  { id: 'privacy', label: 'Privacy & Retention' },
];

function triggerDownload(filename, content, mimeType) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function ProvenanceBadge({ type }) {
  const meta = PROVENANCE_META[type] || PROVENANCE_META.official;
  return (
    <span className={`sbtp-badge sbtp-badge--${meta.id}`} title={meta.description}>
      {meta.shortLabel}
    </span>
  );
}

function DataStateBadge({ state }) {
  const meta = DATA_STATE_META[state] || DATA_STATE_META.unverified;
  return (
    <span className={`sbtp-badge sbtp-badge--${meta.id}`} title={meta.description}>
      {meta.label}
    </span>
  );
}

export default function SchoolBoundaryTransitionPlanner() {
  const [activeTab, setActiveTab] = useState('overview');
  const [localState, setLocalState] = useState(() => loadLocalState());
  const [statusMessage, setStatusMessage] = useState('');

  // Search & facet filters
  const [query, setQuery] = useState('');
  const [stateFilter, setStateFilter] = useState('all');
  const [yearFilter, setYearFilter] = useState('all');
  const [dataStateFilter, setDataStateFilter] = useState('all');
  const [changeTypeFilter, setChangeTypeFilter] = useState('all');
  const [selectedNoticeId, setSelectedNoticeId] = useState(INITIAL_DATASET.boundaryNotices[0].id);

  // Jurisdiction lookup form
  const [lookupState, setLookupState] = useState('');
  const [lookupDistrict, setLookupDistrict] = useState('');
  const [lookupBlock, setLookupBlock] = useState('');
  const [lookupWard, setLookupWard] = useState('');
  const [lookupHabitation, setLookupHabitation] = useState('');
  const [lookupAddress, setLookupAddress] = useState('');
  const [lookupResult, setLookupResult] = useState(null);

  // Community submission form
  const [commCategory, setCommCategory] = useState('transport_note');
  const [commNote, setCommNote] = useState('');
  const [commError, setCommError] = useState('');

  // Correction request form
  const [corrTargetId, setCorrTargetId] = useState(INITIAL_DATASET.boundaryNotices[0].id);
  const [corrField, setCorrField] = useState('effectiveAcademicYear');
  const [corrValue, setCorrValue] = useState('');
  const [corrYear, setCorrYear] = useState('2027-28');
  const [corrSourceType, setCorrSourceType] = useState('official_portal_update');
  const [corrUrl, setCorrUrl] = useState('');
  const [corrRationale, setCorrRationale] = useState('');
  const [corrError, setCorrError] = useState('');

  const persistLocal = (updater, message) => {
    setLocalState((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      saveLocalState(next);
      return next;
    });
    if (message) setStatusMessage(message);
  };

  const summary = useMemo(() => computePlannerSummary(INITIAL_DATASET), []);

  const filteredNotices = useMemo(
    () =>
      filterBoundaryNotices(INITIAL_DATASET, {
        query,
        stateCode: stateFilter,
        academicYear: yearFilter,
        dataState: dataStateFilter,
        changeType: changeTypeFilter,
      }),
    [query, stateFilter, yearFilter, dataStateFilter, changeTypeFilter]
  );

  const selectedNotice = useMemo(
    () =>
      INITIAL_DATASET.boundaryNotices.find((n) => n.id === selectedNoticeId) ||
      INITIAL_DATASET.boundaryNotices[0],
    [selectedNoticeId]
  );

  const comparisonRows = useMemo(
    () =>
      buildComparisonRows(INITIAL_DATASET, {
        noticeIds: filteredNotices.map((n) => n.id),
      }),
    [filteredNotices]
  );

  const noticeDiff = useMemo(
    () => buildNoticeDiff(INITIAL_DATASET, selectedNotice.id),
    [selectedNotice.id]
  );

  const timelineEvents = useMemo(
    () => buildTransitionTimeline(INITIAL_DATASET, null),
    []
  );

  const checklist = useMemo(
    () => buildFamilyTransitionChecklist(selectedNotice, lookupResult),
    [selectedNotice, lookupResult]
  );

  const allCommunityObservations = useMemo(
    () => [...INITIAL_DATASET.communityObservations, ...localState.communitySubmissions],
    [localState.communitySubmissions]
  );

  const mergedReviews = useMemo(
    () =>
      INITIAL_DATASET.editorialReviews.map((rev) => localState.reviewOverrides[rev.id] || rev),
    [localState.reviewOverrides]
  );

  const statesList = useMemo(
    () =>
      Array.from(
        new Map(INITIAL_DATASET.authorities.map((a) => [a.stateCode, a.state])).entries()
      ),
    []
  );

  const yearsList = useMemo(
    () =>
      Array.from(
        new Set(INITIAL_DATASET.boundaryNotices.map((n) => n.effectiveAcademicYear))
      ).sort(),
    []
  );

  const changeTypesList = useMemo(
    () => Array.from(new Set(INITIAL_DATASET.boundaryNotices.map((n) => n.changeType))).sort(),
    []
  );

  const handleLookupSubmit = (event) => {
    event.preventDefault();
    const res = matchJurisdiction(
      {
        stateCode: lookupState,
        district: lookupDistrict,
        block: lookupBlock,
        ward: lookupWard,
        habitation: lookupHabitation,
        addressLine: lookupAddress,
      },
      INITIAL_DATASET
    );
    setLookupResult(res);
    setStatusMessage(
      res.referralRequired
        ? 'Jurisdiction lookup complete — education authority referral required.'
        : 'Jurisdiction lookup matched official order extract.'
    );
  };

  const handleCommunitySubmit = (event) => {
    event.preventDefault();
    setCommError('');
    const result = createCommunityObservation({
      noticeId: selectedNotice.id,
      locationId: selectedNotice.affectedLocationIds[0] || null,
      category: commCategory,
      note: commNote,
    });
    if (!result.ok) {
      setCommError(result.error);
      return;
    }
    persistLocal(
      (prev) => ({
        ...prev,
        communitySubmissions: [result.observation, ...prev.communitySubmissions],
      }),
      result.observation.redactionApplied
        ? 'Community note saved locally with sensitive identifiers redacted and placed on hold.'
        : 'Community note saved locally (isolated from official records).'
    );
    setCommNote('');
  };

  const handleCorrectionSubmit = (event) => {
    event.preventDefault();
    setCorrError('');
    const result = createCorrectionRequest({
      targetEntityId: corrTargetId,
      fieldName: corrField,
      proposedValue: corrValue,
      effectiveAcademicYear: corrYear,
      sourceType: corrSourceType,
      officialSourceUrl: corrUrl,
      rationale: corrRationale,
    });
    if (!result.ok) {
      setCorrError(result.error);
      return;
    }
    persistLocal(
      (prev) => ({
        ...prev,
        correctionRequests: [result.request, ...prev.correctionRequests],
      }),
      'Correction request recorded locally for maintainer verification.'
    );
    setCorrValue('');
    setCorrUrl('');
    setCorrRationale('');
  };

  const handleReviewTransition = (review, nextStatus) => {
    const result = transitionEditorialReview(review, nextStatus, {
      actor: 'local_reviewer',
      note: `Moved via editorial review queue to ${nextStatus}.`,
    });
    if (!result.ok) {
      setStatusMessage(result.error);
      return;
    }
    persistLocal(
      (prev) => ({
        ...prev,
        reviewOverrides: {
          ...prev.reviewOverrides,
          [review.id]: result.review,
        },
      }),
      `Review ${review.id} moved to ${nextStatus}.`
    );
  };

  const handleToggleChecklist = (itemId) => {
    persistLocal(
      (prev) => ({
        ...prev,
        checklistProgress: {
          ...prev.checklistProgress,
          [itemId]: !prev.checklistProgress[itemId],
        },
      }),
      'Transition checklist updated locally.'
    );
  };

  const handleExportCsv = () => {
    triggerDownload(
      'school-boundary-comparison.csv',
      exportComparisonCsv(comparisonRows),
      'text/csv;charset=utf-8'
    );
    setStatusMessage('Exported formula-safe CSV comparison table.');
  };

  const handleExportJson = () => {
    triggerDownload(
      'school-boundary-planner-export.json',
      exportPlannerJson({
        datasetMeta: INITIAL_DATASET.meta,
        officialRows: filteredNotices,
        derivedComparison: comparisonRows,
        communitySubmissions: allCommunityObservations,
        correctionRequests: localState.correctionRequests,
      }),
      'application/json;charset=utf-8'
    );
    setStatusMessage('Exported structured JSON with separate official, derived, and community blocks.');
  };

  const handleExportBrief = () => {
    const loc =
      INITIAL_DATASET.locations.find((l) => l.id === selectedNotice.affectedLocationIds[0]) || null;
    const contacts = INITIAL_DATASET.enquiryContacts.filter(
      (c) => c.authorityId === selectedNotice.authorityId
    );
    const noticeRows = buildComparisonRows(INITIAL_DATASET, { noticeIds: [selectedNotice.id] });
    const annotatedChecklist = checklist.map((item) => ({
      ...item,
      done: Boolean(localState.checklistProgress[item.id]),
    }));
    triggerDownload(
      `family-transition-brief-${selectedNotice.id}.txt`,
      exportFamilyBriefText({
        notice: selectedNotice,
        location: loc,
        comparisonRows: noticeRows,
        enquiryContacts: contacts,
        checklist: annotatedChecklist,
      }),
      'text/plain;charset=utf-8'
    );
    setStatusMessage('Exported plain-text family transition brief.');
  };

  const handleClearLocal = () => {
    clearLocalState();
    setLocalState(createEmptyLocalState());
    setStatusMessage('All local drafts, checklist ticks, and review overrides cleared.');
  };

  return (
    <main className="sbtp-root" aria-labelledby="sbtp-title">
      <Link to="/learn" className="sbtp-back">
        ← Back to civic learning tools
      </Link>

      <header className="sbtp-header">
        <p className="sbtp-kicker">NSOC26 · School Catchment Transparency & Planning</p>
        <h1 id="sbtp-title">
          Public District Government School Boundary Change Notice &amp; Family Transition Planner
        </h1>
        <p className="sbtp-lead">
          Trace official boundary orders, corrigenda, affected school lists, effective academic
          years, source checksums, and District/Block Education Office enquiry contacts — with clear
          separation between <strong>official</strong>, <strong>derived</strong>, and{' '}
          <strong>community-submitted</strong> records.
        </p>
      </header>

      <div className="sbtp-banner sbtp-banner--warn" role="note" aria-label="Out of scope notice">
        <strong>Informational Only — Not an Entitlement or Certification:</strong> This planner
        issues no official certification, legal entitlement decision, guaranteed seat allocation, or
        automatic government transaction. Any uncertain, conflicting, stale, missing, or{' '}
        <strong>address-level boundary applicability</strong> is referred directly to the competent
        education authority (DEO / BEO / BSA / Municipal Education Officer).
      </div>

      <section className="sbtp-kpi-grid" aria-label="Dataset summary counts">
        <div className="sbtp-kpi">
          <span className="sbtp-kpi-label">Boundary notices</span>
          <span className="sbtp-kpi-value">{summary.totalNotices}</span>
        </div>
        <div className="sbtp-kpi">
          <span className="sbtp-kpi-label">Schools linked</span>
          <span className="sbtp-kpi-value">{summary.totalSchoolsTracked}</span>
        </div>
        <div className="sbtp-kpi">
          <span className="sbtp-kpi-label">Current / Verified</span>
          <span className="sbtp-kpi-value">{summary.currentCount}</span>
        </div>
        <div className="sbtp-kpi">
          <span className="sbtp-kpi-label">Stale (&gt;90d)</span>
          <span className="sbtp-kpi-value">{summary.staleCount}</span>
        </div>
        <div className="sbtp-kpi">
          <span className="sbtp-kpi-label">Missing annexes</span>
          <span className="sbtp-kpi-value">{summary.missingCount}</span>
        </div>
        <div className="sbtp-kpi">
          <span className="sbtp-kpi-label">Conflicting orders</span>
          <span className="sbtp-kpi-value">{summary.conflictingCount}</span>
        </div>
      </section>

      <div role="tablist" aria-label="School boundary planner sections" className="sbtp-tablist">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`tab-${tab.id}`}
            aria-selected={activeTab === tab.id}
            aria-controls={`panel-${tab.id}`}
            className="sbtp-tab"
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div aria-live="polite" className="sbtp-sr-live">
        {statusMessage}
      </div>

      {/* TAB 1: OVERVIEW & NOTICES */}
      {activeTab === 'overview' && (
        <section id="panel-overview" role="tabpanel" aria-labelledby="tab-overview">
          <h2>Official Boundary Orders &amp; Notice Filters</h2>
          <div className="sbtp-filters">
            <div className="sbtp-field">
              <label htmlFor="sbtp-search">Search notices, wards, order numbers</label>
              <input
                id="sbtp-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="e.g. Kharadi, 2026-064, Lucknow"
              />
            </div>
            <div className="sbtp-field">
              <label htmlFor="sbtp-state">State</label>
              <select
                id="sbtp-state"
                value={stateFilter}
                onChange={(e) => setStateFilter(e.target.value)}
              >
                <option value="all">All states</option>
                {statesList.map(([code, name]) => (
                  <option key={code} value={code}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
            <div className="sbtp-field">
              <label htmlFor="sbtp-year">Effective academic year</label>
              <select
                id="sbtp-year"
                value={yearFilter}
                onChange={(e) => setYearFilter(e.target.value)}
              >
                <option value="all">All academic years</option>
                {yearsList.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            </div>
            <div className="sbtp-field">
              <label htmlFor="sbtp-data-state">Data state</label>
              <select
                id="sbtp-data-state"
                value={dataStateFilter}
                onChange={(e) => setDataStateFilter(e.target.value)}
              >
                <option value="all">All data states</option>
                <option value="current">Current</option>
                <option value="stale">Stale</option>
                <option value="missing">Missing</option>
                <option value="conflicting">Conflicting</option>
              </select>
            </div>
            <div className="sbtp-field">
              <label htmlFor="sbtp-change-type">Change type</label>
              <select
                id="sbtp-change-type"
                value={changeTypeFilter}
                onChange={(e) => setChangeTypeFilter(e.target.value)}
              >
                <option value="all">All change types</option>
                {changeTypesList.map((ct) => (
                  <option key={ct} value={ct}>
                    {ct.replace(/_/g, ' ')}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <p className="sbtp-meta">
            Showing {filteredNotices.length} of {INITIAL_DATASET.boundaryNotices.length} illustrative
            reference notice(s). Dataset reference date: {INITIAL_DATASET.meta.referenceDate}.
          </p>

          <div className="sbtp-card-grid">
            {filteredNotices.map((notice) => {
              const primaryDoc = notice.linkedDocs[0];
              const isSelected = notice.id === selectedNoticeId;
              return (
                <article
                  key={notice.id}
                  className="sbtp-card"
                  aria-label={`${notice.title} (${notice.orderNumber})`}
                >
                  <div className="sbtp-badges">
                    <ProvenanceBadge type={notice.provenance} />
                    <DataStateBadge state={notice.effectiveDataState} />
                    <span className="sbtp-badge">AY {notice.effectiveAcademicYear}</span>
                  </div>
                  <h3>{notice.title}</h3>
                  <p className="sbtp-meta">
                    Order: <span className="sbtp-mono">{notice.orderNumber}</span> · Status:{' '}
                    {notice.status.replace(/_/g, ' ')}
                  </p>
                  <p>{notice.summary}</p>
                  <p className="sbtp-meta">
                    Authority: {notice.authority?.name}
                    <br />
                    Last verified: <strong>{notice.lastVerifiedDate}</strong>
                    {primaryDoc?.retrievedAt ? ` · Retrieved: ${primaryDoc.retrievedAt.slice(0, 10)}` : ''}
                  </p>
                  {notice.missingFields?.length > 0 && (
                    <p className="sbtp-meta">
                      <strong>Missing fields:</strong> {notice.missingFields.join(', ')}
                    </p>
                  )}
                  {notice.hasConflict && (
                    <p className="sbtp-meta">
                      <strong>Conflict:</strong> Refer directly to the education authority before
                      admission or transport commitments.
                    </p>
                  )}
                  <div className="sbtp-actions">
                    <button
                      type="button"
                      className={`sbtp-btn ${isSelected ? 'sbtp-btn--primary' : ''}`}
                      onClick={() => {
                        setSelectedNoticeId(notice.id);
                        setCorrTargetId(notice.id);
                        setStatusMessage(`Selected notice ${notice.orderNumber} for diff & planning.`);
                      }}
                    >
                      {isSelected ? 'Selected for planner' : 'Select for diff & planner'}
                    </button>
                    {primaryDoc?.sourceUrl && (
                      <a
                        href={primaryDoc.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="sbtp-btn"
                      >
                        Official order link ↗
                      </a>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          <section className="sbtp-map-box" aria-labelledby="sbtp-map-heading">
            <h3 id="sbtp-map-heading">Schematic Boundary-Order Linkage Map (Not Address-Level)</h3>
            <p className="sbtp-meta">
              Visualizes how wards/clusters link to official order extracts and schools. This is{' '}
              <strong>not</strong> a street or house-number boundary map; verify exact address
              applicability with the listed education office.
            </p>
            <svg
              viewBox="0 0 760 220"
              role="img"
              aria-label="Schematic linkage from official boundary orders to wards and affected schools"
              style={{ width: '100%', height: 'auto', maxHeight: '240px' }}
            >
              {INITIAL_DATASET.locations.map((loc, idx) => {
                const y = 30 + idx * 38;
                const linked = INITIAL_DATASET.boundaryNotices.find((n) =>
                  n.affectedLocationIds.includes(loc.id)
                );
                const stroke =
                  linked?.dataState === 'conflicting'
                    ? '#dc2626'
                    : linked?.dataState === 'stale'
                      ? '#d97706'
                      : linked?.dataState === 'missing'
                        ? '#ea580c'
                        : '#0ea5e9';
                return (
                  <g key={loc.id}>
                    <rect
                      x="10"
                      y={y - 14}
                      width="245"
                      height="28"
                      rx="6"
                      fill="rgba(56,189,248,0.12)"
                      stroke={stroke}
                    />
                    <text x="20" y={y + 4} fill="currentColor" fontSize="11">
                      {loc.stateCode} · {loc.ward.slice(0, 32)}
                    </text>
                    <line x1="255" y1={y} x2="365" y2={y} stroke={stroke} strokeWidth="2" />
                    <rect
                      x="365"
                      y={y - 14}
                      width="235"
                      height="28"
                      rx="6"
                      fill="rgba(13,148,136,0.12)"
                      stroke={stroke}
                    />
                    <text x="375" y={y + 4} fill="currentColor" fontSize="11">
                      {linked ? linked.orderNumber.slice(0, 30) : 'No linked order'}
                    </text>
                    <line x1="600" y1={y} x2="640" y2={y} stroke={stroke} strokeWidth="1.5" strokeDasharray="4 3" />
                    <text x="646" y={y + 4} fill="currentColor" fontSize="10.5">
                      {loc.boundaryPrecision === 'exact_ward_list'
                        ? 'Ward list'
                        : 'Refer authority'}
                    </text>
                  </g>
                );
              })}
            </svg>
          </section>
        </section>
      )}

      {/* TAB 2: COMPARE & EXPORTS */}
      {activeTab === 'compare' && (
        <section id="panel-compare" role="tabpanel" aria-labelledby="tab-compare">
          <h2>Notice Comparison Table &amp; Accessible Exports</h2>
          <p className="sbtp-meta">
            Official school mappings carry the <strong>Official</strong> badge; side-by-side change
            classifications carry the <strong>Derived</strong> badge.
          </p>

          <div className="sbtp-actions" style={{ marginBottom: '1rem' }}>
            <button type="button" className="sbtp-btn sbtp-btn--primary" onClick={handleExportCsv}>
              Export CSV (formula-safe)
            </button>
            <button type="button" className="sbtp-btn" onClick={handleExportJson}>
              Export JSON (provenance-separated)
            </button>
            <button type="button" className="sbtp-btn" onClick={handleExportBrief}>
              Export family transition brief (.txt)
            </button>
          </div>

          {noticeDiff && (
            <div className="sbtp-card" style={{ marginBottom: '1rem' }}>
              <div className="sbtp-badges">
                <ProvenanceBadge type="derived" />
                <span className="sbtp-badge">Selected: {noticeDiff.revisedOrderNumber}</span>
              </div>
              <h3>Prior vs Revised Order Diff</h3>
              <p className="sbtp-meta">
                {noticeDiff.hasPriorBaseline
                  ? `Comparing baseline ${noticeDiff.priorOrderNumber} (AY ${noticeDiff.priorAcademicYear}) → revised ${noticeDiff.revisedOrderNumber} (AY ${noticeDiff.revisedAcademicYear}).`
                  : noticeDiff.note}
              </p>
              <div className="sbtp-two-col">
                <div>
                  <strong>Added / Reassigned ({noticeDiff.added.length})</strong>
                  <ul>
                    {noticeDiff.added.length === 0 ? (
                      <li>None listed</li>
                    ) : (
                      noticeDiff.added.map((s) => (
                        <li key={s.id}>
                          {s.name} — {s.changeType}
                        </li>
                      ))
                    )}
                  </ul>
                </div>
                <div>
                  <strong>Retained ({noticeDiff.retained.length}) / Disputed ({noticeDiff.disputed.length}) / Removed ({noticeDiff.removed.length})</strong>
                  <ul>
                    {noticeDiff.retained.map((s) => (
                      <li key={s.id}>Retained: {s.name}</li>
                    ))}
                    {noticeDiff.disputed.map((s) => (
                      <li key={s.id}>Disputed: {s.name}</li>
                    ))}
                    {noticeDiff.removed.map((s) => (
                      <li key={s.id}>Removed: {s.name}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}

          <div className="sbtp-table-wrap">
            <table className="sbtp-table">
              <thead>
                <tr>
                  <th scope="col">Order &amp; Provenance</th>
                  <th scope="col">Jurisdiction</th>
                  <th scope="col">School &amp; Grades</th>
                  <th scope="col">Change (Derived)</th>
                  <th scope="col">State &amp; Last Verified</th>
                  <th scope="col">Enquiry Contact &amp; Source</th>
                </tr>
              </thead>
              <tbody>
                {comparisonRows.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <div className="sbtp-badges">
                        <ProvenanceBadge type={row.provenance} />
                      </div>
                      <span className="sbtp-mono">{row.orderNumber}</span>
                      <br />
                      AY {row.effectiveAcademicYear}
                    </td>
                    <td>
                      {row.state} / {row.district}
                      <br />
                      {row.ward}
                    </td>
                    <td>
                      <strong>{row.schoolName}</strong>
                      <br />
                      {row.gradesCovered}
                      <br />
                      <span className="sbtp-meta">Prior: {row.priorCampusLabel}</span>
                    </td>
                    <td>
                      <ProvenanceBadge type="derived" /> {row.changeType.replace(/_/g, ' ')}
                    </td>
                    <td>
                      <DataStateBadge state={row.dataState} />
                      <br />
                      {row.lastVerifiedDate}
                    </td>
                    <td>
                      {row.enquiryOffice}
                      <br />
                      <a href={row.officialSourceUrl} target="_blank" rel="noopener noreferrer">
                        Order source ↗
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 3: JURISDICTION LOOKUP & FAMILY PLANNER */}
      {activeTab === 'lookup' && (
        <section id="panel-lookup" role="tabpanel" aria-labelledby="tab-lookup">
          <h2>Jurisdiction Lookup &amp; Family Transition Planner</h2>
          <p className="sbtp-meta">
            Enter ward/cluster details to link to published boundary orders. Entering a street or
            house-level detail triggers an explicit referral to the education authority — we never
            guess or certify individual address eligibility.
          </p>

          <form onSubmit={handleLookupSubmit} className="sbtp-filters">
            <div className="sbtp-field">
              <label htmlFor="lk-state">State code</label>
              <select
                id="lk-state"
                value={lookupState}
                onChange={(e) => setLookupState(e.target.value)}
              >
                <option value="">Any state</option>
                {statesList.map(([code, name]) => (
                  <option key={code} value={code}>
                    {name} ({code})
                  </option>
                ))}
              </select>
            </div>
            <div className="sbtp-field">
              <label htmlFor="lk-district">District</label>
              <input
                id="lk-district"
                value={lookupDistrict}
                onChange={(e) => setLookupDistrict(e.target.value)}
                placeholder="e.g. Pune"
              />
            </div>
            <div className="sbtp-field">
              <label htmlFor="lk-block">Block / Zone</label>
              <input
                id="lk-block"
                value={lookupBlock}
                onChange={(e) => setLookupBlock(e.target.value)}
                placeholder="e.g. Haveli"
              />
            </div>
            <div className="sbtp-field">
              <label htmlFor="lk-ward">Ward / Cluster</label>
              <input
                id="lk-ward"
                value={lookupWard}
                onChange={(e) => setLookupWard(e.target.value)}
                placeholder="e.g. ward-14"
              />
            </div>
            <div className="sbtp-field">
              <label htmlFor="lk-habitation">Habitation / Pocket</label>
              <input
                id="lk-habitation"
                value={lookupHabitation}
                onChange={(e) => setLookupHabitation(e.target.value)}
                placeholder="e.g. EON Link Road Pocket"
              />
            </div>
            <div className="sbtp-field">
              <label htmlFor="lk-address">Optional street/locality check (triggers referral)</label>
              <input
                id="lk-address"
                value={lookupAddress}
                onChange={(e) => setLookupAddress(e.target.value)}
                placeholder="Never enter personal house no. or child name"
              />
            </div>
            <div className="sbtp-actions">
              <button type="submit" className="sbtp-btn sbtp-btn--primary">
                Check jurisdiction &amp; authority links
              </button>
            </div>
          </form>

          {lookupResult && (
            <div
              className={`sbtp-banner ${lookupResult.referralRequired ? 'sbtp-banner--conflict' : ''}`}
              role="status"
            >
              <h3>
                {lookupResult.referralRequired
                  ? 'Authority Referral Required — Address-Level Applicability Not Determined'
                  : 'Matched to Published Official Boundary Order Extract'}
              </h3>
              <p>{lookupResult.message}</p>
              {lookupResult.matches.map((m) => (
                <div key={m.jurisdictionKey} className="sbtp-card" style={{ marginTop: '0.65rem' }}>
                  <p>
                    <strong>{m.location.ward}</strong> ({m.location.district}, {m.location.state}) ·{' '}
                    <span className="sbtp-mono">{m.jurisdictionKey}</span>
                  </p>
                  <ul>
                    {m.reasons.map((r) => (
                      <li key={r}>{r}</li>
                    ))}
                  </ul>
                  {m.referralReasons.length > 0 && (
                    <>
                      <strong>Why referral is required:</strong>
                      <ul>
                        {m.referralReasons.map((r) => (
                          <li key={r}>{r}</li>
                        ))}
                      </ul>
                    </>
                  )}
                  {m.enquiryContacts.map((cnt) => (
                    <p key={cnt.id} className="sbtp-meta">
                      Contact: <strong>{cnt.officeName}</strong> ({cnt.roleTitle}) · {cnt.hours} ·{' '}
                      <a href={cnt.portalUrl} target="_blank" rel="noopener noreferrer">
                        Portal ↗
                      </a>
                    </p>
                  ))}
                </div>
              ))}
              {lookupResult.matches.length === 0 && lookupResult.referralContacts.length > 0 && (
                <p className="sbtp-meta">
                  Suggested enquiry desk: <strong>{lookupResult.referralContacts[0].officeName}</strong>
                </p>
              )}
            </div>
          )}

          <h3>Family Transition Checklist ({selectedNotice.orderNumber})</h3>
          <p className="sbtp-meta">
            Progress is saved only in your browser ({STORAGE_KEY}) and never submitted to any server.
          </p>
          <ul className="sbtp-checklist">
            {checklist.map((item) => {
              const checked = Boolean(localState.checklistProgress[item.id]);
              return (
                <li key={item.id}>
                  <input
                    id={item.id}
                    type="checkbox"
                    checked={checked}
                    onChange={() => handleToggleChecklist(item.id)}
                  />
                  <label htmlFor={item.id}>
                    <strong>{item.label}</strong>
                    <br />
                    <span className="sbtp-meta">{item.detail}</span>
                  </label>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* TAB 4: TIMELINE & SOURCE HEALTH */}
      {activeTab === 'timeline' && (
        <section id="panel-timeline" role="tabpanel" aria-labelledby="tab-timeline">
          <h2>Transition Timeline &amp; Source-Health Monitor</h2>
          <div className="sbtp-kpi-grid">
            <div className="sbtp-kpi">
              <span className="sbtp-kpi-label">Healthy documents</span>
              <span className="sbtp-kpi-value">{summary.sourceHealth.healthyCount}</span>
            </div>
            <div className="sbtp-kpi">
              <span className="sbtp-kpi-label">Degraded (stale / no hash)</span>
              <span className="sbtp-kpi-value">{summary.sourceHealth.degradedCount}</span>
            </div>
            <div className="sbtp-kpi">
              <span className="sbtp-kpi-label">Attention required</span>
              <span className="sbtp-kpi-value">{summary.sourceHealth.attentionRequiredCount}</span>
            </div>
            <div className="sbtp-kpi">
              <span className="sbtp-kpi-label">Missing checksums</span>
              <span className="sbtp-kpi-value">{summary.sourceHealth.missingChecksumCount}</span>
            </div>
          </div>

          <h3>Chronological Order &amp; Academic-Year Timeline</h3>
          <ol className="sbtp-timeline">
            {timelineEvents.map((ev) => (
              <li key={ev.id}>
                <div className="sbtp-badges">
                  <ProvenanceBadge type={ev.provenance} />
                  <DataStateBadge state={ev.dataState} />
                  <span className="sbtp-badge">{ev.date}</span>
                  <span className="sbtp-badge">AY {ev.effectiveAcademicYear}</span>
                </div>
                <strong>{ev.label}</strong> — <span className="sbtp-mono">{ev.orderNumber}</span>
                <p className="sbtp-meta">
                  {ev.detail} · Last verified {ev.lastVerifiedDate}
                  {ev.checksumPrefix ? ` · SHA-256: ${ev.checksumPrefix}…` : ''}
                </p>
              </li>
            ))}
          </ol>

          <h3>Official Document Version History &amp; Checksums</h3>
          <div className="sbtp-table-wrap">
            <table className="sbtp-table">
              <thead>
                <tr>
                  <th scope="col">Order / Version</th>
                  <th scope="col">Health &amp; State</th>
                  <th scope="col">SHA-256 Checksum</th>
                  <th scope="col">Last Verified &amp; Age</th>
                  <th scope="col">Issues / Notes</th>
                </tr>
              </thead>
              <tbody>
                {summary.sourceHealth.documents.map((doc) => (
                  <tr key={doc.documentId}>
                    <td>
                      <span className="sbtp-mono">{doc.orderNumber}</span>
                      <br />v{doc.version} ({doc.versionCount} snapshot{doc.versionCount === 1 ? '' : 's'})
                    </td>
                    <td>
                      <DataStateBadge state={doc.state} />
                      <br />
                      <span className="sbtp-meta">{doc.health.replace(/_/g, ' ')}</span>
                    </td>
                    <td>
                      {doc.checksumPrefix ? (
                        <span className="sbtp-mono">{doc.checksumPrefix}…</span>
                      ) : (
                        <span className="sbtp-meta">Unavailable: {doc.checksumUnavailableReason}</span>
                      )}
                    </td>
                    <td>
                      {doc.lastVerifiedDate}
                      <br />
                      <span className="sbtp-meta">
                        {doc.ageDays !== null ? `${doc.ageDays}d ago` : 'Unknown'}
                      </span>
                    </td>
                    <td>{doc.issues.length === 0 ? 'None' : doc.issues.join(', ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 5: COMMUNITY & EDITORIAL REVIEW */}
      {activeTab === 'governance' && (
        <section id="panel-governance" role="tabpanel" aria-labelledby="tab-governance">
          <h2>Community Submissions &amp; Editorial Review Queue</h2>
          <div className="sbtp-banner sbtp-banner--community">
            <strong>Strict Separation:</strong> Community notes below carry{' '}
            <code>provenance: community</code> and <code>verifiedOfficial: false</code>. They are
            never merged into official school lists or diff calculations. Sensitive identifiers
            (Aadhaar, PAN, phone, email, student IDs) are redacted automatically on intake.
          </div>

          <div className="sbtp-two-col">
            <div className="sbtp-card">
              <h3>Submit Local Community Observation</h3>
              <form onSubmit={handleCommunitySubmit}>
                <div className="sbtp-field">
                  <label htmlFor="comm-cat">Category</label>
                  <select
                    id="comm-cat"
                    value={commCategory}
                    onChange={(e) => setCommCategory(e.target.value)}
                  >
                    <option value="transport_note">Transport / walking safety note</option>
                    <option value="conflicting_notice_report">Conflicting notice observed</option>
                    <option value="school_noticeboard_update">Noticeboard update</option>
                    <option value="general_observation">General local observation</option>
                  </select>
                </div>
                <div className="sbtp-field" style={{ marginTop: '0.6rem' }}>
                  <label htmlFor="comm-note">Observation (no child names or phone numbers)</label>
                  <textarea
                    id="comm-note"
                    value={commNote}
                    onChange={(e) => setCommNote(e.target.value)}
                    placeholder="Share factual observations about gate signage, noticeboard circulars, or missing annexes."
                  />
                </div>
                {commError && <p className="sbtp-meta" role="alert">Error: {commError}</p>}
                <div className="sbtp-actions">
                  <button type="submit" className="sbtp-btn sbtp-btn--primary">
                    Save local community note
                  </button>
                </div>
              </form>

              <h4 style={{ marginTop: '1rem' }}>
                Community Notes ({allCommunityObservations.length})
              </h4>
              {allCommunityObservations.map((obs) => (
                <article key={obs.id} className="sbtp-card" style={{ marginTop: '0.5rem' }}>
                  <div className="sbtp-badges">
                    <ProvenanceBadge type="community" />
                    <DataStateBadge state="unverified" />
                    <span className="sbtp-badge">{obs.editorialStatus.replace(/_/g, ' ')}</span>
                  </div>
                  <p>{obs.note}</p>
                  <p className="sbtp-meta">
                    {obs.submittedAt.slice(0, 10)} · Redacted: {obs.redactionApplied ? 'Yes' : 'No'}
                  </p>
                </article>
              ))}
            </div>

            <div className="sbtp-card">
              <h3>Request a Factual Correction</h3>
              <form onSubmit={handleCorrectionSubmit}>
                <div className="sbtp-field">
                  <label htmlFor="corr-target">Target notice / document ID</label>
                  <select
                    id="corr-target"
                    value={corrTargetId}
                    onChange={(e) => setCorrTargetId(e.target.value)}
                  >
                    {INITIAL_DATASET.boundaryNotices.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.orderNumber} ({n.id})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sbtp-field" style={{ marginTop: '0.5rem' }}>
                  <label htmlFor="corr-field">Field to correct</label>
                  <input
                    id="corr-field"
                    value={corrField}
                    onChange={(e) => setCorrField(e.target.value)}
                  />
                </div>
                <div className="sbtp-field" style={{ marginTop: '0.5rem' }}>
                  <label htmlFor="corr-value">Proposed value</label>
                  <input
                    id="corr-value"
                    value={corrValue}
                    onChange={(e) => setCorrValue(e.target.value)}
                    placeholder="e.g. Revised order annex added"
                  />
                </div>
                <div className="sbtp-field" style={{ marginTop: '0.5rem' }}>
                  <label htmlFor="corr-year">Effective academic year (YYYY-YY)</label>
                  <input
                    id="corr-year"
                    value={corrYear}
                    onChange={(e) => setCorrYear(e.target.value)}
                  />
                </div>
                <div className="sbtp-field" style={{ marginTop: '0.5rem' }}>
                  <label htmlFor="corr-type">Source type</label>
                  <select
                    id="corr-type"
                    value={corrSourceType}
                    onChange={(e) => setCorrSourceType(e.target.value)}
                  >
                    <option value="official_portal_update">Official portal update (HTTPS required)</option>
                    <option value="community_tip">Community tip (unverified)</option>
                  </select>
                </div>
                <div className="sbtp-field" style={{ marginTop: '0.5rem' }}>
                  <label htmlFor="corr-url">Official HTTPS source URL</label>
                  <input
                    id="corr-url"
                    type="url"
                    value={corrUrl}
                    onChange={(e) => setCorrUrl(e.target.value)}
                    placeholder="https://education.maharashtra.gov.in/..."
                  />
                </div>
                <div className="sbtp-field" style={{ marginTop: '0.5rem' }}>
                  <label htmlFor="corr-rationale">Factual rationale</label>
                  <textarea
                    id="corr-rationale"
                    value={corrRationale}
                    onChange={(e) => setCorrRationale(e.target.value)}
                    placeholder="Describe the discrepancy and reference date."
                  />
                </div>
                {corrError && <p className="sbtp-meta" role="alert">Error: {corrError}</p>}
                <div className="sbtp-actions">
                  <button type="submit" className="sbtp-btn sbtp-btn--primary">
                    Log correction request
                  </button>
                </div>
              </form>
              {localState.correctionRequests.length > 0 && (
                <div style={{ marginTop: '0.75rem' }}>
                  <h4>Local Correction Requests ({localState.correctionRequests.length})</h4>
                  {localState.correctionRequests.map((req) => (
                    <p key={req.id} className="sbtp-meta">
                      <strong>{req.targetEntityId}</strong> · {req.fieldName}: {req.proposedValue} (
                      {req.status})
                    </p>
                  ))}
                </div>
              )}
            </div>
          </div>

          <h3 style={{ marginTop: '1.25rem' }}>Editorial Review Queue ({mergedReviews.length})</h3>
          <div className="sbtp-card-grid">
            {mergedReviews.map((rev) => {
              const allowed = ALLOWED_EDITORIAL_TRANSITIONS[rev.status] || [];
              return (
                <article key={rev.id} className="sbtp-card">
                  <div className="sbtp-badges">
                    <span className="sbtp-badge">{rev.reviewType.replace(/_/g, ' ')}</span>
                    <span className="sbtp-badge">{rev.status.replace(/_/g, ' ')}</span>
                  </div>
                  <h3>{rev.targetId}</h3>
                  <p>{rev.reason}</p>
                  <p className="sbtp-meta">
                    Audit entries: {rev.auditTrail.length} · Updated: {rev.updatedAt.slice(0, 10)}
                  </p>
                  <div className="sbtp-actions">
                    {allowed.map((next) => (
                      <button
                        key={next}
                        type="button"
                        className="sbtp-btn"
                        onClick={() => handleReviewTransition(rev, next)}
                      >
                        Move → {next.replace(/_/g, ' ')}
                      </button>
                    ))}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* TAB 6: PRIVACY, SECURITY & RETENTION */}
      {activeTab === 'privacy' && (
        <section id="panel-privacy" role="tabpanel" aria-labelledby="tab-privacy">
          <h2>Privacy, Security &amp; Retention</h2>
          <p className="sbtp-meta">
            This planner operates strictly client-side. No student records, home addresses, or
            community drafts are transmitted to a backend or government portal.
          </p>

          <h3>Retention Schedule</h3>
          <div className="sbtp-table-wrap">
            <table className="sbtp-table">
              <thead>
                <tr>
                  <th scope="col">Data Category</th>
                  <th scope="col">Retention Period</th>
                  <th scope="col">Rationale</th>
                  <th scope="col">Storage</th>
                </tr>
              </thead>
              <tbody>
                {RETENTION_POLICY.map((row) => (
                  <tr key={row.category}>
                    <td><strong>{row.category}</strong></td>
                    <td>{row.retentionPeriod}</td>
                    <td>{row.rationale}</td>
                    <td>{row.storageLocation}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h3>Security Controls</h3>
          <ul>
            {SECURITY_CONTROLS.map((ctrl) => (
              <li key={ctrl}>{ctrl}</li>
            ))}
          </ul>

          <div className="sbtp-card" style={{ marginTop: '1rem' }}>
            <h3>Manage Local Browser Data</h3>
            <p className="sbtp-meta">
              Storage key: <span className="sbtp-mono">{STORAGE_KEY}</span> · Community drafts:{' '}
              {localState.communitySubmissions.length} · Correction requests:{' '}
              {localState.correctionRequests.length} · Checklist ticks:{' '}
              {Object.values(localState.checklistProgress).filter(Boolean).length}
            </p>
            <button type="button" className="sbtp-btn sbtp-btn--danger" onClick={handleClearLocal}>
              Clear all local planner data
            </button>
          </div>
        </section>
      )}
    </main>
  );
}
