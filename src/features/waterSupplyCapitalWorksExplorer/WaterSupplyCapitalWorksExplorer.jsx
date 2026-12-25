import { useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_AS_OF,
  INITIAL_AUDIT_LOG,
  INITIAL_CORRECTION_QUEUE,
  INITIAL_RECORDS,
  SAMPLE_INGESTION_BATCH,
} from './catalog.js';
import {
  buildProjectGraph,
  buildProjectTimeline,
  filterProjectNodes,
  getFilterOptions,
} from './explorerEngine.js';
import { ingestBatch } from './ingestion.js';
import {
  ROLES,
  ROLE_LABELS,
  buildSafeExportPayload,
  canTransitionCorrection,
  createAuditEntry,
  exportRecordsToCsv,
  hasPermission,
  normalizeRole,
  sanitizeCorrectionSubmission,
} from './privacy.js';
import {
  CORRECTION_STATUS_LABELS,
  CORRECTION_TYPES,
  CORRECTION_TYPE_LABELS,
  DATA_LAYERS,
  DATA_LAYER_LABELS,
  DOCUMENT_CATEGORY_LABELS,
  HEALTH_STATUS_LABELS,
  SCHEMA_VERSION,
  STAGE_LABELS,
  diffRecordVersions,
} from './schemas.js';
import { clearExplorerState, loadExplorerState, saveExplorerState } from './storage.js';
import './explorer.css';

const DEFAULT_FILTERS = {
  query: '',
  district: 'all',
  authorityId: 'all',
  healthStatus: 'all',
  completionStage: 'all',
  commissioningStage: 'all',
  connectionStage: 'all',
  wardServiceStage: 'all',
  dataLayer: 'all',
};

function triggerDownload(filename, content, mimeType) {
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

function createFallbackState() {
  return {
    records: INITIAL_RECORDS,
    correctionQueue: INITIAL_CORRECTION_QUEUE,
    auditLog: INITIAL_AUDIT_LOG,
  };
}

function formatDate(value) {
  if (!value) return 'Not disclosed';
  return String(value).slice(0, 10);
}

function renderSafeExternalLink(url, label) {
  if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) {
    return <span>{label || 'Unavailable'}</span>;
  }
  return (
    <a href={url} target="_blank" rel="noopener noreferrer">
      {label || url}
    </a>
  );
}

