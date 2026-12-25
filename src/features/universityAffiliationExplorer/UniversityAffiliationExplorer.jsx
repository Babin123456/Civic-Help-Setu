import { useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_REFERENCE_DATE,
  INITIAL_AUDIT_LOG,
  INITIAL_CORRECTION_SUBMISSIONS,
  SAMPLE_INGESTION_CANDIDATES,
  getInitialCatalogRecords,
} from './catalog.js';
import {
  EXPORT_CSV_COLUMNS,
  buildCrossSourceTimeline,
  buildEnrichedProjects,
  buildExportRows,
  computeSummaryMetrics,
  extractFilterOptions,
  filterEnrichedProjects,
  formatReferenceCitation,
} from './explorerEngine.js';
import {
  CORRECTION_STATUSES,
  CORRECTION_TRANSITIONS,
  createCorrectionSubmission,
  ingestBatch,
  transitionCorrectionStatus,
} from './ingestion.js';
import {
  PERMISSIONS,
  ROLES,
  ROLE_LABELS,
  buildSafeCsvExport,
  buildSafeJsonExport,
  hasPermission,
  redactSensitiveText,
} from './privacy.js';
import { CURRENT_SCHEMA_VERSION, DATA_LAYERS, ENTITY_TYPES } from './schemas.js';
import { clearPersistedState, loadPersistedState, savePersistedState } from './storage.js';
import './explorer.css';

const HEALTH_LABELS = Object.freeze({
  healthy: 'HEALTHY',
  review_due_soon: 'REVIEW DUE SOON',
  stale: 'STALE',
  unavailable: 'UNAVAILABLE',
  conflicting: 'CONFLICTING',
  missing_provenance: 'MISSING PROVENANCE',
});

const LAYER_LABELS = Object.freeze({
  official: 'OFFICIAL',
  derived: 'DERIVED',
  public_submission: 'PUBLIC SUBMISSION',
});

const TABS = Object.freeze([
  { id: 'programs', label: 'Programs & Status' },
  { id: 'timeline', label: 'Cross-Source Timeline' },
  { id: 'governance', label: 'Data Layers & Governance' },
  { id: 'corrections', label: 'Corrections & Review Queue' },
  { id: 'ingestion', label: 'Ingestion & Exports' },
]);

function createDefaultState() {
  return {
    records: getInitialCatalogRecords(),
    corrections: INITIAL_CORRECTION_SUBMISSIONS,
    auditLog: INITIAL_AUDIT_LOG,
  };
}

