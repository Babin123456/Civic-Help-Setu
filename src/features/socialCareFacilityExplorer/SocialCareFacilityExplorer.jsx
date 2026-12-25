import { useMemo, useState } from 'react';
import {
  GOVERNANCE_METADATA,
  INITIAL_AUDIT_LOG,
  INITIAL_CORRECTION_QUEUE,
  SAMPLE_LEGACY_V09_RECORD,
  getInitialOfficialRecords,
} from './catalog.js';
import {
  STAGE_LABELS,
  buildDerivedExplorerView,
  buildExportColumns,
  buildExportRows,
  buildFacilityTimeline,
  buildRevisionDiffList,
  filterFacilities,
} from './explorerEngine.js';
import {
  canTransitionCorrectionStatus,
  ingestRecordsBatch,
  validateCorrectionSubmission,
} from './ingestion.js';
import {
  PERMISSIONS,
  ROLES,
  ROLE_LABELS,
  buildExportPayload,
  detectSensitiveIdentifiers,
  hasPermission,
  resolveRole,
  rowsToSafeCsv,
  sanitizePublicSubmission,
} from './privacy.js';
import {
  CORRECTION_TYPES,
  DATA_LAYERS,
  HEALTH_STATUSES,
  SCHEMA_VERSION,
} from './schemas.js';
import { clearExplorerState, loadExplorerState, saveExplorerState } from './storage.js';
import './explorer.css';

const TABS = [
  { id: 'explorer', label: 'Standards-to-Action Explorer' },
  { id: 'table', label: 'Accessible Table & Export' },
  { id: 'timeline', label: 'Timeline & Version Diff' },
  { id: 'corrections', label: 'Correction Queue & Review' },
  { id: 'ingestion', label: 'Ingestion & Source Health' },
  { id: 'governance', label: 'Governance & Limitations' },
];

const LAYER_LABELS = {
  [DATA_LAYERS.OFFICIAL]: 'Official Record',
  [DATA_LAYERS.DERIVED]: 'Derived Analysis',
  [DATA_LAYERS.PUBLIC_SUBMISSION]: 'Public Submission (Unverified)',
};

const HEALTH_FILTER_OPTIONS = [
  { value: 'all', label: 'All health statuses' },
  { value: HEALTH_STATUSES.HEALTHY, label: 'Healthy' },
  { value: HEALTH_STATUSES.REVIEW_DUE_SOON, label: 'Review Due Soon' },
  { value: HEALTH_STATUSES.STALE, label: 'Stale (>180d)' },
  { value: HEALTH_STATUSES.CONFLICTING, label: 'Conflicting Records' },
  { value: HEALTH_STATUSES.UNAVAILABLE, label: 'Source Unavailable' },
  { value: HEALTH_STATUSES.MISSING_PROVENANCE, label: 'Missing Provenance' },
];

function createFallbackState() {
  return {
    records: getInitialOfficialRecords(),
    correctionQueue: INITIAL_CORRECTION_QUEUE,
    auditLog: INITIAL_AUDIT_LOG,
  };
}