export default function WaterSupplyCapitalWorksExplorer({
  initialAsOf = DEFAULT_AS_OF,
  initialRole = ROLES.PUBLIC_VIEWER,
}) {
  // SSR-safe lazy initialization: loadExplorerState falls back to in-memory
  // state when window.localStorage is unavailable.
  const [state, setState] = useState(() => loadExplorerState(createFallbackState()));
  const [activeTab, setActiveTab] = useState('explorer');
  const [role, setRole] = useState(() => normalizeRole(initialRole));
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [selectedProjectId, setSelectedProjectId] = useState(
    INITIAL_RECORDS.find((r) => r.entityType === 'project')?.id || ''
  );
  const [statusMessage, setStatusMessage] = useState('');
  const [ingestionReport, setIngestionReport] = useState(null);
  const [exportPreview, setExportPreview] = useState('');
  const [includeSubmissionsInExport, setIncludeSubmissionsInExport] = useState(false);

  const [corrForm, setCorrForm] = useState({
    targetProjectId: 'proj-wsc-001',
    targetRecordId: '',
    correctionType: 'outdated_stage',
    wardLabel: '',
    summary: '',
    details: '',
    referenceUrl: '',
  });
  const [corrErrors, setCorrErrors] = useState([]);
  const [reviewNoteById, setReviewNoteById] = useState({});

  useEffect(() => {
    saveExplorerState(state);
  }, [state]);

  const graph = useMemo(
    () => buildProjectGraph(state.records, initialAsOf),
    [state.records, initialAsOf]
  );

  const filterOptions = useMemo(() => getFilterOptions(graph), [graph]);

  const visibleNodes = useMemo(
    () => filterProjectNodes(graph.nodes, filters),
    [graph.nodes, filters]
  );

  const selectedNode = useMemo(() => {
    const found = graph.nodes.find((n) => n.project.id === selectedProjectId);
    return found || visibleNodes[0] || graph.nodes[0] || null;
  }, [graph.nodes, visibleNodes, selectedProjectId]);

  const selectedTimeline = useMemo(
    () => buildProjectTimeline(selectedNode),
    [selectedNode]
  );

  const selectedVersionDiff = useMemo(() => {
    const history = selectedNode?.project?.archivedHistory || [];
    if (history.length === 0) return null;
    return diffRecordVersions(history[history.length - 1], selectedNode.project);
  }, [selectedNode]);

  const canViewQueue = hasPermission(role, 'view_correction_queue');
  const canViewAuditLog = hasPermission(role, 'view_audit_log');
  const canRunIngestion = hasPermission(role, 'run_ingestion_batch');
  const canExportSubmissions = hasPermission(role, 'export_public_submissions');

  const handleFilterChange = (field, value) => {
    setFilters((prev) => ({ ...prev, [field]: value }));
  };

  const handleResetFilters = () => {
    setFilters(DEFAULT_FILTERS);
    setStatusMessage('Filters reset.');
  };

  const handleSubmitCorrection = (event) => {
    event.preventDefault();
    const res = sanitizeCorrectionSubmission(corrForm, initialAsOf);
    if (!res.ok) {
      setCorrErrors(res.errors);
      setStatusMessage('Please fix the highlighted correction form errors.');
      return;
    }
    setCorrErrors([]);
    const auditEntry = createAuditEntry({
      actorRole: role,
      action: 'submit_correction',
      targetId: res.submission.id,
      previousStatus: null,
      nextStatus: 'queued',
      note: 'Public correction submitted to review queue (unverified).',
      timestamp: initialAsOf,
    });
    setState((prev) => ({
      ...prev,
      correctionQueue: [res.submission, ...prev.correctionQueue],
      auditLog: [auditEntry, ...prev.auditLog],
    }));
    setCorrForm({
      targetProjectId: selectedNode?.project?.id || 'proj-wsc-001',
      targetRecordId: '',
      correctionType: 'outdated_stage',
      wardLabel: '',
      summary: '',
      details: '',
      referenceUrl: '',
    });
    const redactionCount = res.submission.redactionsApplied.reduce((sum, r) => sum + r.count, 0);
    setStatusMessage(
      redactionCount > 0
        ? `Correction ${res.submission.id} queued with ${redactionCount} sensitive pattern(s) automatically redacted.`
        : `Correction ${res.submission.id} queued for editorial review.`
    );
  };

  const handleTransitionCorrection = (itemId, targetStatus) => {
    if (!canTransitionCorrection(role, targetStatus)) {
      setStatusMessage(`Role "${ROLE_LABELS[role]}" is not permitted to set status "${targetStatus}".`);
      return;
    }
    const note = (reviewNoteById[itemId] || '').trim() || `Status updated to ${targetStatus}.`;
    setState((prev) => {
      const target = prev.correctionQueue.find((c) => c.id === itemId);
      if (!target) return prev;
      const auditEntry = createAuditEntry({
        actorRole: role,
        action: targetStatus === 'verified_for_draft' ? 'verify_correction' : 'triage_correction',
        targetId: itemId,
        previousStatus: target.status,
        nextStatus: targetStatus,
        note,
        timestamp: initialAsOf,
      });
      return {
        ...prev,
        correctionQueue: prev.correctionQueue.map((c) =>
          c.id === itemId
            ? {
                ...c,
                status: targetStatus,
                reviewerRole: role,
                reviewedAt: initialAsOf,
                reviewNotes: [
                  ...(c.reviewNotes || []),
                  { actorRole: role, status: targetStatus, note: auditEntry.note, at: initialAsOf },
                ],
              }
            : c
        ),
        auditLog: [auditEntry, ...prev.auditLog],
      };
    });
    setStatusMessage(`Correction ${itemId} moved to ${CORRECTION_STATUS_LABELS[targetStatus]}.`);
  };

  const handleRunSampleIngestion = () => {
    if (!canRunIngestion) {
      setStatusMessage('Only Editor or Maintainer roles can run validated ingestion batches.');
      return;
    }
    const result = ingestBatch(state.records, SAMPLE_INGESTION_BATCH);
    const auditEntry = createAuditEntry({
      actorRole: role,
      action: 'run_ingestion_batch',
      targetId: `batch-${SAMPLE_INGESTION_BATCH.length}`,
      nextStatus: 'completed',
      note: `Accepted ${result.report.accepted.length}, migrated ${result.report.migrated.length}, skipped ${result.report.duplicatesSkipped.length}, rejected ${result.report.rejected.length}.`,
      timestamp: initialAsOf,
    });
    setState((prev) => ({
      ...prev,
      records: result.records,
      auditLog: [auditEntry, ...prev.auditLog],
    }));
    setIngestionReport(result.report);
    setStatusMessage('Validated sample ingestion batch completed.');
  };

  const handleExportJson = () => {
    const payload = buildSafeExportPayload({
      records: state.records,
      correctionQueue: state.correctionQueue,
      includePublicSubmissions: includeSubmissionsInExport,
      role,
      exportedAt: initialAsOf,
    });
    const text = JSON.stringify(payload, null, 2);
    setExportPreview(text.slice(0, 2400));
    triggerDownload('water-supply-capital-works-references.json', text, 'application/json');
    setStatusMessage('Safe JSON reference export generated.');
  };

  const handleExportCsv = () => {
    const csv = exportRecordsToCsv(state.records);
    setExportPreview(csv.slice(0, 2400));
    triggerDownload('water-supply-capital-works-references.csv', csv, 'text/csv;charset=utf-8');
    setStatusMessage('Formula-injection-safe CSV reference export generated.');
  };

  const handleResetDemoState = () => {
    clearExplorerState();
    setState(createFallbackState());
    setIngestionReport(null);
    setExportPreview('');
    setStatusMessage('Sandbox state reset to initial illustrative catalog.');
  };

  return (
    <main className="wsc-explorer" id="main-content">
      <header className="wsc-header">
        <div className="wsc-header-top">
          <div>
            <p className="wsc-eyebrow">Civic-Help-Setu · Schema v{SCHEMA_VERSION} · Issue #5637</p>
            <h1>Public District Water Supply Capital Works &amp; Household Service Connection Impact Explorer</h1>
            <p className="wsc-subtitle">
              Connects sanctioned works, contract awards, physical completion certificates, network
              commissioning notices, household connection programmes, and ward-level service updates —
              keeping official data, derived analysis, and public submissions strictly separated.
            </p>
          </div>
          <div className="wsc-role-box">
            <label htmlFor="wsc-role-select">Editorial Role Preview</label>
            <select
              id="wsc-role-select"
              value={role}
              onChange={(e) => setRole(normalizeRole(e.target.value))}
            >
              {Object.values(ROLES).map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </select>
            <p className="wsc-role-note">
              Client-side permission-boundary preview only. Production deployments must enforce
              authorization via server-verified identity claims.
            </p>
          </div>
        </div>
      </header>

      <section className="wsc-banner wsc-banner-scope" aria-label="Out of scope notice">
        <strong>Out of Scope &amp; Non-Certification Notice</strong>
        This explorer provides no official accreditation, compliance certification, legal decision,
        or automatic government transaction. <strong>Project completion ≠ commissioning ≠ household
        connection availability ≠ ward supply schedule.</strong> Missing service data is left
        explicitly unavailable and is never inferred. Illustrative records reference authentic
        government portals (<code>.gov.in</code> / <code>.nic.in</code>); always verify live
        status on the linked official authority portal.
      </section>

      {statusMessage && (
        <div className="wsc-banner wsc-banner-info" role="status" aria-live="polite">
          {statusMessage}
        </div>
      )}

      <section className="wsc-kpi-grid" aria-label="Factual linked record counts">
        <div className="wsc-kpi-card">
          <div className="wsc-kpi-value">{graph.kpis.totalProjects}</div>
          <div className="wsc-kpi-label">Linked Capital Projects</div>
        </div>
        <div className="wsc-kpi-card">
          <div className="wsc-kpi-value">{graph.kpis.completionCertificatesIssued}</div>
          <div className="wsc-kpi-label">Completion Certificates Issued</div>
        </div>
        <div className="wsc-kpi-card">
          <div className="wsc-kpi-value">{graph.kpis.commissionedNoticesIssued}</div>
          <div className="wsc-kpi-label">Commissioning Notices Issued</div>
        </div>
        <div className="wsc-kpi-card">
          <div className="wsc-kpi-value">{graph.kpis.connectionPhaseActiveOrDone}</div>
          <div className="wsc-kpi-label">Connection Phase Active / Complete</div>
        </div>
        <div className="wsc-kpi-card">
          <div className="wsc-kpi-value">{graph.kpis.completionWithoutAvailability}</div>
          <div className="wsc-kpi-label">Completed Without Household Notice</div>
        </div>
        <div className="wsc-kpi-card">
          <div className="wsc-kpi-value">{graph.kpis.conflictingProjects}</div>
          <div className="wsc-kpi-label">Conflicting Official Sources</div>
        </div>
        <div className="wsc-kpi-card">
          <div className="wsc-kpi-value">{graph.kpis.staleRecords}</div>
          <div className="wsc-kpi-label">Stale Records (&gt;180d)</div>
        </div>
        <div className="wsc-kpi-card">
          <div className="wsc-kpi-value">{graph.kpis.unavailableRecords}</div>
          <div className="wsc-kpi-label">Unavailable Records</div>
        </div>
      </section>

      <nav className="wsc-tabs" role="tablist" aria-label="Explorer sections">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'explorer'}
          className="wsc-tab"
          onClick={() => setActiveTab('explorer')}
        >
          Project Graph &amp; Table
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'health'}
          className="wsc-tab"
          onClick={() => setActiveTab('health')}
        >
          Source Health &amp; Traceability
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'corrections'}
          className="wsc-tab"
          onClick={() => setActiveTab('corrections')}
        >
          Public Corrections ({state.correctionQueue.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'governance'}
          className="wsc-tab"
          onClick={() => setActiveTab('governance')}
        >
          Exports &amp; Maintainer Docs
        </button>
      </nav>

      {activeTab === 'explorer' && (
        <>
          <section className="wsc-panel" aria-label="Search and filters">
            <h2>Cross-Source Search &amp; Filters</h2>
            <div className="wsc-filter-bar">
              <div className="wsc-filter-field">
                <label htmlFor="wsc-search">Search projects, codes, wards, notices</label>
                <input
                  id="wsc-search"
                  type="search"
                  value={filters.query}
                  placeholder="e.g. Ward 14, BWSSB, PMC/WS/CC"
                  onChange={(e) => handleFilterChange('query', e.target.value)}
                />
              </div>
              <div className="wsc-filter-field">
                <label htmlFor="wsc-district">District</label>
                <select
                  id="wsc-district"
                  value={filters.district}
                  onChange={(e) => handleFilterChange('district', e.target.value)}
                >
                  <option value="all">All districts</option>
                  {filterOptions.districts.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div className="wsc-filter-field">
                <label htmlFor="wsc-authority">Authority</label>
                <select
                  id="wsc-authority"
                  value={filters.authorityId}
                  onChange={(e) => handleFilterChange('authorityId', e.target.value)}
                >
                  <option value="all">All authorities</option>
                  {filterOptions.authorities.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="wsc-filter-field">
                <label htmlFor="wsc-health">Source Health</label>
                <select
                  id="wsc-health"
                  value={filters.healthStatus}
                  onChange={(e) => handleFilterChange('healthStatus', e.target.value)}
                >
                  <option value="all">All health states</option>
                  {filterOptions.healthStatuses.map((h) => (
                    <option key={h} value={h}>
                      {HEALTH_STATUS_LABELS[h] || h}
                    </option>
                  ))}
                </select>
              </div>
              <div className="wsc-filter-field">
                <label htmlFor="wsc-completion">Physical Completion</label>
                <select
                  id="wsc-completion"
                  value={filters.completionStage}
                  onChange={(e) => handleFilterChange('completionStage', e.target.value)}
                >
                  <option value="all">All completion stages</option>
                  {filterOptions.completionStages.map((s) => (
                    <option key={s} value={s}>
                      {STAGE_LABELS.completion[s] || s}
                    </option>
                  ))}
                </select>
              </div>
              <div className="wsc-filter-field">
                <label htmlFor="wsc-connection">Household Connection Phase</label>
                <select
                  id="wsc-connection"
                  value={filters.connectionStage}
                  onChange={(e) => handleFilterChange('connectionStage', e.target.value)}
                >
                  <option value="all">All connection stages</option>
                  {filterOptions.connectionStages.map((s) => (
                    <option key={s} value={s}>
                      {STAGE_LABELS.connection[s] || s}
                    </option>
                  ))}
                </select>
              </div>
              <div className="wsc-filter-field">
                <label htmlFor="wsc-layer">Data Layer</label>
                <select
                  id="wsc-layer"
                  value={filters.dataLayer}
                  onChange={(e) => handleFilterChange('dataLayer', e.target.value)}
                >
                  <option value="all">All layers</option>
                  <option value={DATA_LAYERS.OFFICIAL}>Official Record</option>
                  <option value={DATA_LAYERS.DERIVED}>Has Derived Analysis</option>
                </select>
              </div>
              <div className="wsc-filter-actions">
                <button type="button" className="wsc-btn" onClick={handleResetFilters}>
                  Reset Filters
                </button>
              </div>
            </div>

            <div className="wsc-table-wrap">
              <table className="wsc-table">
                <caption>
                  Capital Works Projects &amp; Distinct Service Connection Stages ({visibleNodes.length}{' '}
                  of {graph.nodes.length})
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Project / Ward Citation</th>
                    <th scope="col">Physical Completion</th>
                    <th scope="col">Network Commissioning</th>
                    <th scope="col">Household Connection Phase</th>
                    <th scope="col">Ward Service Update</th>
                    <th scope="col">Source Health</th>
                    <th scope="col">Reviewed</th>
                    <th scope="col">Inspect</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleNodes.length === 0 ? (
                    <tr>
                      <td colSpan={8}>
                        No matching water-supply projects found. Adjust or reset filters.
                      </td>
                    </tr>
                  ) : (
                    visibleNodes.map((node) => {
                      const isSelected = selectedNode?.project?.id === node.project.id;
                      return (
                        <tr
                          key={node.project.id}
                          className={isSelected ? 'wsc-row-selected' : undefined}
                        >
                          <td>
                            <strong>{node.project.title}</strong>
                            <div className="wsc-muted">
                              {node.project.sanctionCode} ·{' '}
                              {node.locations.map((l) => l.wardLabel).join(', ') || 'No cited ward'}
                            </div>
                          </td>
                          <td>{STAGE_LABELS.completion[node.project.completionStage]}</td>
                          <td>{STAGE_LABELS.commissioning[node.project.commissioningStage]}</td>
                          <td>{STAGE_LABELS.connection[node.project.connectionStage]}</td>
                          <td>{STAGE_LABELS.wardService[node.project.wardServiceStage]}</td>
                          <td>
                            <span className={`wsc-badge wsc-badge-${node.health.status}`}>
                              {HEALTH_STATUS_LABELS[node.health.status]}
                            </span>
                          </td>
                          <td>{formatDate(node.project.provenance?.reviewedAt)}</td>
                          <td>
                            <button
                              type="button"
                              className="wsc-btn"
                              aria-pressed={isSelected}
                              onClick={() => setSelectedProjectId(node.project.id)}
                            >
                              {isSelected ? 'Selected' : 'View Graph'}
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {selectedNode && (
            <section className="wsc-panel" aria-label="Selected project detail graph">
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center', marginBottom: '0.5rem' }}>
                <span className="wsc-badge wsc-layer-official">
                  {DATA_LAYER_LABELS[selectedNode.project.dataLayer]}
                </span>
                <span className={`wsc-badge wsc-badge-${selectedNode.health.status}`}>
                  {HEALTH_STATUS_LABELS[selectedNode.health.status]}
                </span>
                <span className="wsc-muted">
                  v{selectedNode.project.provenance?.documentVersion} · Last reviewed{' '}
                  {formatDate(selectedNode.project.provenance?.reviewedAt)}
                </span>
              </div>

              <h2>{selectedNode.project.title}</h2>
              <p>{selectedNode.project.summary}</p>
              <p className="wsc-muted">
                Authority: <strong>{selectedNode.authority?.name || 'Unlinked'}</strong> · Service:{' '}
                <strong>{selectedNode.service?.name || 'Unlinked'}</strong> · Health note:{' '}
                {selectedNode.health.reason}
              </p>

              {selectedNode.hasCompletionWithoutHouseholdNotice && (
                <div className="wsc-banner wsc-banner-scope">
                  <strong>Completion ≠ Household Availability</strong>
                  This project has a published physical completion certificate, but household
                  connection availability or ward-level supply is not established in linked official
                  records. Missing data is intentionally left unavailable.
                </div>
              )}

              <h3>Distinct Capital-Work &amp; Household-Connection Stages</h3>
              <div className="wsc-stage-grid">
                <div className="wsc-stage-card">
                  <div className="wsc-stage-card-label">1. Sanction &amp; Contract</div>
                  <div className="wsc-stage-card-value">
                    {STAGE_LABELS.sanction[selectedNode.project.sanctionStage]}
                  </div>
                </div>
                <div className="wsc-stage-card">
                  <div className="wsc-stage-card-label">2. Physical Completion</div>
                  <div className="wsc-stage-card-value">
                    {STAGE_LABELS.completion[selectedNode.project.completionStage]}
                  </div>
                </div>
                <div className="wsc-stage-card">
                  <div className="wsc-stage-card-label">3. Network Commissioning</div>
                  <div className="wsc-stage-card-value">
                    {STAGE_LABELS.commissioning[selectedNode.project.commissioningStage]}
                  </div>
                </div>
                <div className="wsc-stage-card">
                  <div className="wsc-stage-card-label">4. Household Connection Phase</div>
                  <div className="wsc-stage-card-value">
                    {STAGE_LABELS.connection[selectedNode.project.connectionStage]}
                  </div>
                </div>
                <div className="wsc-stage-card">
                  <div className="wsc-stage-card-label">5. Ward Service Update</div>
                  <div className="wsc-stage-card-value">
                    {STAGE_LABELS.wardService[selectedNode.project.wardServiceStage]}
                  </div>
                </div>
              </div>

              {selectedNode.conflicts.length > 0 && (
                <div className="wsc-banner wsc-banner-warning">
                  <strong>Conflicting Official Disclosures (Displayed Side-by-Side)</strong>
                  Active official documents disagree on one or more reported fields. Conflicts are
                  preserved without automatic resolution.
                  {selectedNode.conflicts.map((conflict) => (
                    <div key={conflict.id} style={{ marginTop: '0.5rem' }}>
                      <div>
                        <em>{conflict.label}</em>
                      </div>
                      <div className="wsc-conflict-grid">
                        {conflict.claims.map((claim) => (
                          <div key={claim.documentId} className="wsc-conflict-card">
                            <strong>{claim.title}</strong>
                            <div>Reported value: {String(claim.value)}</div>
                            <div>
                              Published: {formatDate(claim.publishedAt)} · v{claim.documentVersion}
                            </div>
                            {renderSafeExternalLink(claim.sourceUrl, claim.sourceName)}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <h3>Geographic Claims (Every Ward Cites an Official Record)</h3>
              <div className="wsc-meta-list">
                {selectedNode.locations.map((loc) => (
                  <div key={loc.id} className="wsc-meta-card">
                    <strong>{loc.wardLabel}</strong>
                    <div className="wsc-muted">
                      {loc.district}, {loc.state}
                    </div>
                    <p style={{ margin: '0.35rem 0' }}>{loc.boundaryNote}</p>
                    <div className="wsc-muted">
                      Cited record ID: <code>{loc.geographicBasisDocumentId}</code> ·{' '}
                      {renderSafeExternalLink(loc.provenance?.sourceUrl, 'Official source')}
                    </div>
                  </div>
                ))}
              </div>

              {selectedNode.derivedStatuses.length > 0 && (
                <>
                  <h3>Derived Analysis Layer (Non-Official)</h3>
                  {selectedNode.derivedStatuses.map((st) => (
                    <div key={st.id} className="wsc-meta-card" style={{ marginBottom: '0.5rem' }}>
                      <span className="wsc-badge wsc-layer-derived">
                        {DATA_LAYER_LABELS.derived} · Not an Official Finding
                      </span>
                      <p style={{ margin: '0.4rem 0 0.25rem' }}>{st.summary}</p>
                      <div className="wsc-muted">
                        Supporting documents: {st.supportingDocumentIds.join(', ')}
                      </div>
                    </div>
                  ))}
                </>
              )}

              <h3>Linked Document &amp; Revision Timeline</h3>
              <ul className="wsc-timeline">
                {selectedTimeline.map((evt) => (
                  <li key={evt.id}>
                    <div className="wsc-timeline-meta">
                      <strong>{formatDate(evt.date)}</strong>
                      <span className={`wsc-badge wsc-layer-${evt.dataLayer}`}>
                        {DATA_LAYER_LABELS[evt.dataLayer] || evt.dataLayer}
                      </span>
                      <span>{DOCUMENT_CATEGORY_LABELS[evt.category] || 'Archived Revision'}</span>
                      <span>v{evt.documentVersion}</span>
                      <span>Status: {evt.retrievalStatus}</span>
                    </div>
                    <div>
                      <strong>{evt.title}</strong> ({evt.referenceCode})
                    </div>
                    <div className="wsc-muted">{evt.summary}</div>
                    {evt.sourceUrl && (
                      <div className="wsc-muted">
                        Source:{' '}
                        {renderSafeExternalLink(evt.sourceUrl, evt.sourceName || evt.sourceUrl)}{' '}
                        · Reviewed {formatDate(evt.reviewedAt)}
                      </div>
                    )}
                  </li>
                ))}
              </ul>

              {selectedVersionDiff && selectedVersionDiff.hasChanges && (
                <>
                  <h3>
                    Version Comparison (v{selectedVersionDiff.previousVersion} → v
                    {selectedVersionDiff.currentVersion})
                  </h3>
                  <div className="wsc-table-wrap">
                    <table className="wsc-table">
                      <caption>Field-level diff between archived and active project snapshots</caption>
                      <thead>
                        <tr>
                          <th scope="col">Field</th>
                          <th scope="col">Previous (v{selectedVersionDiff.previousVersion})</th>
                          <th scope="col">Current (v{selectedVersionDiff.currentVersion})</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedVersionDiff.changes.map((chg) => (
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
                </>
              )}
            </section>
          )}
        </>
      )}

      {activeTab === 'health' && (
        <section className="wsc-panel" aria-label="Source health and traceability">
          <h2>Source-Health Checks &amp; Traceability Audit</h2>
          <p className="wsc-muted">
            Reference timestamp: <code>{graph.healthSummary.asOf}</code> · Traceable official
            records: <strong>{graph.traceability.traceableCount}</strong> /{' '}
            <strong>{graph.traceability.totalOfficialRecords}</strong>
          </p>

          <div className="wsc-inline-actions" style={{ marginBottom: '1rem' }}>
            <button
              type="button"
              className="wsc-btn wsc-btn-primary"
              disabled={!canRunIngestion}
              onClick={handleRunSampleIngestion}
            >
              Run Validated Sample Ingestion Batch
            </button>
            {!canRunIngestion && (
              <span className="wsc-muted">
                Requires Editor or Maintainer role preview to run ingestion batches.
              </span>
            )}
          </div>

          {ingestionReport && (
            <div className="wsc-banner wsc-banner-info" role="region" aria-label="Ingestion report">
              <strong>Ingestion Batch Report</strong>
              Accepted: {ingestionReport.accepted.length} · Migrated (0.9.0 → {SCHEMA_VERSION}):{' '}
              {ingestionReport.migrated.length} · Superseded:{' '}
              {ingestionReport.superseded.length} · Duplicates Skipped:{' '}
              {ingestionReport.duplicatesSkipped.length} · Rejected:{' '}
              {ingestionReport.rejected.length}
              {ingestionReport.rejected.length > 0 && (
                <ul style={{ margin: '0.4rem 0 0', paddingLeft: '1.2rem' }}>
                  {ingestionReport.rejected.map((rej) => (
                    <li key={rej.id}>
                      <code>{rej.id}</code>: {rej.errors.join(' ')}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="wsc-table-wrap">
            <table className="wsc-table">
              <caption>Official Record Provenance &amp; Geographic Citation Traceability</caption>
              <thead>
                <tr>
                  <th scope="col">ID</th>
                  <th scope="col">Type</th>
                  <th scope="col">Title</th>
                  <th scope="col">Version</th>
                  <th scope="col">Reviewed</th>
                  <th scope="col">Health</th>
                  <th scope="col">Traceable</th>
                </tr>
              </thead>
              <tbody>
                {graph.traceability.items.map((item) => {
                  const health = graph.healthSummary.healthById[item.id];
                  return (
                    <tr key={item.id}>
                      <td>
                        <code>{item.id}</code>
                      </td>
                      <td>{item.entityType}</td>
                      <td>
                        {item.title}
                        <div className="wsc-muted">
                          {renderSafeExternalLink(item.sourceUrl, item.sourceUrl)}
                        </div>
                      </td>
                      <td>v{item.documentVersion}</td>
                      <td>{formatDate(item.reviewedAt)}</td>
                      <td>
                        {health && (
                          <span className={`wsc-badge wsc-badge-${health.status}`}>
                            {HEALTH_STATUS_LABELS[health.status]}
                          </span>
                        )}
                      </td>
                      <td>{item.traceable ? 'Yes' : 'Needs Review'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {activeTab === 'corrections' && (
        <>
          <section className="wsc-panel" aria-label="Submit a public correction">
            <h2>Submit Public Correction Request</h2>
            <p className="wsc-muted">
              Public submissions are stored strictly in the{' '}
              <span className="wsc-badge wsc-layer-public_submission">Public Submission</span>{' '}
              layer (unverified) and never mutate official records directly. Emails, Aadhaar, PAN,
              phone numbers, consumer/meter IDs, and personal names are automatically redacted.
            </p>
            {corrErrors.length > 0 && (
              <div className="wsc-banner wsc-banner-warning" role="alert">
                <strong>Unable to queue correction</strong>
                {corrErrors.map((err) => (
                  <div key={err}>{err}</div>
                ))}
              </div>
            )}
            <form className="wsc-form" onSubmit={handleSubmitCorrection}>
              <div className="wsc-form-grid">
                <div className="wsc-form-field">
                  <label htmlFor="corr-project">Target Project</label>
                  <select
                    id="corr-project"
                    value={corrForm.targetProjectId}
                    onChange={(e) =>
                      setCorrForm((p) => ({ ...p, targetProjectId: e.target.value }))
                    }
                  >
                    {graph.nodes.map((n) => (
                      <option key={n.project.id} value={n.project.id}>
                        {n.project.sanctionCode} — {n.project.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="wsc-form-field">
                  <label htmlFor="corr-type">Correction Category</label>
                  <select
                    id="corr-type"
                    value={corrForm.correctionType}
                    onChange={(e) =>
                      setCorrForm((p) => ({ ...p, correctionType: e.target.value }))
                    }
                  >
                    {CORRECTION_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {CORRECTION_TYPE_LABELS[t]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="wsc-form-field">
                  <label htmlFor="corr-ward">Ward / Zone (optional)</label>
                  <input
                    id="corr-ward"
                    type="text"
                    value={corrForm.wardLabel}
                    placeholder="e.g. Ward 28 — Zone C"
                    onChange={(e) => setCorrForm((p) => ({ ...p, wardLabel: e.target.value }))}
                  />
                </div>
                <div className="wsc-form-field">
                  <label htmlFor="corr-url">Official Notice URL (optional)</label>
                  <input
                    id="corr-url"
                    type="url"
                    value={corrForm.referenceUrl}
                    placeholder="https://..."
                    onChange={(e) => setCorrForm((p) => ({ ...p, referenceUrl: e.target.value }))}
                  />
                </div>
              </div>
              <div className="wsc-form-field">
                <label htmlFor="corr-summary">Short Summary (required, min 10 characters)</label>
                <input
                  id="corr-summary"
                  type="text"
                  value={corrForm.summary}
                  placeholder="Describe the missing notice, outdated stage, or conflicting record"
                  onChange={(e) => setCorrForm((p) => ({ ...p, summary: e.target.value }))}
                />
              </div>
              <div className="wsc-form-field">
                <label htmlFor="corr-details">
                  Details (do not include personal household names, phone numbers, or meter IDs)
                </label>
                <textarea
                  id="corr-details"
                  rows={3}
                  value={corrForm.details}
                  onChange={(e) => setCorrForm((p) => ({ ...p, details: e.target.value }))}
                />
              </div>
              <button type="submit" className="wsc-btn wsc-btn-primary">
                Queue Correction Request
              </button>
            </form>
          </section>

          <section className="wsc-panel" aria-label="Correction review queue">
            <h2>Editorial Correction Queue</h2>
            {!canViewQueue ? (
              <p className="wsc-muted">
                Current role (<strong>{ROLE_LABELS[role]}</strong>) can submit corrections but
                cannot inspect the full review queue. Switch to Contributor, Reviewer, Editor, or
                Maintainer preview to inspect access boundaries.
              </p>
            ) : (
              <div className="wsc-table-wrap">
                <table className="wsc-table">
                  <caption>Unverified Public Submissions Pending Editorial Review</caption>
                  <thead>
                    <tr>
                      <th scope="col">ID / Layer</th>
                      <th scope="col">Target &amp; Summary</th>
                      <th scope="col">Status</th>
                      <th scope="col">Editorial Triage</th>
                    </tr>
                  </thead>
                  <tbody>
                    {state.correctionQueue.map((item) => (
                      <tr key={item.id}>
                        <td>
                          <code>{item.id}</code>
                          <div>
                            <span className="wsc-badge wsc-layer-public_submission">
                              Unverified
                            </span>
                          </div>
                        </td>
                        <td>
                          <strong>{item.summary}</strong>
                          <div className="wsc-muted">
                            {CORRECTION_TYPE_LABELS[item.correctionType]} · Project:{' '}
                            <code>{item.targetProjectId}</code>
                          </div>
                          {item.details && <div className="wsc-muted">{item.details}</div>}
                        </td>
                        <td>{CORRECTION_STATUS_LABELS[item.status] || item.status}</td>
                        <td>
                          {hasPermission(role, 'triage_correction') ? (
                            <div>
                              <input
                                type="text"
                                aria-label={`Review note for ${item.id}`}
                                placeholder="Editorial review note"
                                value={reviewNoteById[item.id] || ''}
                                onChange={(e) =>
                                  setReviewNoteById((p) => ({
                                    ...p,
                                    [item.id]: e.target.value,
                                  }))
                                }
                                style={{ width: '100%', marginBottom: '0.35rem', padding: '0.3rem' }}
                              />
                              <div className="wsc-inline-actions">
                                <button
                                  type="button"
                                  className="wsc-btn"
                                  onClick={() => handleTransitionCorrection(item.id, 'under_review')}
                                >
                                  Under Review
                                </button>
                                <button
                                  type="button"
                                  className="wsc-btn"
                                  onClick={() =>
                                    handleTransitionCorrection(item.id, 'needs_evidence')
                                  }
                                >
                                  Needs Evidence
                                </button>
                                <button
                                  type="button"
                                  className="wsc-btn wsc-btn-primary"
                                  onClick={() =>
                                    handleTransitionCorrection(item.id, 'verified_for_draft')
                                  }
                                >
                                  Verify Draft
                                </button>
                                <button
                                  type="button"
                                  className="wsc-btn"
                                  onClick={() => handleTransitionCorrection(item.id, 'rejected')}
                                >
                                  Reject
                                </button>
                              </div>
                            </div>
                          ) : (
                            <span className="wsc-muted">Reviewer role required</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {canViewAuditLog && (
              <>
                <h3>Editorial Audit Log</h3>
                <div className="wsc-table-wrap">
                  <table className="wsc-table">
                    <caption>Role-based editorial actions recorded in this workspace</caption>
                    <thead>
                      <tr>
                        <th scope="col">Timestamp</th>
                        <th scope="col">Role</th>
                        <th scope="col">Action</th>
                        <th scope="col">Target</th>
                        <th scope="col">Note</th>
                      </tr>
                    </thead>
                    <tbody>
                      {state.auditLog.map((entry) => (
                        <tr key={entry.id}>
                          <td>{formatDate(entry.timestamp)}</td>
                          <td>{ROLE_LABELS[entry.actorRole] || entry.actorRole}</td>
                          <td>{entry.action}</td>
                          <td>
                            <code>{entry.targetId}</code>
                          </td>
                          <td>{entry.note}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>
        </>
      )}

      {activeTab === 'governance' && (
        <section className="wsc-panel" aria-label="Exports and maintainer documentation">
          <h2>Exportable References &amp; Maintainer Documentation</h2>
          <p className="wsc-muted">
            JSON exports exclude unverified public submissions by default and strip forbidden PII /
            out-of-scope keys. CSV exports neutralize formula-injection prefixes.
          </p>

          <div style={{ marginBottom: '0.75rem' }}>
            <label>
              <input
                type="checkbox"
                checked={includeSubmissionsInExport && canExportSubmissions}
                disabled={!canExportSubmissions}
                onChange={(e) => setIncludeSubmissionsInExport(e.target.checked)}
              />{' '}
              Include unverified public submissions in JSON export (Editor / Maintainer only)
            </label>
          </div>

          <div className="wsc-inline-actions" style={{ marginBottom: '1rem' }}>
            <button type="button" className="wsc-btn wsc-btn-primary" onClick={handleExportJson}>
              Export JSON References
            </button>
            <button type="button" className="wsc-btn" onClick={handleExportCsv}>
              Export CSV References
            </button>
            <button type="button" className="wsc-btn" onClick={handleResetDemoState}>
              Reset Sandbox State
            </button>
          </div>

          {exportPreview && (
            <pre className="wsc-export-preview" aria-label="Export preview">
              {exportPreview}
            </pre>
          )}

          <div className="wsc-meta-list" style={{ marginTop: '1rem' }}>
            <div className="wsc-meta-card">
              <h3>Update Frequency</h3>
              <ul style={{ margin: 0, paddingLeft: '1.1rem', fontSize: '0.86rem' }}>
                <li>Sanction &amp; contract orders: Bi-weekly check against official portals.</li>
                <li>Completion certificates &amp; commissioning notices: Weekly review.</li>
                <li>Household connection circulars: Weekly during active phases.</li>
                <li>Ward service bulletins &amp; corrigenda: Within 5 working days of notice.</li>
                <li>Public correction queue triage: Target 7 working days.</li>
              </ul>
            </div>
            <div className="wsc-meta-card">
              <h3>Source Limitations</h3>
              <ul style={{ margin: 0, paddingLeft: '1.1rem', fontSize: '0.86rem' }}>
                <li>
                  Capital works, commissioning, connection programmes, and ward schedules are often
                  issued by separate divisions on different cadences.
                </li>
                <li>
                  Illustrative catalog records model the v{SCHEMA_VERSION} schema; verify live
                  claims on linked <code>.gov.in</code> / <code>.nic.in</code> portals.
                </li>
                <li>
                  Missing notices mean no verified official record is linked here — not that a
                  project or service does or does not exist.
                </li>
              </ul>
            </div>
            <div className="wsc-meta-card">
              <h3>Maintenance Ownership</h3>
              <ul style={{ margin: 0, paddingLeft: '1.1rem', fontSize: '0.86rem' }}>
                <li>Primary: Civic-Help-Setu Water Supply Disclosure Working Group</li>
                <li>Editorial Review: Designated Public Record Editorial Reviewer</li>
                <li>Schema Steward: Civic Data Schema Working Group</li>
                <li>Escalation: Repository Issue Tracker (<code>water-supply-capital-works-explorer</code>)</li>
                <li>Audit Cadence: Quarterly schema, privacy, and access-boundary audit</li>
              </ul>
            </div>
          </div>
        </section>
      )}
    </main>
  );
}