function downloadTextFile(filename, content, mimeType) {
  if (typeof window === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') {
    return;
  }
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

export default function UniversityAffiliationExplorer() {
  const [store, setStore] = useState(() => loadPersistedState(createDefaultState()));
  const [activeTab, setActiveTab] = useState('programs');
  const [role, setRole] = useState(ROLES.PUBLIC_VIEWER);

  // Filters
  const [query, setQuery] = useState('');
  const [stateFilter, setStateFilter] = useState('all');
  const [authorityFilter, setAuthorityFilter] = useState('all');
  const [regulatorFilter, setRegulatorFilter] = useState('all');
  const [healthFilter, setHealthFilter] = useState('all');
  const [stageFilter, setStageFilter] = useState('all');
  const [includeArchivedTimeline, setIncludeArchivedTimeline] = useState(true);
  const [includeCorrectionsTimeline, setIncludeCorrectionsTimeline] = useState(false);

  const [selectedProjectId, setSelectedProjectId] = useState('proj-sppu-bpharm-01');
  const [announcement, setAnnouncement] = useState('');

  // Correction submission form state
  const [corProjectId, setCorProjectId] = useState('proj-ou-bed-03');
  const [corCategory, setCorCategory] = useState('missing_renewal_order');
  const [corSummary, setCorSummary] = useState('');
  const [corOrderRef, setCorOrderRef] = useState('');
  const [corEvidenceUrl, setCorEvidenceUrl] = useState('');
  const [corFeedback, setCorFeedback] = useState(null);
  const [reviewNotesById, setReviewNotesById] = useState({});

  // Ingestion & Export state
  const [lastIngestionReport, setLastIngestionReport] = useState(null);
  const [includeSubmissionsInExport, setIncludeSubmissionsInExport] = useState(false);
  const [exportPreview, setExportPreview] = useState('');

  useEffect(() => {
    savePersistedState(store);
  }, [store]);

  const enrichedProjects = useMemo(
    () =>
      buildEnrichedProjects({
        records: store.records,
        corrections: store.corrections,
        referenceDate: DEFAULT_REFERENCE_DATE,
      }),
    [store.records, store.corrections]
  );

  const filterOptions = useMemo(() => extractFilterOptions(enrichedProjects), [enrichedProjects]);

  const filteredProjects = useMemo(
    () =>
      filterEnrichedProjects(enrichedProjects, {
        query,
        state: stateFilter,
        authorityId: authorityFilter,
        regulatorFilter,
        healthStatus: healthFilter,
        affiliationStage: stageFilter,
      }),
    [enrichedProjects, query, stateFilter, authorityFilter, regulatorFilter, healthFilter, stageFilter]
  );

  const metrics = useMemo(
    () => computeSummaryMetrics(enrichedProjects, store.corrections),
    [enrichedProjects, store.corrections]
  );

  const selectedEntry = useMemo(
    () =>
      enrichedProjects.find((e) => e.project.id === selectedProjectId) ||
      filteredProjects[0] ||
      enrichedProjects[0] ||
      null,
    [enrichedProjects, filteredProjects, selectedProjectId]
  );

  const timelineEvents = useMemo(
    () =>
      buildCrossSourceTimeline(filteredProjects, {
        includeArchived: includeArchivedTimeline,
        includeCorrections: includeCorrectionsTimeline,
      }),
    [filteredProjects, includeArchivedTimeline, includeCorrectionsTimeline]
  );

  const redactionPreview = useMemo(() => redactSensitiveText(corSummary), [corSummary]);

  const canViewQueue = hasPermission(role, PERMISSIONS.VIEW_CORRECTION_QUEUE);
  const canTriage = hasPermission(role, PERMISSIONS.TRIAGE_CORRECTION);
  const canVerify = hasPermission(role, PERMISSIONS.VERIFY_CORRECTION);
  const canViewAudit = hasPermission(role, PERMISSIONS.VIEW_AUDIT_LOG);
  const canIngest = hasPermission(role, PERMISSIONS.RUN_INGESTION_BATCH);
  const canExportSubmissions = hasPermission(role, PERMISSIONS.EXPORT_WITH_SUBMISSIONS);

  function handleResetFilters() {
    setQuery('');
    setStateFilter('all');
    setAuthorityFilter('all');
    setRegulatorFilter('all');
    setHealthFilter('all');
    setStageFilter('all');
    setAnnouncement('All filters cleared.');
  }

  function handleCopyCitation(entry) {
    const citation = formatReferenceCitation(entry);
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(citation).catch(() => {});
    }
    setAnnouncement(`Copied provenance citation for ${entry.project.id}.`);
  }

  function handleCorrectionSubmit(event) {
    event.preventDefault();
    const result = createCorrectionSubmission({
      projectId: corProjectId,
      category: corCategory,
      summary: corSummary,
      orderReference: corOrderRef,
      evidenceUrl: corEvidenceUrl,
      actorRole: role,
      existingSubmissions: store.corrections,
    });

    if (!result.ok) {
      setCorFeedback({ type: 'error', messages: result.errors });
      setAnnouncement('Correction submission failed validation.');
      return;
    }

    setStore((prev) => ({
      ...prev,
      corrections: [result.submission, ...prev.corrections],
    }));
    setCorSummary('');
    setCorOrderRef('');
    setCorEvidenceUrl('');
    setCorFeedback({
      type: 'success',
      messages: [
        `Queued public correction ${result.submission.id} for editorial review. Official records were NOT modified.`,
        result.submission.redactionsApplied.length > 0
          ? `Privacy redaction applied: ${result.submission.redactionsApplied.join(', ')}.`
          : 'No sensitive PII patterns detected in submission text.',
      ],
    });
    setAnnouncement(`Correction ${result.submission.id} submitted to queue.`);
  }

  function handleQueueTransition(submissionId, nextStatus) {
    try {
      const result = transitionCorrectionStatus({
        submissions: store.corrections,
        auditLog: store.auditLog,
        submissionId,
        nextStatus,
        reviewNote: reviewNotesById[submissionId] || '',
        actorRole: role,
      });
      setStore((prev) => ({
        ...prev,
        corrections: result.submissions,
        auditLog: result.auditLog,
      }));
      setReviewNotesById((prev) => ({ ...prev, [submissionId]: '' }));
      setAnnouncement(`Submission ${submissionId} moved to ${nextStatus}.`);
    } catch (err) {
      setCorFeedback({ type: 'error', messages: [err.message] });
    }
  }

  function handleRunSampleIngestion() {
    try {
      const report = ingestBatch({
        incomingRecords: SAMPLE_INGESTION_CANDIDATES,
        existingRecords: store.records,
        actorRole: role,
      });
      setStore((prev) => ({
        ...prev,
        records: report.records,
      }));
      setLastIngestionReport(report);
      setAnnouncement(
        `Ingestion complete: ${report.summary.acceptedCount} accepted, ${report.summary.supersededCount} superseded, ${report.summary.duplicateCount} duplicates, ${report.summary.rejectedCount} rejected.`
      );
    } catch (err) {
      setLastIngestionReport({ error: err.message });
    }
  }

  function handleExportJson() {
    try {
      const allowSubs = includeSubmissionsInExport && canExportSubmissions;
      const combined = allowSubs ? [...store.records, ...store.corrections] : store.records;
      const payload = buildSafeJsonExport({
        records: combined,
        role,
        includePublicSubmissions: allowSubs,
      });
      const text = JSON.stringify(payload, null, 2);
      setExportPreview(text);
      downloadTextFile('university-affiliation-references.json', text, 'application/json');
      setAnnouncement(`Exported JSON references (${payload.recordCount} records).`);
    } catch (err) {
      setExportPreview(`Export blocked: ${err.message}`);
    }
  }

  function handleExportCsv() {
    try {
      const allowSubs = includeSubmissionsInExport && canExportSubmissions;
      const rows = buildExportRows(filteredProjects, store.corrections);
      const csv = buildSafeCsvExport({
        rows,
        columns: EXPORT_CSV_COLUMNS,
        role,
        includePublicSubmissions: allowSubs,
      });
      setExportPreview(csv);
      downloadTextFile('university-affiliation-references.csv', csv, 'text/csv');
      setAnnouncement('Exported formula-safe CSV references.');
    } catch (err) {
      setExportPreview(`Export blocked: ${err.message}`);
    }
  }

  function handleResetLocalSandbox() {
    clearPersistedState();
    setStore(createDefaultState());
    setLastIngestionReport(null);
    setExportPreview('');
    setCorFeedback(null);
    setAnnouncement('Local preview sandbox reset to illustrative seed catalog.');
  }

  return (
    <div className="uae-root">
      <div className="uae-container">
        <header className="uae-header">
          <div className="uae-header-top">
            <div>
              <h1 className="uae-title">
                State Public University Affiliation Renewal &amp; Course Approval History Explorer
              </h1>
              <p className="uae-subtitle">
                Versioned public-record index linking state university affiliation orders, statutory
                regulator approvals where applicable, renewal periods, and official correction
                notices. Illustrative schema v{CURRENT_SCHEMA_VERSION} catalog evaluated as of{' '}
                {DEFAULT_REFERENCE_DATE}.
              </p>
            </div>
            <div className="uae-role-box">
              <label htmlFor="uae-role-select">Editorial Permission Preview Role</label>
              <select
                id="uae-role-select"
                className="uae-select"
                value={role}
                onChange={(e) => {
                  const nextRole = e.target.value;
                  setRole(nextRole);
                  if (!hasPermission(nextRole, PERMISSIONS.EXPORT_WITH_SUBMISSIONS)) {
                    setIncludeSubmissionsInExport(false);
                  }
                  setAnnouncement(`Preview role switched to ${ROLE_LABELS[nextRole] || nextRole}.`);
                }}
              >
                {Object.entries(ROLE_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
              <p className="uae-role-note">
                Client-side boundary preview only; production enforces server-verified identity claims.
              </p>
            </div>
          </div>

          <div className="uae-banner" role="note">
            <strong>Non-accreditation notice:</strong> This tool does <strong>not</strong> accredit
            institutions, certify compliance, issue legal decisions, or initiate government
            transactions. University affiliation, statutory regulator approval, and official
            correction notices are tracked separately. Always confirm live status on the issuing
            authority&apos;s official portal.
          </div>

          <div aria-live="polite" className="uae-muted" style={{ marginTop: '0.45rem' }}>
            {announcement || `Showing ${filteredProjects.length} of ${metrics.totalPrograms} institution-course records.`}
          </div>
        </header>

        <section aria-label="Factual catalog summary counts" className="uae-kpi-grid">
          <div className="uae-kpi-card">
            <span className="uae-kpi-label">Programs Indexed</span>
            <span className="uae-kpi-value">{metrics.totalPrograms}</span>
          </div>
          <div className="uae-kpi-card">
            <span className="uae-kpi-label">Official Orders</span>
            <span className="uae-kpi-value">{metrics.totalDocuments}</span>
          </div>
          <div className="uae-kpi-card">
            <span className="uae-kpi-label">Archived Versions</span>
            <span className="uae-kpi-value">{metrics.archivedVersionCount}</span>
          </div>
          <div className="uae-kpi-card">
            <span className="uae-kpi-label">Healthy</span>
            <span className="uae-kpi-value">{metrics.byHealth.healthy}</span>
          </div>
          <div className="uae-kpi-card">
            <span className="uae-kpi-label">Conflicting</span>
            <span className="uae-kpi-value">{metrics.byHealth.conflicting}</span>
          </div>
          <div className="uae-kpi-card">
            <span className="uae-kpi-label">Stale</span>
            <span className="uae-kpi-value">{metrics.byHealth.stale}</span>
          </div>
          <div className="uae-kpi-card">
            <span className="uae-kpi-label">Unavailable</span>
            <span className="uae-kpi-value">{metrics.byHealth.unavailable}</span>
          </div>
          <div className="uae-kpi-card">
            <span className="uae-kpi-label">Open Corrections</span>
            <span className="uae-kpi-value">{metrics.openCorrections}</span>
          </div>
        </section>

        <nav className="uae-tabs" role="tablist" aria-label="Explorer views">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`uae-tab-${tab.id}`}
              aria-selected={activeTab === tab.id}
              aria-controls={`uae-panel-${tab.id}`}
              className="uae-tab"
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        {activeTab === 'programs' && (
          <section
            id="uae-panel-programs"
            role="tabpanel"
            aria-labelledby="uae-tab-programs"
            className="uae-panel"
          >
            <div className="uae-filter-grid">
              <div className="uae-field">
                <label htmlFor="uae-search">Search college, course, order #, university</label>
                <input
                  id="uae-search"
                  type="search"
                  className="uae-input"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="e.g., B.Pharm, VTU, CORR-77, Pune"
                />
              </div>
              <div className="uae-field">
                <label htmlFor="uae-state">State</label>
                <select
                  id="uae-state"
                  className="uae-select"
                  value={stateFilter}
                  onChange={(e) => setStateFilter(e.target.value)}
                >
                  <option value="all">All states</option>
                  {filterOptions.states.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
              <div className="uae-field">
                <label htmlFor="uae-authority">University / Regulator</label>
                <select
                  id="uae-authority"
                  className="uae-select"
                  value={authorityFilter}
                  onChange={(e) => setAuthorityFilter(e.target.value)}
                >
                  <option value="all">All authorities</option>
                  {filterOptions.authorities.map((auth) => (
                    <option key={auth.id} value={auth.id}>
                      {auth.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="uae-field">
                <label htmlFor="uae-regulator">Regulator Applicability</label>
                <select
                  id="uae-regulator"
                  className="uae-select"
                  value={regulatorFilter}
                  onChange={(e) => setRegulatorFilter(e.target.value)}
                >
                  <option value="all">All programs</option>
                  <option value="required">Dual-authority (regulator applies)</option>
                  <option value="not_applicable">University-only (regulator N/A)</option>
                </select>
              </div>
              <div className="uae-field">
                <label htmlFor="uae-health">Source Health</label>
                <select
                  id="uae-health"
                  className="uae-select"
                  value={healthFilter}
                  onChange={(e) => setHealthFilter(e.target.value)}
                >
                  <option value="all">All health statuses</option>
                  {Object.entries(HEALTH_LABELS).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="uae-field">
                <label htmlFor="uae-stage">Affiliation Stage</label>
                <select
                  id="uae-stage"
                  className="uae-select"
                  value={stageFilter}
                  onChange={(e) => setStageFilter(e.target.value)}
                >
                  <option value="all">All stages</option>
                  {filterOptions.stages.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
              <div className="uae-field">
                <button type="button" className="uae-btn" onClick={handleResetFilters}>
                  Reset Filters
                </button>
              </div>
            </div>

            <div className="uae-table-wrap">
              <table className="uae-table">
                <caption>
                  Institution–course affiliation and regulator approval records ({filteredProjects.length})
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Institution &amp; Course</th>
                    <th scope="col">Issuing Authority</th>
                    <th scope="col">Affiliation Stage</th>
                    <th scope="col">Regulator Stage</th>
                    <th scope="col">Effective Period</th>
                    <th scope="col">Version &amp; Review</th>
                    <th scope="col">Source Health</th>
                    <th scope="col">Inspect</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredProjects.length === 0 ? (
                    <tr>
                      <td colSpan={8}>No records match the current search or filter criteria.</td>
                    </tr>
                  ) : (
                    filteredProjects.map((entry) => {
                      const { project, authority, regulator, location, health, archivedHistory } = entry;
                      const isSelected = selectedEntry?.project.id === project.id;
                      return (
                        <tr key={project.id} className={isSelected ? 'uae-row-selected' : ''}>
                          <th scope="row">
                            <div>{location?.institutionName || project.title}</div>
                            <div className="uae-muted">
                              {project.courseName} · {location?.publicCode || project.id}
                            </div>
                          </th>
                          <td>
                            <div>{authority?.shortName || project.authorityId}</div>
                            <div className="uae-muted">
                              {regulator ? `Regulator: ${regulator.shortName}` : 'Regulator: N/A'}
                            </div>
                          </td>
                          <td>
                            <span className="uae-badge uae-badge-layer-official">
                              {project.affiliationStage}
                            </span>
                          </td>
                          <td>{project.regulatorApprovalStage.replace(/_/g, ' ')}</td>
                          <td>
                            <div>
                              {project.effectiveFrom} → {project.effectiveUntil}
                            </div>
                            <div className="uae-muted">Renewal due: {project.renewalDueDate}</div>
                          </td>
                          <td>
                            <div>v{project.provenance.documentVersion}</div>
                            <div className="uae-muted">
                              Reviewed: {project.provenance.reviewedAt}
                              {archivedHistory.length > 0 ? ` · ${archivedHistory.length} prior` : ''}
                            </div>
                          </td>
                          <td>
                            <span className={`uae-badge uae-badge-${health.status}`}>
                              {HEALTH_LABELS[health.status] || health.status}
                            </span>
                          </td>
                          <td>
                            <button
                              type="button"
                              className="uae-btn uae-btn-sm"
                              aria-pressed={isSelected}
                              onClick={() => setSelectedProjectId(project.id)}
                            >
                              {isSelected ? 'Viewing' : 'Details'}
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {selectedEntry && (
              <article className="uae-detail-card" aria-label="Selected record provenance and history">
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '0.75rem' }}>
                  <div>
                    <h2 style={{ margin: '0 0 0.2rem', fontSize: '1.15rem' }}>
                      {selectedEntry.project.title}
                    </h2>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                      <span className="uae-badge uae-badge-layer-official">
                        {LAYER_LABELS[selectedEntry.project.dataLayer]}
                      </span>
                      <span className={`uae-badge uae-badge-${selectedEntry.health.status}`}>
                        {HEALTH_LABELS[selectedEntry.health.status]}
                      </span>
                      {selectedEntry.derivedStatus && (
                        <span className="uae-badge uae-badge-layer-derived">
                          DERIVED STATUS (not an official finding)
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="uae-btn"
                    onClick={() => handleCopyCitation(selectedEntry)}
                  >
                    Copy Reference Citation
                  </button>
                </div>

                {selectedEntry.health.conflicts.length > 0 && (
                  <div className="uae-conflict-box" role="alert">
                    <strong>Active Official Source Conflict (not auto-resolved):</strong>
                    <ul style={{ margin: '0.35rem 0 0', paddingLeft: '1.2rem' }}>
                      {selectedEntry.health.conflicts.map((conflict) => (
                        <li key={conflict.field}>
                          <strong>{conflict.field}:</strong> {conflict.summary}{' '}
                          {conflict.values
                            .map(
                              (v) =>
                                `${v.value} [${v.sources.map((s) => `${s.orderNumber} v${s.version}`).join(', ')}]`
                            )
                            .join(' vs. ')}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="uae-detail-grid">
                  <div className="uae-meta-box">
                    <span className="uae-meta-label">Issuing University</span>
                    <div>{selectedEntry.authority?.name}</div>
                    <a
                      href={selectedEntry.authority?.verificationUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Verify on official portal
                    </a>
                  </div>
                  <div className="uae-meta-box">
                    <span className="uae-meta-label">Statutory Regulator</span>
                    <div>
                      {selectedEntry.regulator
                        ? selectedEntry.regulator.name
                        : 'Not applicable for this program'}
                    </div>
                    {selectedEntry.regulator && (
                      <a
                        href={selectedEntry.regulator.verificationUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Verify regulator status
                      </a>
                    )}
                  </div>
                  <div className="uae-meta-box">
                    <span className="uae-meta-label">Effective Period &amp; Intake</span>
                    <div>
                      {selectedEntry.project.effectiveFrom} to {selectedEntry.project.effectiveUntil}
                    </div>
                    <div className="uae-muted">
                      Reported intake: {selectedEntry.project.intakeApproved ?? 'N/A'} · Renewal due:{' '}
                      {selectedEntry.project.renewalDueDate}
                    </div>
                  </div>
                  <div className="uae-meta-box">
                    <span className="uae-meta-label">Provenance &amp; Freshness</span>
                    <div>
                      Version: v{selectedEntry.project.provenance.documentVersion} · Published:{' '}
                      {selectedEntry.project.provenance.publishedAt}
                    </div>
                    <div className="uae-muted">
                      Retrieved: {selectedEntry.project.provenance.retrievedAt} · Reviewed:{' '}
                      {selectedEntry.project.provenance.reviewedAt}
                    </div>
                  </div>
                </div>

                {selectedEntry.derivedStatus && (
                  <p className="uae-muted" style={{ margin: '0.4rem 0 0.85rem' }}>
                    <strong>Derived availability basis (isOfficialFinding: false):</strong>{' '}
                    {selectedEntry.derivedStatus.availabilityBasis}
                  </p>
                )}

                <h3 style={{ fontSize: '0.98rem', margin: '0.75rem 0 0.4rem' }}>
                  Linked Official Orders &amp; Notices ({selectedEntry.documents.length})
                </h3>
                <div className="uae-table-wrap">
                  <table className="uae-table">
                    <caption>Supporting official orders, regulator EoAs, and correction notices</caption>
                    <thead>
                      <tr>
                        <th scope="col">Order #</th>
                        <th scope="col">Type</th>
                        <th scope="col">Title &amp; Summary</th>
                        <th scope="col">Effective</th>
                        <th scope="col">Reported Intake</th>
                        <th scope="col">Version / Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedEntry.documents.map((doc) => (
                        <tr key={doc.id}>
                          <th scope="row">{doc.orderNumber}</th>
                          <td>{doc.documentType.replace(/_/g, ' ')}</td>
                          <td>
                            <div>
                              <a
                                href={doc.provenance.sourceUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                {doc.title}
                              </a>
                            </div>
                            <div className="uae-muted">{doc.summary}</div>
                          </td>
                          <td>
                            {doc.effectiveFrom} → {doc.effectiveUntil}
                          </td>
                          <td>{doc.reportedIntake ?? 'N/A'}</td>
                          <td>
                            v{doc.provenance.documentVersion} ({doc.provenance.retrievalStatus})
                            <div className="uae-muted">Reviewed: {doc.provenance.reviewedAt}</div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <h3 style={{ fontSize: '0.98rem', margin: '1rem 0 0.4rem' }}>
                  Historical Archived Revisions ({selectedEntry.archivedHistory.length})
                </h3>
                {selectedEntry.archivedHistory.length === 0 ? (
                  <p className="uae-muted">
                    No prior archived versions stored for this institution-course series yet.
                  </p>
                ) : (
                  <>
                    <ul style={{ margin: '0 0 0.65rem', paddingLeft: '1.2rem', fontSize: '0.85rem' }}>
                      {selectedEntry.archivedHistory.map((arch) => (
                        <li key={arch.id}>
                          <strong>v{arch.provenance.documentVersion}</strong> ({arch.academicYear}) —
                          Affiliation: <code>{arch.affiliationStage}</code>, Regulator:{' '}
                          <code>{arch.regulatorApprovalStage}</code>, Intake:{' '}
                          <code>{arch.intakeApproved ?? 'N/A'}</code>, Effective:{' '}
                          {arch.effectiveFrom} → {arch.effectiveUntil} (superseded by{' '}
                          <code>{arch.provenance.supersededBy}</code>)
                        </li>
                      ))}
                    </ul>
                    {selectedEntry.latestVersionDiff && selectedEntry.latestVersionDiff.changeCount > 0 && (
                      <div>
                        <div className="uae-muted">
                          <strong>
                            Field-level diff (v{selectedEntry.latestVersionDiff.previousVersion} → v
                            {selectedEntry.latestVersionDiff.currentVersion}):
                          </strong>{' '}
                          {selectedEntry.latestVersionDiff.changeCount} fields updated
                        </div>
                        <table className="uae-diff-table">
                          <thead>
                            <tr>
                              <th scope="col">Field</th>
                              <th scope="col">Previous</th>
                              <th scope="col">Current</th>
                            </tr>
                          </thead>
                          <tbody>
                            {selectedEntry.latestVersionDiff.changes.map((chg) => (
                              <tr key={chg.field}>
                                <td>
                                  <code>{chg.field}</code>
                                </td>
                                <td>{String(chg.before ?? 'null')}</td>
                                <td>{String(chg.after ?? 'null')}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </>
                )}
              </article>
            )}
          </section>
        )}

        {activeTab === 'timeline' && (
          <section
            id="uae-panel-timeline"
            role="tabpanel"
            aria-labelledby="uae-tab-timeline"
            className="uae-panel"
          >
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', marginBottom: '0.9rem' }}>
              <label style={{ fontSize: '0.86rem' }}>
                <input
                  type="checkbox"
                  checked={includeArchivedTimeline}
                  onChange={(e) => setIncludeArchivedTimeline(e.target.checked)}
                />{' '}
                Include historical archived versions
              </label>
              <label style={{ fontSize: '0.86rem' }}>
                <input
                  type="checkbox"
                  checked={includeCorrectionsTimeline}
                  onChange={(e) => setIncludeCorrectionsTimeline(e.target.checked)}
                />{' '}
                Overlay queued public submissions (unverified layer)
              </label>
            </div>

            <ul className="uae-timeline-list">
              {timelineEvents.map((ev) => {
                const extraClass =
                  ev.dataLayer === DATA_LAYERS.PUBLIC_SUBMISSION
                    ? 'is-submission'
                    : ev.retrievalStatus === 'archived'
                    ? 'is-archived'
                    : '';
                return (
                  <li key={ev.id} className={`uae-timeline-item ${extraClass}`}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '0.4rem' }}>
                      <strong>
                        {ev.date} — {ev.title}
                      </strong>
                      <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                        <span className={`uae-badge uae-badge-layer-${ev.dataLayer}`}>
                          {LAYER_LABELS[ev.dataLayer]}
                        </span>
                        <span className="uae-badge uae-badge-unavailable">
                          {ev.retrievalStatus}
                        </span>
                      </div>
                    </div>
                    <div className="uae-muted" style={{ marginTop: '0.2rem' }}>
                      {ev.projectTitle} · Ref: <code>{ev.orderNumber}</code> · Version:{' '}
                      <code>{ev.documentVersion}</code> · Effective: {ev.effectivePeriod} ·
                      Reviewed: {ev.reviewedAt}
                    </div>
                    <p style={{ margin: '0.35rem 0 0', fontSize: '0.86rem' }}>{ev.summary}</p>
                    {ev.sourceUrl && (
                      <div style={{ marginTop: '0.25rem', fontSize: '0.82rem' }}>
                        Source:{' '}
                        <a href={ev.sourceUrl} target="_blank" rel="noopener noreferrer">
                          {ev.sourceName}
                        </a>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {activeTab === 'governance' && (
          <section
            id="uae-panel-governance"
            role="tabpanel"
            aria-labelledby="uae-tab-governance"
            className="uae-panel"
          >
            <h2 style={{ marginTop: 0, fontSize: '1.15rem' }}>
              Strict Separation of Official, Derived, and Public Submission Layers
            </h2>
            <div className="uae-three-col">
              <div className="uae-card">
                <span className="uae-badge uae-badge-layer-official">OFFICIAL</span>
                <h3 style={{ fontSize: '0.98rem', margin: '0.5rem 0 0.3rem' }}>
                  Official Source Layer
                </h3>
                <p className="uae-muted">
                  Published state university affiliation orders, continuation circulars, statutory
                  regulator EoAs, and official corrigenda citing HTTPS .gov.in, .nic.in, .ac.in,
                  .edu.in, or verified regulator hosts with publication, retrieval, review dates,
                  and semantic document versions.
                </p>
              </div>
              <div className="uae-card">
                <span className="uae-badge uae-badge-layer-derived">DERIVED</span>
                <h3 style={{ fontSize: '0.98rem', margin: '0.5rem 0 0.3rem' }}>
                  Derived Information Layer
                </h3>
                <p className="uae-muted">
                  Cross-source conflict alerts, source-health checks, chronological timelines,
                  field-level version diffs, factual counts, and linked status summaries. Always
                  tagged <code>isOfficialFinding: false</code>.
                </p>
              </div>
              <div className="uae-card">
                <span className="uae-badge uae-badge-layer-public_submission">PUBLIC SUBMISSION</span>
                <h3 style={{ fontSize: '0.98rem', margin: '0.5rem 0 0.3rem' }}>
                  Public Correction Queue
                </h3>
                <p className="uae-muted">
                  Sanitized citizen/student correction notices queued for role-based editorial
                  review. Never overwrites official records directly and excluded from default
                  reference exports (<code>verifiedFinding: false</code>).
                </p>
              </div>
            </div>

            <div className="uae-two-col" style={{ marginTop: '1rem' }}>
              <div className="uae-card">
                <h3 style={{ marginTop: 0, fontSize: '0.98rem' }}>
                  Versioned Entity Schemas (v{CURRENT_SCHEMA_VERSION})
                </h3>
                <p className="uae-muted">
                  Supports forward migration from legacy <code>0.9.0</code> records, splitting
                  collapsed <code>approvalStatus</code> into distinct <code>affiliationStage</code>,{' '}
                  <code>regulatorApprovalStage</code>, and <code>correctionNoticeStage</code>.
                </p>
                <p style={{ fontSize: '0.86rem', margin: '0.4rem 0 0' }}>
                  Entities: {ENTITY_TYPES.map((t) => <code key={t} style={{ marginRight: '0.45rem' }}>{t}</code>)}
                </p>
              </div>
              <div className="uae-card">
                <h3 style={{ marginTop: 0, fontSize: '0.98rem' }}>Update Frequency</h3>
                <ul className="uae-muted" style={{ paddingLeft: '1.1rem', margin: 0 }}>
                  <li>Annual university affiliation renewals: weekly check during May–September.</li>
                  <li>Statutory regulator EoA &amp; amendments: bi-weekly reconciliation.</li>
                  <li>Corrigenda &amp; withdrawal orders: event-driven within 5 working days.</li>
                  <li>Source-health &amp; link audit: weekly automated + manual review.</li>
                  <li>Public correction queue triage: target 7 working days.</li>
                </ul>
              </div>
              <div className="uae-card">
                <h3 style={{ marginTop: 0, fontSize: '0.98rem' }}>Source Limitations</h3>
                <ul className="uae-muted" style={{ paddingLeft: '1.1rem', margin: 0 }}>
                  <li>Universities and regulators publish orders on separate portals and schedules.</li>
                  <li>University affiliation does NOT replace regulator approval or accreditation.</li>
                  <li>Illustrative seed entries demonstrate schema behavior; verify on official portals.</li>
                  <li>Unavailable notices indicate retrieval gaps, not closure or non-approval.</li>
                </ul>
              </div>
              <div className="uae-card">
                <h3 style={{ marginTop: 0, fontSize: '0.98rem' }}>Maintenance Ownership</h3>
                <ul className="uae-muted" style={{ paddingLeft: '1.1rem', margin: 0 }}>
                  <li>Primary owners: Civic-Help-Setu Higher Education Records Working Group.</li>
                  <li>Editorial review: Designated Public Record Editorial Reviewer.</li>
                  <li>Schema stewardship: Civic Data Schema Working Group.</li>
                  <li>Audit cadence: quarterly privacy, access-boundary, and schema audit.</li>
                </ul>
              </div>
            </div>
          </section>
        )}

        {activeTab === 'corrections' && (
          <section
            id="uae-panel-corrections"
            role="tabpanel"
            aria-labelledby="uae-tab-corrections"
            className="uae-panel"
          >
            <div className="uae-two-col">
              <div className="uae-card">
                <h2 style={{ marginTop: 0, fontSize: '1.08rem' }}>Submit Public Correction Notice</h2>
                <p className="uae-muted">
                  Report a missing renewal order, intake discrepancy, corrigendum, or broken
                  official link. Do not include personal contact details or student roll numbers;
                  automatic redaction runs before storage.
                </p>
                <form onSubmit={handleCorrectionSubmit}>
                  <div className="uae-field" style={{ marginBottom: '0.6rem' }}>
                    <label htmlFor="uae-cor-project">Target Institution–Course Record</label>
                    <select
                      id="uae-cor-project"
                      className="uae-select"
                      value={corProjectId}
                      onChange={(e) => setCorProjectId(e.target.value)}
                    >
                      {enrichedProjects.map((e) => (
                        <option key={e.project.id} value={e.project.id}>
                          {e.project.title} ({e.project.id})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="uae-field" style={{ marginBottom: '0.6rem' }}>
                    <label htmlFor="uae-cor-category">Correction Category</label>
                    <select
                      id="uae-cor-category"
                      className="uae-select"
                      value={corCategory}
                      onChange={(e) => setCorCategory(e.target.value)}
                    >
                      <option value="missing_renewal_order">Missing renewal order</option>
                      <option value="intake_discrepancy">Seat intake discrepancy</option>
                      <option value="corrigendum_update">Corrigendum / amendment notice</option>
                      <option value="broken_official_link">Broken official portal link</option>
                      <option value="regulator_approval_update">Regulator approval update</option>
                      <option value="historical_version_missing">Missing historical order</option>
                    </select>
                  </div>
                  <div className="uae-field" style={{ marginBottom: '0.6rem' }}>
                    <label htmlFor="uae-cor-order">Order / Circular Reference (optional)</label>
                    <input
                      id="uae-cor-order"
                      type="text"
                      className="uae-input"
                      value={corOrderRef}
                      onChange={(e) => setCorOrderRef(e.target.value)}
                      placeholder="e.g., SPPU/CA/AFF/2026/912"
                    />
                  </div>
                  <div className="uae-field" style={{ marginBottom: '0.6rem' }}>
                    <label htmlFor="uae-cor-url">Official Evidence URL (optional HTTPS)</label>
                    <input
                      id="uae-cor-url"
                      type="url"
                      className="uae-input"
                      value={corEvidenceUrl}
                      onChange={(e) => setCorEvidenceUrl(e.target.value)}
                      placeholder="https://www.unipune.ac.in/..."
                    />
                  </div>
                  <div className="uae-field" style={{ marginBottom: '0.6rem' }}>
                    <label htmlFor="uae-cor-summary">Issue Summary (auto-redacted)</label>
                    <textarea
                      id="uae-cor-summary"
                      className="uae-textarea"
                      value={corSummary}
                      onChange={(e) => setCorSummary(e.target.value)}
                      placeholder="Describe the discrepancy and cite the public circular or effective period..."
                    />
                    {redactionPreview.redactionCount > 0 && (
                      <div className="uae-error-msg" role="status">
                        {redactionPreview.redactionCount} sensitive pattern(s) will be redacted:{' '}
                        {redactionPreview.appliedRules.join(', ')}
                      </div>
                    )}
                  </div>
                  <button type="submit" className="uae-btn uae-btn-primary">
                    Queue Correction Request
                  </button>
                </form>

                {corFeedback && (
                  <div
                    className={corFeedback.type === 'error' ? 'uae-error-msg' : 'uae-status-msg'}
                    role="status"
                  >
                    {corFeedback.messages.map((msg) => (
                      <div key={msg}>{msg}</div>
                    ))}
                  </div>
                )}
              </div>

              <div className="uae-card">
                <h2 style={{ marginTop: 0, fontSize: '1.08rem' }}>
                  Editorial Correction Queue ({store.corrections.length})
                </h2>
                {!canViewQueue ? (
                  <div className="uae-status-msg">
                    Queue visibility requires <strong>Contributor</strong> role or higher. Current
                    role: <strong>{ROLE_LABELS[role]}</strong>. Switch preview role above to
                    inspect access boundaries.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
                    {store.corrections.map((cor) => {
                      const nextOptions = CORRECTION_TRANSITIONS[cor.status] || [];
                      return (
                        <div key={cor.id} className="uae-meta-box">
                          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.3rem' }}>
                            <strong>{cor.id}</strong>
                            <span className="uae-badge uae-badge-layer-public_submission">
                              {cor.status.replace(/_/g, ' ')}
                            </span>
                          </div>
                          <div className="uae-muted">
                            Target: <code>{cor.projectId}</code> · Category: {cor.category}
                            {cor.orderReference ? ` · Ref: ${cor.orderReference}` : ''}
                          </div>
                          <p style={{ margin: '0.35rem 0', fontSize: '0.84rem' }}>{cor.summary}</p>
                          {cor.reviewNotes && (
                            <div className="uae-muted">Editorial note: {cor.reviewNotes}</div>
                          )}
                          {canTriage && nextOptions.length > 0 && (
                            <div style={{ marginTop: '0.45rem' }}>
                              <input
                                type="text"
                                className="uae-input"
                                aria-label={`Review note for ${cor.id}`}
                                placeholder="Optional review note (auto-redacted)"
                                value={reviewNotesById[cor.id] || ''}
                                onChange={(e) =>
                                  setReviewNotesById((prev) => ({
                                    ...prev,
                                    [cor.id]: e.target.value,
                                  }))
                                }
                                style={{ marginBottom: '0.35rem' }}
                              />
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                                {nextOptions.map((nextStatus) => {
                                  const needsVerify =
                                    nextStatus === CORRECTION_STATUSES.VERIFIED_FOR_DRAFT;
                                  const disabled = needsVerify && !canVerify;
                                  return (
                                    <button
                                      key={nextStatus}
                                      type="button"
                                      className="uae-btn uae-btn-sm"
                                      disabled={disabled}
                                      onClick={() => handleQueueTransition(cor.id, nextStatus)}
                                    >
                                      → {nextStatus.replace(/_/g, ' ')}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                <h3 style={{ fontSize: '0.96rem', margin: '1rem 0 0.4rem' }}>
                  Editorial Audit Log
                </h3>
                {!canViewAudit ? (
                  <p className="uae-muted">
                    Audit log access requires <strong>Editorial Reviewer</strong> role or higher.
                  </p>
                ) : (
                  <ul style={{ margin: 0, paddingLeft: '1.15rem', fontSize: '0.82rem' }}>
                    {store.auditLog.map((entry) => (
                      <li key={entry.id}>
                        <code>{entry.submissionId}</code>: {entry.previousStatus} →{' '}
                        <strong>{entry.nextStatus}</strong> by {entry.actorRole} ({entry.actedAt})
                        {entry.note ? ` — ${entry.note}` : ''}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </section>
        )}

        {activeTab === 'ingestion' && (
          <section
            id="uae-panel-ingestion"
            role="tabpanel"
            aria-labelledby="uae-tab-ingestion"
            className="uae-panel"
          >
            <div className="uae-two-col">
              <div className="uae-card">
                <h2 style={{ marginTop: 0, fontSize: '1.08rem' }}>
                  Validated Ingestion &amp; Migration Batch
                </h2>
                <p className="uae-muted">
                  Runs schema validation, legacy <code>v0.9.0 → v1.0.0</code> migration, FNV-1a
                  deduplication, version superseding (preserving archived history), official host
                  validation, and forbidden PII/accreditation key checks. Requires{' '}
                  <strong>Editor</strong> or <strong>Maintainer</strong> role.
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <button
                    type="button"
                    className="uae-btn uae-btn-primary"
                    disabled={!canIngest}
                    onClick={handleRunSampleIngestion}
                  >
                    Run Sample Ingestion Batch ({SAMPLE_INGESTION_CANDIDATES.length} candidates)
                  </button>
                  <button type="button" className="uae-btn" onClick={handleResetLocalSandbox}>
                    Reset Local Sandbox
                  </button>
                </div>
                {!canIngest && (
                  <p className="uae-muted" style={{ marginTop: '0.5rem' }}>
                    Current role (<strong>{ROLE_LABELS[role]}</strong>) cannot run ingestion
                    batches. Switch preview role to <strong>Editor</strong> or{' '}
                    <strong>Maintainer</strong>.
                  </p>
                )}

                {lastIngestionReport && !lastIngestionReport.error && (
                  <div className="uae-status-msg" role="status">
                    <div>
                      <strong>Batch summary:</strong> Accepted{' '}
                      {lastIngestionReport.summary.acceptedCount}, Superseded{' '}
                      {lastIngestionReport.summary.supersededCount}, Duplicates{' '}
                      {lastIngestionReport.summary.duplicateCount}, Rejected{' '}
                      {lastIngestionReport.summary.rejectedCount}
                    </div>
                    {lastIngestionReport.rejected.map((rej) => (
                      <div key={rej.id || rej.index} style={{ marginTop: '0.3rem' }}>
                        Rejected <code>{rej.id}</code>: {rej.errors.join('; ')}
                      </div>
                    ))}
                  </div>
                )}
                {lastIngestionReport?.error && (
                  <div className="uae-error-msg">{lastIngestionReport.error}</div>
                )}
              </div>

              <div className="uae-card">
                <h2 style={{ marginTop: 0, fontSize: '1.08rem' }}>
                  Exportable Reference Datasets
                </h2>
                <p className="uae-muted">
                  Exports separate official and derived layers, strip forbidden PII/accreditation
                  keys, and neutralize CSV spreadsheet formula prefixes. Unverified public
                  submissions are excluded by default.
                </p>
                <label style={{ display: 'block', fontSize: '0.84rem', marginBottom: '0.7rem' }}>
                  <input
                    type="checkbox"
                    disabled={!canExportSubmissions}
                    checked={includeSubmissionsInExport && canExportSubmissions}
                    onChange={(e) => setIncludeSubmissionsInExport(e.target.checked)}
                  />{' '}
                  Include unverified public submissions (requires Editor/Maintainer role)
                </label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.75rem' }}>
                  <button type="button" className="uae-btn uae-btn-primary" onClick={handleExportJson}>
                    Export Safe JSON
                  </button>
                  <button type="button" className="uae-btn" onClick={handleExportCsv}>
                    Export Safe CSV
                  </button>
                </div>
                {exportPreview && (
                  <pre className="uae-code-box" aria-label="Export preview">
                    {exportPreview.slice(0, 2200)}
                  </pre>
                )}
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