function downloadTextFile(filename, content, mimeType) {
  if (typeof document === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) {
    return;
  }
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

function renderSafeExternalLink(url, label) {
  if (typeof url !== 'string' || !/^https:\/\//i.test(url)) {
    return <span>Unavailable</span>;
  }
  return (
    <a className="scfe-link" href={url} target="_blank" rel="noopener noreferrer">
      {label || url}
    </a>
  );
}

export default function SocialCareFacilityExplorer({ initialAsOf } = {}) {
  const [state, setState] = useState(() => loadExplorerState(createFallbackState()));
  const [activeTab, setActiveTab] = useState('explorer');
  const [role, setRole] = useState(ROLES.PUBLIC_VIEWER);

  // Filters
  const [search, setSearch] = useState('');
  const [stateFilter, setStateFilter] = useState('all');
  const [authorityFilter, setAuthorityFilter] = useState('all');
  const [serviceFilter, setServiceFilter] = useState('all');
  const [healthFilter, setHealthFilter] = useState('all');
  const [onlyMissingChain, setOnlyMissingChain] = useState(false);

  // Timeline / Version diff state
  const [selectedFacilityId, setSelectedFacilityId] = useState('fac_pune_sh_01_v2');
  const [showSubmissionsOnTimeline, setShowSubmissionsOnTimeline] = useState(false);

  // Export options
  const [includeSubmissionsInExport, setIncludeSubmissionsInExport] = useState(false);
  const [exportFeedback, setExportFeedback] = useState('');

  // Public correction form
  const [corrTargetId, setCorrTargetId] = useState('fac_jaipur_dr_04');
  const [corrType, setCorrType] = useState('missing_document_link');
  const [corrSummary, setCorrSummary] = useState('');
  const [corrEvidenceNotes, setCorrEvidenceNotes] = useState('');
  const [corrRefUrl, setCorrRefUrl] = useState('');
  const [corrFeedback, setCorrFeedback] = useState('');

  // Ingestion sandbox
  const [ingestionInput, setIngestionInput] = useState(() =>
    JSON.stringify([SAMPLE_LEGACY_V09_RECORD], null, 2)
  );
  const [ingestionReport, setIngestionReport] = useState(null);
  const [ingestionError, setIngestionError] = useState('');

  const effectiveRole = resolveRole(role);
  const asOf = initialAsOf || undefined;

  const derived = useMemo(
    () => buildDerivedExplorerView(state.records, asOf ? { asOf } : {}),
    [state.records, asOf]
  );

  const filteredFacilities = useMemo(
    () =>
      filterFacilities(derived.enrichedFacilities, {
        search,
        state: stateFilter,
        authorityId: authorityFilter,
        serviceId: serviceFilter,
        healthStatus: healthFilter,
        onlyMissingChain,
      }),
    [derived.enrichedFacilities, search, stateFilter, authorityFilter, serviceFilter, healthFilter, onlyMissingChain]
  );

  const selectedFacility =
    derived.enrichedFacilities.find((item) => item.project.id === selectedFacilityId) ||
    derived.enrichedFacilities[0] ||
    null;

  const timelineEvents = useMemo(
    () =>
      buildFacilityTimeline(selectedFacility, {
        includePublicSubmissions: showSubmissionsOnTimeline,
        publicSubmissions: state.correctionQueue,
      }),
    [selectedFacility, showSubmissionsOnTimeline, state.correctionQueue]
  );

  const revisionDiffs = useMemo(
    () => buildRevisionDiffList(selectedFacility),
    [selectedFacility]
  );

  const livePiiWarnings = useMemo(
    () => detectSensitiveIdentifiers(`${corrSummary} ${corrEvidenceNotes}`),
    [corrSummary, corrEvidenceNotes]
  );

  const canViewQueue = hasPermission(effectiveRole, PERMISSIONS.VIEW_CORRECTION_QUEUE);
  const canTriage = hasPermission(effectiveRole, PERMISSIONS.TRIAGE_CORRECTION);
  const canVerify = hasPermission(effectiveRole, PERMISSIONS.VERIFY_CORRECTION);
  const canViewAudit = hasPermission(effectiveRole, PERMISSIONS.VIEW_AUDIT_LOG);
  const canIngest = hasPermission(effectiveRole, PERMISSIONS.RUN_INGESTION_BATCH);
  const canExportSubmissions = hasPermission(effectiveRole, PERMISSIONS.EXPORT_WITH_SUBMISSIONS);

  function commitState(nextState) {
    setState(nextState);
    saveExplorerState(nextState);
  }

  function handleResetFilters() {
    setSearch('');
    setStateFilter('all');
    setAuthorityFilter('all');
    setServiceFilter('all');
    setHealthFilter('all');
    setOnlyMissingChain(false);
  }

  function handleCorrectionSubmit(event) {
    event.preventDefault();
    const candidate = {
      targetRecordId: corrTargetId,
      correctionType: corrType,
      summary: corrSummary,
      evidenceNotes: corrEvidenceNotes,
      referenceUrl: corrRefUrl,
    };
    const validation = validateCorrectionSubmission(candidate);
    if (!validation.valid) {
      setCorrFeedback(`Submission blocked: ${validation.errors.join(' ')}`);
      return;
    }

    const sanitized = sanitizePublicSubmission(candidate, {
      id: `corr_${Date.now()}`,
      submittedAt: new Date().toISOString(),
    });
    const auditEntry = {
      id: `audit_${Date.now()}`,
      timestamp: sanitized.submittedAt,
      role: effectiveRole,
      action: 'submit_correction',
      targetId: sanitized.id,
      detail: `Queued public submission referencing ${sanitized.targetRecordId} (redactions: ${sanitized.redactionsApplied.length}).`,
    };

    commitState({
      ...state,
      correctionQueue: [sanitized, ...state.correctionQueue],
      auditLog: [auditEntry, ...state.auditLog],
    });

    setCorrSummary('');
    setCorrEvidenceNotes('');
    setCorrRefUrl('');
    setCorrFeedback(
      sanitized.redactionsApplied.length > 0
        ? `Queued as unverified public submission (${sanitized.id}). Auto-redacted: ${sanitized.redactionsApplied.join(', ')}.`
        : `Queued as unverified public submission (${sanitized.id}). Official records were not modified.`
    );
  }

  function handleTransitionCorrection(itemId, nextStatus) {
    if (nextStatus === 'verified_for_draft' && !canVerify) return;
    if (!canTriage) return;

    const current = state.correctionQueue.find((c) => c.id === itemId);
    if (!current || !canTransitionCorrectionStatus(current.status, nextStatus)) return;

    const now = new Date().toISOString();
    const nextQueue = state.correctionQueue.map((c) =>
      c.id === itemId
        ? {
            ...c,
            status: nextStatus,
            reviewedAt: now,
            reviewedByRole: effectiveRole,
            reviewNote: `Status transitioned from ${c.status} to ${nextStatus} by ${effectiveRole}.`,
          }
        : c
    );
    const auditEntry = {
      id: `audit_${Date.now()}`,
      timestamp: now,
      role: effectiveRole,
      action: 'triage_correction',
      targetId: itemId,
      detail: `Transitioned ${itemId}: ${current.status} -> ${nextStatus}.`,
    };
    commitState({
      ...state,
      correctionQueue: nextQueue,
      auditLog: [auditEntry, ...state.auditLog],
    });
  }

  function handleExportJson() {
    const payload = buildExportPayload({
      role: effectiveRole,
      includePublicSubmissions: includeSubmissionsInExport && canExportSubmissions,
      officialRecords: state.records,
      derivedSummary: {
        kpis: derived.kpis,
        conflicts: derived.conflicts,
        traceabilityAudit: derived.traceabilityAudit,
      },
      publicSubmissions: state.correctionQueue,
    });
    downloadTextFile(
      'social-care-facility-disclosures.json',
      JSON.stringify(payload, null, 2),
      'application/json'
    );
    setExportFeedback(
      includeSubmissionsInExport && canExportSubmissions
        ? 'Exported JSON reference bundle with unverified public submissions isolated in a separate section.'
        : 'Exported JSON reference bundle (official records + derived summary; unverified public submissions excluded).'
    );
  }

  function handleExportCsv() {
    const columns = buildExportColumns();
    const rows = buildExportRows(filteredFacilities);
    const csv = rowsToSafeCsv(columns, rows);
    downloadTextFile('social-care-facility-references.csv', csv, 'text/csv;charset=utf-8');
    setExportFeedback(`Exported ${rows.length} filtered facility row(s) as formula-safe CSV.`);
  }

  function handleRunIngestion() {
    setIngestionError('');
    setIngestionReport(null);
    if (!canIngest) {
      setIngestionError('Access denied: only Editor or Maintainer roles can run ingestion batches.');
      return;
    }
    let parsed;
    try {
      const json = JSON.parse(ingestionInput);
      parsed = Array.isArray(json) ? json : [json];
    } catch (err) {
      setIngestionError(`Invalid JSON payload: ${err.message}`);
      return;
    }

    const result = ingestRecordsBatch(state.records, parsed);
    setIngestionReport(result.report);
    if (result.report.acceptedCount > 0) {
      const auditEntry = {
        id: `audit_${Date.now()}`,
        timestamp: new Date().toISOString(),
        role: effectiveRole,
        action: 'run_ingestion_batch',
        targetId: 'batch',
        detail: `Accepted ${result.report.acceptedCount}, rejected ${result.report.rejectedCount}, duplicates ${result.report.duplicateCount}, superseded ${result.report.supersededCount}.`,
      };
      commitState({
        ...state,
        records: result.records,
        auditLog: [auditEntry, ...state.auditLog],
      });
    }
  }

  function handleResetSandbox() {
    clearExplorerState();
    setState(createFallbackState());
    setIngestionReport(null);
    setIngestionError('');
    setCorrFeedback('Local browser sandbox reset to initial illustrative catalog.');
  }

  return (
    <main className="scfe-root" aria-labelledby="scfe-heading">
      <header className="scfe-header">
        <div className="scfe-badges">
          <span className="scfe-badge scfe-badge-official">Schema v{SCHEMA_VERSION}</span>
          <span className="scfe-badge scfe-badge-derived">Standards-to-Action Explorer</span>
          <span className="scfe-badge scfe-badge-submission">No Facility Ratings Issued</span>
        </div>
        <h1 id="scfe-heading">
          Public Government Social Care Facility Service Standard &amp; Complaint Outcome Disclosure Explorer
        </h1>
        <p className="scfe-subtitle">
          Connects published service charters, inspection report summaries, complaint process descriptions,
          and authority-issued corrective action updates with full provenance, version history, and
          role-based editorial review.
        </p>
      </header>

      <section className="scfe-notice-grid" aria-label="Scope and privacy notices">
        <div className="scfe-banner scfe-banner-warning">
          <strong>Out of Scope &amp; Non-Certification Notice</strong>
          No official accreditation, compliance certification, legal decision, or automatic government
          transaction. Zero unsupported ratings, star grades, or scores are assigned to any facility.
        </div>
        <div className="scfe-banner scfe-banner-privacy">
          <strong>Privacy &amp; Layer Separation</strong>
          Complainant and resident identities are never collected or published. Official disclosures,
          derived analysis, and unverified public submissions remain strictly separated.
        </div>
      </section>

      <section className="scfe-toolbar" aria-label="Role permission boundary preview">
        <div className="scfe-role-wrap">
          <label htmlFor="scfe-role-select">
            <strong>Role preview:</strong>
          </label>
          <select
            id="scfe-role-select"
            className="scfe-select"
            value={effectiveRole}
            onChange={(e) => setRole(e.target.value)}
          >
            {Object.values(ROLES).map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </select>
          <span className="scfe-role-note">
            Client-side permission preview only; production deployments must enforce server-verified identity claims.
          </span>
        </div>
        <button type="button" className="scfe-btn" onClick={handleResetSandbox}>
          Reset local sandbox
        </button>
      </section>

      <section className="scfe-kpi-grid" aria-label="Factual catalog counts">
        <div className="scfe-kpi-card">
          <span className="scfe-kpi-value">{derived.kpis.facilitiesCount}</span>
          <span className="scfe-kpi-label">Facilities tracked</span>
        </div>
        <div className="scfe-kpi-card">
          <span className="scfe-kpi-value">{derived.kpis.officialDocumentsCount}</span>
          <span className="scfe-kpi-label">Linked official documents</span>
        </div>
        <div className="scfe-kpi-card">
          <span className="scfe-kpi-value">{derived.kpis.conflictsCount}</span>
          <span className="scfe-kpi-label">Active conflicts flagged</span>
        </div>
        <div className="scfe-kpi-card">
          <span className="scfe-kpi-value">{derived.kpis.staleCount}</span>
          <span className="scfe-kpi-label">Stale records (&gt;180d)</span>
        </div>
        <div className="scfe-kpi-card">
          <span className="scfe-kpi-value">{derived.kpis.unavailableCount}</span>
          <span className="scfe-kpi-label">Unavailable sources</span>
        </div>
        <div className="scfe-kpi-card">
          <span className="scfe-kpi-value">
            {derived.traceabilityAudit.traceableOfficialRecords}/{derived.traceabilityAudit.totalOfficialRecords}
          </span>
          <span className="scfe-kpi-label">Traceable official records</span>
        </div>
      </section>

      <nav className="scfe-tabs" role="tablist" aria-label="Explorer sections">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`scfe-tab-${tab.id}`}
            aria-controls={`scfe-panel-${tab.id}`}
            aria-selected={activeTab === tab.id}
            className="scfe-tab"
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {/* SHARED FILTER CONTROLS FOR EXPLORER & TABLE */}
      {(activeTab === 'explorer' || activeTab === 'table') && (
        <section className="scfe-filters" aria-label="Cross-source search and filters">
          <div className="scfe-field">
            <label htmlFor="scfe-search">Search across sources</label>
            <input
              id="scfe-search"
              type="search"
              className="scfe-input"
              placeholder="Facility, district, document ref, authority..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="scfe-field">
            <label htmlFor="scfe-state-filter">State</label>
            <select
              id="scfe-state-filter"
              className="scfe-select"
              value={stateFilter}
              onChange={(e) => setStateFilter(e.target.value)}
            >
              <option value="all">All states</option>
              {derived.filterOptions.states.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
          <div className="scfe-field">
            <label htmlFor="scfe-authority-filter">Oversight authority</label>
            <select
              id="scfe-authority-filter"
              className="scfe-select"
              value={authorityFilter}
              onChange={(e) => setAuthorityFilter(e.target.value)}
            >
              <option value="all">All authorities</option>
              {derived.filterOptions.authorities.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>
          <div className="scfe-field">
            <label htmlFor="scfe-service-filter">Service category</label>
            <select
              id="scfe-service-filter"
              className="scfe-select"
              value={serviceFilter}
              onChange={(e) => setServiceFilter(e.target.value)}
            >
              <option value="all">All services</option>
              {derived.filterOptions.services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div className="scfe-field">
            <label htmlFor="scfe-health-filter">Source health</label>
            <select
              id="scfe-health-filter"
              className="scfe-select"
              value={healthFilter}
              onChange={(e) => setHealthFilter(e.target.value)}
            >
              {HEALTH_FILTER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <div className="scfe-checkbox-field">
            <input
              id="scfe-missing-chain"
              type="checkbox"
              checked={onlyMissingChain}
              onChange={(e) => setOnlyMissingChain(e.target.checked)}
            />
            <label htmlFor="scfe-missing-chain">Missing chain link only</label>
          </div>
          <div className="scfe-checkbox-field">
            <button type="button" className="scfe-btn" onClick={handleResetFilters}>
              Clear filters
            </button>
          </div>
        </section>
      )}

      {/* TAB 1: EXPLORER */}
      {activeTab === 'explorer' && (
        <section
          role="tabpanel"
          id="scfe-panel-explorer"
          aria-labelledby="scfe-tab-explorer"
        >
          <p className="scfe-meta-line" style={{ marginBottom: '0.85rem' }}>
            Showing {filteredFacilities.length} of {derived.enrichedFacilities.length} facility disclosures.
          </p>
          {filteredFacilities.length === 0 ? (
            <div className="scfe-card">
              <p>No facilities match your current filters. Clear filters to view all disclosures.</p>
            </div>
          ) : (
            <div className="scfe-facility-list">
              {filteredFacilities.map((item) => (
                <article key={item.project.id} className="scfe-card">
                  <div className="scfe-card-head">
                    <div>
                      <h2>{item.location?.facilityName || item.project.title}</h2>
                      <p className="scfe-meta-line">
                        {item.location?.facilityCode} • {item.location?.district}, {item.location?.state} •{' '}
                        {item.authority?.shortCode} • {item.service?.category}
                      </p>
                    </div>
                    <div className="scfe-badges">
                      <span className="scfe-badge scfe-badge-official">
                        {LAYER_LABELS[item.project.dataLayer]}
                      </span>
                      <span className={`scfe-badge scfe-health-${item.health.status}`}>
                        {item.health.label}
                      </span>
                      <span className="scfe-badge">v{item.project.provenance.documentVersion}</span>
                    </div>
                  </div>

                  <p style={{ margin: '0.35rem 0', fontSize: '0.9rem' }}>{item.project.publicSummary}</p>
                  <p className="scfe-meta-line">
                    <strong>Health note (derived):</strong> {item.health.reason}
                  </p>

                  {item.conflicts.length > 0 && (
                    <div className="scfe-conflict-box" role="alert">
                      <strong>Unresolved Official Conflict Flagged:</strong>
                      {item.conflicts.map((c) => (
                        <p key={c.id} style={{ margin: '0.25rem 0 0' }}>
                          {c.summary} ({c.documentRefs.join(' | ')})
                        </p>
                      ))}
                    </div>
                  )}

                  <div className="scfe-chain-grid" aria-label="Standards-to-action linkage stages">
                    <div className="scfe-chain-step">
                      <strong>1. Service Standard</strong>
                      {STAGE_LABELS[item.project.standardStage] || item.project.standardStage}
                    </div>
                    <div className="scfe-chain-step">
                      <strong>2. Inspection Findings</strong>
                      {STAGE_LABELS[item.project.inspectionStage] || item.project.inspectionStage}
                    </div>
                    <div className="scfe-chain-step">
                      <strong>3. Complaint Process</strong>
                      {STAGE_LABELS[item.project.complaintProcessStage] || item.project.complaintProcessStage}
                    </div>
                    <div className="scfe-chain-step">
                      <strong>4. Authority Action Update</strong>
                      {STAGE_LABELS[item.project.actionStage] || item.project.actionStage}
                    </div>
                  </div>

                  <p className="scfe-meta-line">
                    Published: {item.project.provenance.publishedAt} • Retrieved:{' '}
                    {item.project.provenance.retrievedAt} • Reviewed: {item.project.provenance.reviewedAt} •{' '}
                    {renderSafeExternalLink(item.project.provenance.sourceUrl, item.project.provenance.sourceName)}
                  </p>

                  <div className="scfe-action-row" style={{ marginTop: '0.65rem' }}>
                    <button
                      type="button"
                      className="scfe-btn"
                      onClick={() => {
                        setSelectedFacilityId(item.project.id);
                        setActiveTab('timeline');
                      }}
                    >
                      Inspect timeline &amp; versions
                    </button>
                    <button
                      type="button"
                      className="scfe-btn"
                      onClick={() => {
                        setCorrTargetId(item.project.id);
                        setActiveTab('corrections');
                      }}
                    >
                      Flag public correction
                    </button>
                  </div>

                  {item.documents.length > 0 && (
                    <ul className="scfe-doc-list" aria-label={`Linked documents for ${item.location?.facilityCode}`}>
                      {item.documents.map((doc) => (
                        <li key={doc.id} className="scfe-doc-item">
                          <strong>{doc.title}</strong> ({doc.referenceNumber}, v{doc.provenance.documentVersion},{' '}
                          {doc.category.replace(/_/g, ' ')})
                          <div className="scfe-meta-line">
                            {doc.summary} — Reviewed: {doc.provenance.reviewedAt} •{' '}
                            {renderSafeExternalLink(doc.provenance.sourceUrl, 'Official source')}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 2: ACCESSIBLE TABLE & EXPORT */}
      {activeTab === 'table' && (
        <section
          role="tabpanel"
          id="scfe-panel-table"
          aria-labelledby="scfe-tab-table"
        >
          <div className="scfe-card" style={{ marginBottom: '1rem' }}>
            <div className="scfe-action-row">
              <button type="button" className="scfe-btn scfe-btn-primary" onClick={handleExportJson}>
                Export JSON references
              </button>
              <button type="button" className="scfe-btn scfe-btn-primary" onClick={handleExportCsv}>
                Export formula-safe CSV
              </button>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.84rem' }}>
                <input
                  type="checkbox"
                  checked={includeSubmissionsInExport && canExportSubmissions}
                  disabled={!canExportSubmissions}
                  onChange={(e) => setIncludeSubmissionsInExport(e.target.checked)}
                />
                Include unverified public submissions (Editor/Maintainer only)
              </label>
            </div>
            {exportFeedback && (
              <p className="scfe-status-msg" role="status">
                {exportFeedback}
              </p>
            )}
          </div>

          <div className="scfe-table-wrap">
            <table className="scfe-table">
              <caption>
                Social Care Facility Standards-to-Action Disclosure Reference Table ({filteredFacilities.length} rows)
              </caption>
              <thead>
                <tr>
                  <th scope="col">Code</th>
                  <th scope="col">Facility &amp; Location</th>
                  <th scope="col">Authority / Service</th>
                  <th scope="col">Charter</th>
                  <th scope="col">Inspection</th>
                  <th scope="col">Complaint Process</th>
                  <th scope="col">Action Update</th>
                  <th scope="col">Source Health</th>
                  <th scope="col">Version / Review Date</th>
                  <th scope="col">Source</th>
                </tr>
              </thead>
              <tbody>
                {filteredFacilities.map((item) => (
                  <tr key={item.project.id}>
                    <td>{item.location?.facilityCode}</td>
                    <td>
                      {item.location?.facilityName}
                      <div className="scfe-meta-line">
                        {item.location?.district}, {item.location?.state}
                      </div>
                    </td>
                    <td>
                      {item.authority?.shortCode}
                      <div className="scfe-meta-line">{item.service?.category}</div>
                    </td>
                    <td>{STAGE_LABELS[item.project.standardStage] || item.project.standardStage}</td>
                    <td>{STAGE_LABELS[item.project.inspectionStage] || item.project.inspectionStage}</td>
                    <td>{STAGE_LABELS[item.project.complaintProcessStage] || item.project.complaintProcessStage}</td>
                    <td>{STAGE_LABELS[item.project.actionStage] || item.project.actionStage}</td>
                    <td>
                      <span className={`scfe-badge scfe-health-${item.health.status}`}>
                        {item.health.label}
                      </span>
                    </td>
                    <td>
                      v{item.project.provenance.documentVersion}
                      <div className="scfe-meta-line">{item.project.provenance.reviewedAt}</div>
                    </td>
                    <td>{renderSafeExternalLink(item.project.provenance.sourceUrl, 'Portal')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 3: TIMELINE & VERSION DIFF */}
      {activeTab === 'timeline' && (
        <section
          role="tabpanel"
          id="scfe-panel-timeline"
          aria-labelledby="scfe-tab-timeline"
        >
          <div className="scfe-card" style={{ marginBottom: '1rem' }}>
            <div className="scfe-action-row">
              <div className="scfe-field" style={{ minWidth: '280px' }}>
                <label htmlFor="scfe-timeline-facility">Select facility disclosure</label>
                <select
                  id="scfe-timeline-facility"
                  className="scfe-select"
                  value={selectedFacility?.project.id || ''}
                  onChange={(e) => setSelectedFacilityId(e.target.value)}
                >
                  {derived.enrichedFacilities.map((item) => (
                    <option key={item.project.id} value={item.project.id}>
                      {item.location?.facilityCode} — {item.location?.facilityName}
                    </option>
                  ))}
                </select>
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.85rem', marginTop: '1.1rem' }}>
                <input
                  type="checkbox"
                  checked={showSubmissionsOnTimeline}
                  onChange={(e) => setShowSubmissionsOnTimeline(e.target.checked)}
                />
                Overlay unverified public submissions (visibly separated)
              </label>
            </div>
          </div>

          <div className="scfe-card" style={{ marginBottom: '1rem' }}>
            <h2 style={{ margin: '0 0 0.5rem', fontSize: '1.05rem' }}>
              Version Change Diffs ({revisionDiffs.length})
            </h2>
            {revisionDiffs.length === 0 ? (
              <p className="scfe-meta-line">No archived prior revisions linked for this facility yet.</p>
            ) : (
              revisionDiffs.map((diff) => (
                <div key={diff.id} style={{ marginTop: '0.75rem' }}>
                  <strong>{diff.label}</strong>
                  <div className="scfe-table-wrap" style={{ marginTop: '0.4rem' }}>
                    <table className="scfe-table">
                      <caption>Field-level revision diff for {diff.label}</caption>
                      <thead>
                        <tr>
                          <th scope="col">Field</th>
                          <th scope="col">Previous Value</th>
                          <th scope="col">Current Value</th>
                        </tr>
                      </thead>
                      <tbody>
                        {diff.changes.map((chg) => (
                          <tr key={chg.field}>
                            <td>{chg.field}</td>
                            <td>{chg.before === null ? '—' : String(chg.before)}</td>
                            <td>{chg.after === null ? '—' : String(chg.after)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="scfe-card">
            <h2 style={{ margin: 0, fontSize: '1.05rem' }}>
              Cross-Source Chronological Timeline ({timelineEvents.length} events)
            </h2>
            <ul className="scfe-timeline-list">
              {timelineEvents.map((evt) => (
                <li
                  key={evt.id}
                  className={`scfe-timeline-item scfe-layer-${evt.dataLayer} ${evt.isArchived ? 'scfe-archived' : ''}`}
                >
                  <div className="scfe-badges" style={{ marginBottom: '0.25rem' }}>
                    <span className="scfe-badge">{evt.date || 'Undated'}</span>
                    <span className={`scfe-badge ${evt.dataLayer === DATA_LAYERS.PUBLIC_SUBMISSION ? 'scfe-badge-submission' : 'scfe-badge-official'}`}>
                      {LAYER_LABELS[evt.dataLayer] || evt.dataLayer}
                    </span>
                    <span className="scfe-badge">{evt.retrievalStatus}</span>
                  </div>
                  <strong>{evt.title}</strong> ({evt.reference}, v{evt.version})
                  <p className="scfe-meta-line">{evt.summary}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* TAB 4: CORRECTION QUEUE & EDITORIAL REVIEW */}
      {activeTab === 'corrections' && (
        <section
          role="tabpanel"
          id="scfe-panel-corrections"
          aria-labelledby="scfe-tab-corrections"
        >
          <div className="scfe-card" style={{ marginBottom: '1rem' }}>
            <h2 style={{ margin: '0 0 0.4rem', fontSize: '1.08rem' }}>
              Submit Public Correction Request (Unverified Queue)
            </h2>
            <p className="scfe-meta-line" style={{ marginBottom: '0.8rem' }}>
              Submissions are isolated in the <code>public_submission</code> layer and never modify official
              records directly. Do not include complainant, resident, or beneficiary names, phone numbers,
              Aadhaar, PAN, or personal contact details.
            </p>
            <form className="scfe-form-grid" onSubmit={handleCorrectionSubmit}>
              <div className="scfe-field">
                <label htmlFor="scfe-corr-target">Referenced public record</label>
                <select
                  id="scfe-corr-target"
                  className="scfe-select"
                  value={corrTargetId}
                  onChange={(e) => setCorrTargetId(e.target.value)}
                >
                  {derived.enrichedFacilities.map((f) => (
                    <option key={f.project.id} value={f.project.id}>
                      {f.location?.facilityCode} — {f.location?.facilityName} ({f.project.id})
                    </option>
                  ))}
                </select>
              </div>
              <div className="scfe-field">
                <label htmlFor="scfe-corr-type">Correction type</label>
                <select
                  id="scfe-corr-type"
                  className="scfe-select"
                  value={corrType}
                  onChange={(e) => setCorrType(e.target.value)}
                >
                  {CORRECTION_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t.replace(/_/g, ' ')}
                    </option>
                  ))}
                </select>
              </div>
              <div className="scfe-field">
                <label htmlFor="scfe-corr-summary">Factual correction summary</label>
                <textarea
                  id="scfe-corr-summary"
                  className="scfe-textarea"
                  rows={3}
                  value={corrSummary}
                  onChange={(e) => setCorrSummary(e.target.value)}
                  placeholder="Describe the missing document, broken link, outdated review date, or conflicting official reference..."
                />
              </div>
              <div className="scfe-field">
                <label htmlFor="scfe-corr-evidence">Public evidence notes (optional)</label>
                <textarea
                  id="scfe-corr-evidence"
                  className="scfe-textarea"
                  rows={2}
                  value={corrEvidenceNotes}
                  onChange={(e) => setCorrEvidenceNotes(e.target.value)}
                  placeholder="Public notice number or portal section (no personal identities)."
                />
              </div>
              <div className="scfe-field">
                <label htmlFor="scfe-corr-url">Optional HTTPS reference URL</label>
                <input
                  id="scfe-corr-url"
                  type="url"
                  className="scfe-input"
                  value={corrRefUrl}
                  onChange={(e) => setCorrRefUrl(e.target.value)}
                  placeholder="https://socialjustice.gov.in/..."
                />
              </div>
              {livePiiWarnings.length > 0 && (
                <div className="scfe-conflict-box" role="alert">
                  Sensitive identifier pattern detected ({livePiiWarnings.join(', ')}). It will be
                  automatically redacted before queuing.
                </div>
              )}
              <div>
                <button type="submit" className="scfe-btn scfe-btn-primary">
                  Queue correction request
                </button>
              </div>
            </form>
            {corrFeedback && (
              <p className="scfe-status-msg" role="status">
                {corrFeedback}
              </p>
            )}
          </div>

          <div className="scfe-card" style={{ marginBottom: '1rem' }}>
            <h2 style={{ margin: '0 0 0.5rem', fontSize: '1.08rem' }}>
              Editorial Correction Queue ({state.correctionQueue.length})
            </h2>
            {!canViewQueue ? (
              <p className="scfe-meta-line">
                Switch Role Preview to <strong>Contributor</strong>, <strong>Editorial Reviewer</strong>,{' '}
                <strong>Editor</strong>, or <strong>Maintainer</strong> to inspect and triage queued public
                submissions.
              </p>
            ) : (
              <div className="scfe-facility-list">
                {state.correctionQueue.map((item) => (
                  <article key={item.id} className="scfe-card">
                    <div className="scfe-card-head">
                      <div>
                        <h3>
                          {item.id} — {item.correctionType.replace(/_/g, ' ')}
                        </h3>
                        <p className="scfe-meta-line">
                          Target: {item.targetRecordId} • Submitted: {item.submittedAt}
                        </p>
                      </div>
                      <div className="scfe-badges">
                        <span className="scfe-badge scfe-badge-submission">
                          Public Submission (Unverified)
                        </span>
                        <span className="scfe-badge">{item.status}</span>
                      </div>
                    </div>
                    <p style={{ margin: '0.35rem 0', fontSize: '0.88rem' }}>{item.summary}</p>
                    {item.redactionsApplied?.length > 0 && (
                      <p className="scfe-meta-line">
                        Auto-redacted patterns: {item.redactionsApplied.join(', ')}
                      </p>
                    )}
                    {item.reviewNote && (
                      <p className="scfe-meta-line">
                        <strong>Review note:</strong> {item.reviewNote}
                      </p>
                    )}
                    {canTriage && (
                      <div className="scfe-action-row" style={{ marginTop: '0.5rem' }}>
                        {['under_review', 'needs_evidence', 'verified_for_draft', 'rejected'].map(
                          (nextStatus) => {
                            const allowed =
                              canTransitionCorrectionStatus(item.status, nextStatus) &&
                              (nextStatus !== 'verified_for_draft' || canVerify);
                            return (
                              <button
                                key={nextStatus}
                                type="button"
                                className="scfe-btn"
                                disabled={!allowed}
                                onClick={() => handleTransitionCorrection(item.id, nextStatus)}
                              >
                                Mark {nextStatus.replace(/_/g, ' ')}
                              </button>
                            );
                          }
                        )}
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </div>

          {canViewAudit && (
            <div className="scfe-card">
              <h2 style={{ margin: '0 0 0.5rem', fontSize: '1.05rem' }}>
                Editorial Audit Log ({state.auditLog.length})
              </h2>
              <ul className="scfe-doc-list">
                {state.auditLog.map((entry) => (
                  <li key={entry.id} className="scfe-doc-item">
                    <strong>{entry.action}</strong> ({entry.role}) on <code>{entry.targetId}</code> —{' '}
                    {entry.detail}
                    <div className="scfe-meta-line">{entry.timestamp}</div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {/* TAB 5: INGESTION & SOURCE HEALTH */}
      {activeTab === 'ingestion' && (
        <section
          role="tabpanel"
          id="scfe-panel-ingestion"
          aria-labelledby="scfe-tab-ingestion"
        >
          <div className="scfe-card" style={{ marginBottom: '1rem' }}>
            <h2 style={{ margin: '0 0 0.5rem', fontSize: '1.08rem' }}>
              Validated Batch Ingestion &amp; Schema Migration Sandbox
            </h2>
            <p className="scfe-meta-line" style={{ marginBottom: '0.65rem' }}>
              Validates required fields across all 6 entities, HTTPS <code>.gov.in</code>/<code>.nic.in</code>{' '}
              sources, date order, semantic versions, deduplication fingerprints, PII/rating rejection, and
              legacy v0.9.0 → v{SCHEMA_VERSION} migration. Pre-loaded with a v0.9.0 corrigendum sample.
            </p>
            {!canIngest && (
              <p className="scfe-status-msg">
                Switch Role Preview to <strong>Editor</strong> or <strong>Maintainer</strong> to execute ingestion batches.
              </p>
            )}
            <div className="scfe-field" style={{ marginTop: '0.65rem' }}>
              <label htmlFor="scfe-ingestion-json">Candidate JSON record(s)</label>
              <textarea
                id="scfe-ingestion-json"
                className="scfe-textarea"
                rows={12}
                value={ingestionInput}
                onChange={(e) => setIngestionInput(e.target.value)}
              />
            </div>
            <div className="scfe-action-row" style={{ marginTop: '0.65rem' }}>
              <button
                type="button"
                className="scfe-btn scfe-btn-primary"
                disabled={!canIngest}
                onClick={handleRunIngestion}
              >
                Validate &amp; ingest batch
              </button>
            </div>
            {ingestionError && (
              <div className="scfe-conflict-box" role="alert">
                {ingestionError}
              </div>
            )}
            {ingestionReport && (
              <div className="scfe-status-msg" role="status">
                <strong>Ingestion report:</strong> Accepted {ingestionReport.acceptedCount}, Rejected{' '}
                {ingestionReport.rejectedCount}, Duplicates {ingestionReport.duplicateCount}, Superseded{' '}
                {ingestionReport.supersededCount}, Migrated {ingestionReport.migratedCount}.
                {ingestionReport.rejected.length > 0 && (
                  <pre className="scfe-pre">{JSON.stringify(ingestionReport.rejected, null, 2)}</pre>
                )}
              </div>
            )}
          </div>

          <div className="scfe-card">
            <h2 style={{ margin: '0 0 0.5rem', fontSize: '1.05rem' }}>Source Health Breakdown</h2>
            <ul className="scfe-list-spaced">
              <li>Healthy (reviewed ≤120 days): {derived.healthCounts[HEALTH_STATUSES.HEALTHY]}</li>
              <li>Review Due Soon (121–180 days or date anomaly): {derived.healthCounts[HEALTH_STATUSES.REVIEW_DUE_SOON]}</li>
              <li>Stale (&gt;180 days): {derived.healthCounts[HEALTH_STATUSES.STALE]}</li>
              <li>Conflicting Records: {derived.healthCounts[HEALTH_STATUSES.CONFLICTING]}</li>
              <li>Source Unavailable / Withdrawn: {derived.healthCounts[HEALTH_STATUSES.UNAVAILABLE]}</li>
              <li>Missing Provenance: {derived.healthCounts[HEALTH_STATUSES.MISSING_PROVENANCE]}</li>
            </ul>
          </div>
        </section>
      )}

      {/* TAB 6: GOVERNANCE & LIMITATIONS */}
      {activeTab === 'governance' && (
        <section
          role="tabpanel"
          id="scfe-panel-governance"
          aria-labelledby="scfe-tab-governance"
        >
          <div className="scfe-facility-list">
            <div className="scfe-card">
              <h2 style={{ margin: 0, fontSize: '1.05rem' }}>Update Frequency</h2>
              <ul className="scfe-list-spaced">
                {GOVERNANCE_METADATA.updateFrequency.map((row) => (
                  <li key={row.stream}>
                    <strong>{row.stream}:</strong> {row.cadence}
                  </li>
                ))}
              </ul>
            </div>

            <div className="scfe-card">
              <h2 style={{ margin: 0, fontSize: '1.05rem' }}>Source Limitations</h2>
              <ul className="scfe-list-spaced">
                {GOVERNANCE_METADATA.sourceLimitations.map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
            </div>

            <div className="scfe-card">
              <h2 style={{ margin: 0, fontSize: '1.05rem' }}>Out of Scope</h2>
              <ul className="scfe-list-spaced">
                {GOVERNANCE_METADATA.outOfScope.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>

            <div className="scfe-card">
              <h2 style={{ margin: 0, fontSize: '1.05rem' }}>Maintenance Ownership</h2>
              <ul className="scfe-list-spaced">
                <li>
                  <strong>Primary Maintainers:</strong> {GOVERNANCE_METADATA.ownership.primaryMaintainers}
                </li>
                <li>
                  <strong>Editorial Review Role:</strong> {GOVERNANCE_METADATA.ownership.editorialReviewRole}
                </li>
                <li>
                  <strong>Schema Steward:</strong> {GOVERNANCE_METADATA.ownership.schemaSteward}
                </li>
                <li>
                  <strong>Escalation Channel:</strong> {GOVERNANCE_METADATA.ownership.escalationChannel}
                </li>
                <li>
                  <strong>Audit Cadence:</strong> {GOVERNANCE_METADATA.ownership.auditCadence}
                </li>
              </ul>
            </div>
          </div>
        </section>
      )}
    </main>
  );
}
