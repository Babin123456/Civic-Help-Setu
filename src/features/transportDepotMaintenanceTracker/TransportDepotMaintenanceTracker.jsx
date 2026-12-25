import { useEffect, useMemo, useState } from 'react';
import {
  ASSET_CATEGORIES,
  CORRECTION_CATEGORIES,
  DOCUMENT_TYPE_LABELS,
  HEALTH_LABELS,
  IMPACT_TYPES,
  SCHEMA_VERSION,
  STAGE_LABELS,
  WORK_NOTICE_STAGES,
} from './schemas.js';
import {
  ROLE_LABELS,
  ROLES,
  canPerform,
  normalizeRole,
} from './privacy.js';
import {
  createCorrectionItem,
  ingestBatch,
  transitionCorrectionStatus,
} from './ingestion.js';
import {
  buildTimelineEvents,
  buildTrackerIndex,
  buildVersionComparison,
  computeKpiSummary,
  exportReferencesCsv,
  exportReferencesJson,
  filterProjects,
} from './trackerEngine.js';
import {
  GOVERNANCE_DOCS,
  INITIAL_AUDIT_LOG,
  INITIAL_CORRECTION_QUEUE,
  INITIAL_RECORDS,
  REFERENCE_CLOCK,
  SAMPLE_INGESTION_PRESETS,
} from './catalog.js';
import {
  clearTrackerState,
  loadTrackerState,
  saveTrackerState,
} from './storage.js';
import './tracker.css';

const TABS = [
  { id: 'directory', label: 'Depot Directory' },
  { id: 'timeline', label: 'Cross-Source Timeline' },
  { id: 'corrections', label: 'Public Corrections' },
  { id: 'ingestion', label: 'Ingestion & Versions' },
  { id: 'governance', label: 'Governance & Docs' },
];

const INITIAL_FILTERS = {
  query: '',
  authorityId: 'all',
  district: 'all',
  workStage: 'all',
  healthState: 'all',
  assetCategory: 'all',
  impactType: 'all',
};

function formatHumanEnum(value) {
  return String(value || '')
    .replaceAll('_', ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function getWorkBadgeClass(stage) {
  if (stage === 'planned') return 'tdmt-badge tdmt-badge-planned';
  if (stage === 'active') return 'tdmt-badge tdmt-badge-active';
  if (stage === 'completed') return 'tdmt-badge tdmt-badge-healthy';
  if (stage === 'unavailable') return 'tdmt-badge tdmt-badge-danger';
  return 'tdmt-badge tdmt-badge-muted';
}

function getHealthBadgeClass(state) {
  if (state === 'healthy') return 'tdmt-badge tdmt-badge-healthy';
  if (state === 'review_due_soon' || state === 'stale') return 'tdmt-badge tdmt-badge-warning';
  if (state === 'conflicting' || state === 'unavailable' || state === 'missing_provenance') {
    return 'tdmt-badge tdmt-badge-danger';
  }
  return 'tdmt-badge tdmt-badge-muted';
}

function getLayerBadgeClass(layer) {
  if (layer === 'official') return 'tdmt-badge tdmt-badge-official';
  if (layer === 'derived') return 'tdmt-badge tdmt-badge-derived';
  return 'tdmt-badge tdmt-badge-submission';
}

function triggerDownload(filename, content, mimeType) {
  try {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  } catch {
    // Non-browser or test environments safely ignore blob downloads.
  }
}

export default function TransportDepotMaintenanceTracker() {
  const [persisted] = useState(() =>
    loadTrackerState({
      records: INITIAL_RECORDS,
      correctionQueue: INITIAL_CORRECTION_QUEUE,
      auditLog: INITIAL_AUDIT_LOG,
    }),
  );

  const [records, setRecords] = useState(persisted.records);
  const [correctionQueue, setCorrectionQueue] = useState(persisted.correctionQueue);
  const [auditLog, setAuditLog] = useState(persisted.auditLog);

  const [activeTab, setActiveTab] = useState('directory');
  const [role, setRole] = useState('public_viewer');
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [selectedProjectId, setSelectedProjectId] = useState(
    persisted.records.find((r) => r.entityType === 'project')?.id || '',
  );
  const [timelineProjectId, setTimelineProjectId] = useState('all');
  const [includeUnverifiedExport, setIncludeUnverifiedExport] = useState(false);

  // Correction form state
  const [corrTargetId, setCorrTargetId] = useState(
    persisted.records.find((r) => r.entityType === 'project')?.id || '',
  );
  const [corrCategory, setCorrCategory] = useState('missing_notice');
  const [corrSummary, setCorrSummary] = useState('');
  const [corrDetails, setCorrDetails] = useState('');
  const [corrRefUrl, setCorrRefUrl] = useState('');
  const [corrFeedback, setCorrFeedback] = useState(null);
  const [reviewerNotes, setReviewerNotes] = useState({});

  // Ingestion sandbox state
  const [ingestionPreset, setIngestionPreset] = useState('validSupersede');
  const [ingestionJson, setIngestionJson] = useState(() =>
    JSON.stringify(SAMPLE_INGESTION_PRESETS.validSupersede.payload, null, 2),
  );
  const [ingestionReport, setIngestionReport] = useState(null);
  const [ingestionError, setIngestionError] = useState('');

  // Status feedback for screen readers & toolbar
  const [statusMessage, setStatusMessage] = useState('');

  useEffect(() => {
    saveTrackerState({ records, correctionQueue, auditLog });
  }, [records, correctionQueue, auditLog]);

  const effectiveRole = normalizeRole(role);
  const canViewQueue = canPerform(effectiveRole, 'view_correction_queue');
  const canTriage = canPerform(effectiveRole, 'triage_correction');
  const canVerify = canPerform(effectiveRole, 'verify_correction');
  const canViewAudit = canPerform(effectiveRole, 'view_audit_log');
  const canIngest = canPerform(effectiveRole, 'run_ingestion_batch');
  const canExportUnverified = canPerform(effectiveRole, 'export_unverified_submissions');

  const index = useMemo(
    () => buildTrackerIndex(records, { now: REFERENCE_CLOCK }),
    [records],
  );

  const filteredProjects = useMemo(
    () => filterProjects(index.enrichedProjects, filters),
    [index.enrichedProjects, filters],
  );

  const kpis = useMemo(
    () => computeKpiSummary(index.enrichedProjects, index.conflicts, correctionQueue),
    [index.enrichedProjects, index.conflicts, correctionQueue],
  );

  const authorities = useMemo(
    () => Array.from(index.authoritiesById.values()),
    [index.authoritiesById],
  );

  const districts = useMemo(
    () =>
      Array.from(
        new Set(
          Array.from(index.locationsById.values())
            .map((loc) => loc.district)
            .filter(Boolean),
        ),
      ).sort(),
    [index.locationsById],
  );

  const selectedProject = useMemo(
    () =>
      index.enrichedProjects.find((p) => p.id === selectedProjectId) ||
      filteredProjects[0] ||
      null,
    [index.enrichedProjects, filteredProjects, selectedProjectId],
  );

  const timelineEvents = useMemo(
    () => buildTimelineEvents(records, { projectId: timelineProjectId }),
    [records, timelineProjectId],
  );

  const selectedProjectDiff = useMemo(
    () => (selectedProject ? buildVersionComparison(selectedProject) : null),
    [selectedProject],
  );

  const handleFilterChange = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  const handleResetFilters = () => {
    setFilters(INITIAL_FILTERS);
    setStatusMessage('Filters reset to show all public depot maintenance records.');
  };

  const handleExportJson = () => {
    const allowUnverified = includeUnverifiedExport && canExportUnverified;
    const output = exportReferencesJson(records, {
      includeUnverified: allowUnverified,
      correctionQueue,
      exportedAt: REFERENCE_CLOCK,
    });
    triggerDownload(
      'transport-depot-maintenance-references.json',
      output,
      'application/json;charset=utf-8',
    );
    setStatusMessage(
      allowUnverified
        ? 'Exported JSON references (including opted-in unverified public submissions).'
        : 'Exported sanitized JSON references (official and derived layers only).',
    );
  };

  const handleExportCsv = () => {
    const output = exportReferencesCsv(filteredProjects);
    triggerDownload(
      'transport-depot-maintenance-references.csv',
      output,
      'text/csv;charset=utf-8',
    );
    setStatusMessage(
      `Exported ${filteredProjects.length} depot project rows as formula-safe CSV.`,
    );
  };

  const handleCorrectionSubmit = (event) => {
    event.preventDefault();
    const result = createCorrectionItem(
      {
        targetRecordId: corrTargetId,
        category: corrCategory,
        summary: corrSummary,
        details: corrDetails,
        referenceUrl: corrRefUrl,
      },
      { now: REFERENCE_CLOCK },
    );
    if (!result.valid) {
      setCorrFeedback({ type: 'error', text: result.errors.join(' ') });
      return;
    }
    setCorrectionQueue((prev) => [result.item, ...prev]);
    setCorrSummary('');
    setCorrDetails('');
    setCorrRefUrl('');
    setCorrFeedback({
      type: 'ok',
      text: result.redacted
        ? `Correction ${result.item.id} queued in public_submission layer. Sensitive personal details were automatically redacted before storage.`
        : `Correction ${result.item.id} queued in public_submission layer for editorial review. Official records were not modified.`,
    });
    setStatusMessage(`Submitted public correction request ${result.item.id}.`);
  };

  const handleCorrectionTransition = (item, nextStatus) => {
    try {
      const { updated, audit } = transitionCorrectionStatus(item, nextStatus, {
        role: effectiveRole,
        reviewerNote: reviewerNotes[item.id] || '',
        now: REFERENCE_CLOCK,
      });
      setCorrectionQueue((prev) => prev.map((c) => (c.id === item.id ? updated : c)));
      setAuditLog((prev) => [audit, ...prev]);
      setStatusMessage(`Correction ${item.id} moved to ${formatHumanEnum(nextStatus)}.`);
    } catch (err) {
      setCorrFeedback({ type: 'error', text: err.message });
    }
  };

  const handlePresetChange = (presetKey) => {
    setIngestionPreset(presetKey);
    const preset = SAMPLE_INGESTION_PRESETS[presetKey];
    if (preset) {
      setIngestionJson(JSON.stringify(preset.payload, null, 2));
      setIngestionError('');
      setIngestionReport(null);
    }
  };

  const handleRunIngestion = () => {
    setIngestionError('');
    setIngestionReport(null);
    let parsed;
    try {
      parsed = JSON.parse(ingestionJson);
    } catch (err) {
      setIngestionError(`Invalid JSON payload: ${err.message}`);
      return;
    }
    if (!Array.isArray(parsed)) {
      setIngestionError('Ingestion payload must be a JSON array of versioned records.');
      return;
    }
    try {
      const report = ingestBatch(records, parsed, {
        allowMigration: true,
        now: REFERENCE_CLOCK,
        role: effectiveRole,
      });
      setIngestionReport(report);
      if (
        report.added.length > 0 ||
        report.superseded.length > 0
      ) {
        setRecords(report.records);
        setAuditLog((prev) => [
          {
            id: `aud-ing-${Date.now()}`,
            timestamp: REFERENCE_CLOCK,
            actorRole: effectiveRole,
            action: 'run_ingestion_batch',
            targetId: `${report.added.length} added, ${report.superseded.length} superseded`,
            note: `Migrated: ${report.migrated.length}, Duplicates: ${report.duplicates.length}, Rejected: ${report.rejected.length}.`,
            dataLayer: 'derived',
            isOfficialFinding: false,
          },
          ...prev,
        ]);
      }
      setStatusMessage(
        `Ingestion complete: ${report.added.length} added, ${report.superseded.length} superseded, ${report.duplicates.length} duplicate, ${report.rejected.length} rejected.`,
      );
    } catch (err) {
      setIngestionError(err.message);
    }
  };

  const handleResetSandbox = () => {
    clearTrackerState();
    setRecords(INITIAL_RECORDS);
    setCorrectionQueue(INITIAL_CORRECTION_QUEUE);
    setAuditLog(INITIAL_AUDIT_LOG);
    setIngestionReport(null);
    setIngestionError('');
    setCorrFeedback(null);
    setFilters(INITIAL_FILTERS);
    setStatusMessage('Sandbox reset to initial versioned catalog.');
  };

  return (
    <div className="tdmt-root">
      <header className="tdmt-header">
        <p className="tdmt-eyebrow">
          Issue #5639 · Schema v{SCHEMA_VERSION} · Versioned Public-Record Tracker
        </p>
        <h1>Public District Public Transport Depot Asset Maintenance &amp; Passenger Impact Tracker</h1>
        <p className="tdmt-subtitle">
          Links public depot asset inventories, maintenance contracts, dated work notices, service
          diversions, and passenger information updates. Planned work and active work remain
          strictly distinct, and no live operational bus status is fabricated.
        </p>
      </header>

      <section className="tdmt-notice-grid" aria-label="Scope and privacy disclosures">
        <div className="tdmt-banner tdmt-banner-warning" role="note">
          <strong>No Live Status or Official Certification</strong>
          Provides no official accreditation, compliance certification, legal decision, or automatic
          government transaction. Every service impact links to a dated official notice. Missing or
          unreachable bulletins are marked <code>unavailable</code> — never inferred.
        </div>
        <div className="tdmt-banner tdmt-banner-privacy" role="note">
          <strong>Data Layer Separation &amp; Privacy Safeguards</strong>
          <strong>Official</strong>, <strong>Derived</strong>, and{' '}
          <strong>Public Submission</strong> layers remain strictly separated. Personal contact
          details and staff/passenger identities are automatically redacted. The role switcher
          below is a client-side permission preview only; production requires server-verified claims.
        </div>
      </section>

      <div className="tdmt-toolbar">
        <div className="tdmt-role-group">
          <label htmlFor="tdmt-role-select">
            <strong>Preview Role:</strong>
          </label>
          <select
            id="tdmt-role-select"
            className="tdmt-select"
            value={effectiveRole}
            onChange={(e) => setRole(e.target.value)}
          >
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </select>
          <span className="tdmt-muted">(Client-side preview)</span>
        </div>

        <div className="tdmt-export-group">
          {canExportUnverified && (
            <label className="tdmt-muted" style={{ display: 'inline-flex', gap: '0.35rem', alignItems: 'center' }}>
              <input
                type="checkbox"
                checked={includeUnverifiedExport}
                onChange={(e) => setIncludeUnverifiedExport(e.target.checked)}
              />
              Include unverified submissions
            </label>
          )}
          <button type="button" className="tdmt-btn" onClick={handleExportJson}>
            Export JSON
          </button>
          <button type="button" className="tdmt-btn" onClick={handleExportCsv}>
            Export CSV
          </button>
          <button type="button" className="tdmt-btn" onClick={handleResetSandbox}>
            Reset Sandbox
          </button>
        </div>
      </div>

      <div role="status" aria-live="polite" className={statusMessage ? 'tdmt-status-msg tdmt-status-ok' : 'tdmt-sr-only'}>
        {statusMessage}
      </div>

      <section className="tdmt-kpi-grid" aria-label="Derived factual record summary">
        <div className="tdmt-kpi-card">
          <span className="tdmt-kpi-value">{kpis.totalProjects}</span>
          <span className="tdmt-kpi-label">Depot Maintenance Items</span>
        </div>
        <div className="tdmt-kpi-card">
          <span className="tdmt-kpi-value">{kpis.plannedWork}</span>
          <span className="tdmt-kpi-label">Planned Work (Not Active)</span>
        </div>
        <div className="tdmt-kpi-card">
          <span className="tdmt-kpi-value">{kpis.activeWork}</span>
          <span className="tdmt-kpi-label">Active Work</span>
        </div>
        <div className="tdmt-kpi-card">
          <span className="tdmt-kpi-value">{kpis.activeDiversions}</span>
          <span className="tdmt-kpi-label">Active Diversions</span>
        </div>
        <div className="tdmt-kpi-card">
          <span className="tdmt-kpi-value">{kpis.conflicts}</span>
          <span className="tdmt-kpi-label">Conflicting Sources</span>
        </div>
        <div className="tdmt-kpi-card">
          <span className="tdmt-kpi-value">{kpis.staleOrUnavailable}</span>
          <span className="tdmt-kpi-label">Stale / Unavailable</span>
        </div>
        <div className="tdmt-kpi-card">
          <span className="tdmt-kpi-value">{kpis.pendingCorrections}</span>
          <span className="tdmt-kpi-label">Queued Corrections</span>
        </div>
      </section>

      <div className="tdmt-tabs" role="tablist" aria-label="Depot maintenance tracker views">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            id={`tab-${tab.id}`}
            type="button"
            role="tab"
            className="tdmt-tab"
            aria-selected={activeTab === tab.id}
            aria-controls={`panel-${tab.id}`}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: DIRECTORY & PROVENANCE INSPECTOR */}
      {activeTab === 'directory' && (
        <section id="panel-directory" role="tabpanel" aria-labelledby="tab-directory">
          <div className="tdmt-filters" aria-label="Cross-source filters">
            <div className="tdmt-field">
              <label htmlFor="tdmt-search">Search depots, routes, notices</label>
              <input
                id="tdmt-search"
                type="search"
                className="tdmt-input"
                placeholder="e.g., Route 12, PMP-D04, EV..."
                value={filters.query}
                onChange={(e) => handleFilterChange('query', e.target.value)}
              />
            </div>

            <div className="tdmt-field">
              <label htmlFor="tdmt-filter-authority">Authority</label>
              <select
                id="tdmt-filter-authority"
                className="tdmt-select"
                value={filters.authorityId}
                onChange={(e) => handleFilterChange('authorityId', e.target.value)}
              >
                <option value="all">All authorities</option>
                {authorities.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="tdmt-field">
              <label htmlFor="tdmt-filter-district">District</label>
              <select
                id="tdmt-filter-district"
                className="tdmt-select"
                value={filters.district}
                onChange={(e) => handleFilterChange('district', e.target.value)}
              >
                <option value="all">All districts</option>
                {districts.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div className="tdmt-field">
              <label htmlFor="tdmt-filter-stage">Work Stage</label>
              <select
                id="tdmt-filter-stage"
                className="tdmt-select"
                value={filters.workStage}
                onChange={(e) => handleFilterChange('workStage', e.target.value)}
              >
                <option value="all">All work stages</option>
                {WORK_NOTICE_STAGES.map((stage) => (
                  <option key={stage} value={stage}>
                    {STAGE_LABELS[stage] || formatHumanEnum(stage)}
                  </option>
                ))}
              </select>
            </div>

            <div className="tdmt-field">
              <label htmlFor="tdmt-filter-health">Source Health</label>
              <select
                id="tdmt-filter-health"
                className="tdmt-select"
                value={filters.healthState}
                onChange={(e) => handleFilterChange('healthState', e.target.value)}
              >
                <option value="all">All health states</option>
                {Object.entries(HEALTH_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div className="tdmt-field">
              <label htmlFor="tdmt-filter-asset">Asset Category</label>
              <select
                id="tdmt-filter-asset"
                className="tdmt-select"
                value={filters.assetCategory}
                onChange={(e) => handleFilterChange('assetCategory', e.target.value)}
              >
                <option value="all">All assets</option>
                {ASSET_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {formatHumanEnum(cat)}
                  </option>
                ))}
              </select>
            </div>

            <div className="tdmt-field">
              <label htmlFor="tdmt-filter-impact">Impact Type</label>
              <select
                id="tdmt-filter-impact"
                className="tdmt-select"
                value={filters.impactType}
                onChange={(e) => handleFilterChange('impactType', e.target.value)}
              >
                <option value="all">All impact types</option>
                {IMPACT_TYPES.map((imp) => (
                  <option key={imp} value={imp}>
                    {formatHumanEnum(imp)}
                  </option>
                ))}
              </select>
            </div>

            <div className="tdmt-field" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="tdmt-btn" onClick={handleResetFilters}>
                Clear Filters
              </button>
            </div>
          </div>

          <div className="tdmt-table-wrap">
            <table className="tdmt-table">
              <caption>
                Depot Asset Maintenance &amp; Passenger Impact Records ({filteredProjects.length}{' '}
                shown)
              </caption>
              <thead>
                <tr>
                  <th scope="col">Depot &amp; Project</th>
                  <th scope="col">Asset / Contract</th>
                  <th scope="col">Work Stage</th>
                  <th scope="col">Diversion / Routes</th>
                  <th scope="col">Source Health</th>
                  <th scope="col">Last Reviewed</th>
                  <th scope="col">Inspect</th>
                </tr>
              </thead>
              <tbody>
                {filteredProjects.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="tdmt-muted">
                      No depot maintenance records match the current filters.
                    </td>
                  </tr>
                ) : (
                  filteredProjects.map((project) => (
                    <tr key={project.id}>
                      <td>
                        <strong>{project.location?.depotName || project.locationId}</strong>
                        <div className="tdmt-muted">
                          {project.location?.depotCode} · {project.location?.district}
                        </div>
                        <div>{project.title}</div>
                      </td>
                      <td>
                        <div>{formatHumanEnum(project.depotAssetInventory?.assetCategory)}</div>
                        <div className="tdmt-muted">
                          Contract: <code>{project.maintenanceContract?.contractRef}</code>
                        </div>
                      </td>
                      <td>
                        <span className={getWorkBadgeClass(project.workNoticeStage)}>
                          {STAGE_LABELS[project.workNoticeStage] || project.workNoticeStage}
                        </span>
                      </td>
                      <td>
                        <div>
                          {STAGE_LABELS[project.serviceDiversionStage] ||
                            project.serviceDiversionStage}
                        </div>
                        <div className="tdmt-muted">
                          {project.affectedRoutes?.length
                            ? project.affectedRoutes.join(', ')
                            : 'No route diversion listed'}
                        </div>
                      </td>
                      <td>
                        <span className={getHealthBadgeClass(project.health?.state)}>
                          {HEALTH_LABELS[project.health?.state] || project.health?.state}
                        </span>
                      </td>
                      <td>
                        <div>{project.provenance?.reviewedAt || '—'}</div>
                        <div className="tdmt-muted">v{project.provenance?.documentVersion}</div>
                      </td>
                      <td>
                        <button
                          type="button"
                          className={
                            selectedProject?.id === project.id
                              ? 'tdmt-btn tdmt-btn-primary'
                              : 'tdmt-btn'
                          }
                          aria-pressed={selectedProject?.id === project.id}
                          onClick={() => setSelectedProjectId(project.id)}
                        >
                          {selectedProject?.id === project.id ? 'Selected' : 'View Details'}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {selectedProject && (
            <article className="tdmt-card" aria-label="Selected depot record provenance detail">
              <div className="tdmt-meta-row">
                <span className={getLayerBadgeClass('official')}>Official Record</span>
                <span className={getWorkBadgeClass(selectedProject.workNoticeStage)}>
                  {STAGE_LABELS[selectedProject.workNoticeStage]}
                </span>
                <span className={getHealthBadgeClass(selectedProject.health?.state)}>
                  {HEALTH_LABELS[selectedProject.health?.state]}
                </span>
                <span className="tdmt-badge tdmt-badge-muted">
                  v{selectedProject.provenance?.documentVersion}
                </span>
              </div>

              <h2>{selectedProject.title}</h2>
              <p>{selectedProject.summary}</p>

              <div className="tdmt-detail-grid">
                <div>
                  <h3>Depot Asset Inventory</h3>
                  <p className="tdmt-muted">
                    Tag: <code>{selectedProject.depotAssetInventory?.assetTag}</code>
                  </p>
                  <p>
                    {selectedProject.depotAssetInventory?.assetSummary} (
                    {selectedProject.depotAssetInventory?.unitCount} units)
                  </p>
                </div>
                <div>
                  <h3>Maintenance Contract</h3>
                  <p className="tdmt-muted">
                    Ref: <code>{selectedProject.maintenanceContract?.contractRef}</code>
                  </p>
                  <p>{selectedProject.maintenanceContract?.contractScope}</p>
                  <p className="tdmt-muted">
                    Period: {selectedProject.maintenanceContract?.validFrom || '—'} to{' '}
                    {selectedProject.maintenanceContract?.validTo || 'Open / unspecified'}
                  </p>
                </div>
                <div>
                  <h3>Passenger &amp; Amenity Impact</h3>
                  <p>{selectedProject.amenityImpactSummary}</p>
                  <p className="tdmt-muted">
                    Info stage: {STAGE_LABELS[selectedProject.passengerInfoStage]}
                  </p>
                </div>
              </div>

              {selectedProject.conflicts.length > 0 && (
                <div className="tdmt-status-msg tdmt-status-error" role="alert">
                  <strong>Conflicting Official Notices Detected (Side-by-Side)</strong>
                  {selectedProject.conflicts.map((conflict) => (
                    <div key={conflict.id} style={{ marginTop: '0.5rem' }}>
                      <div>{conflict.summary}</div>
                      <div className="tdmt-conflict-grid">
                        {conflict.values.map((entry, idx) => (
                          <div key={idx} className="tdmt-conflict-box">
                            <div>
                              <strong>Reported ({conflict.field}):</strong>{' '}
                              {Array.isArray(entry.value) ? entry.value.join(', ') : entry.value}
                            </div>
                            <div className="tdmt-muted">
                              Sources: {entry.sources.join('; ')} ({entry.documentIds.join(', ')})
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {selectedProject.derivedStatus && (
                <div className="tdmt-card" style={{ marginTop: '0.85rem' }}>
                  <div className="tdmt-meta-row">
                    <span className={getLayerBadgeClass('derived')}>
                      Derived Analysis (isOfficialFinding: false)
                    </span>
                    <span className="tdmt-badge tdmt-badge-muted">
                      Traceability:{' '}
                      {selectedProject.traceability?.complete ? 'Complete' : 'Incomplete'}
                    </span>
                  </div>
                  <p>
                    <strong>Derived Summary:</strong> {selectedProject.derivedStatus.diversionSummary}
                  </p>
                  <p className="tdmt-muted">
                    {selectedProject.derivedStatus.passengerImpactSummary} · Basis:{' '}
                    {selectedProject.derivedStatus.availabilityBasis}
                  </p>
                </div>
              )}

              <h3>Linked Dated Official Notices ({selectedProject.linkedDocuments.length})</h3>
              <div className="tdmt-table-wrap">
                <table className="tdmt-table">
                  <caption>Provenance for linked official documents</caption>
                  <thead>
                    <tr>
                      <th scope="col">Notice</th>
                      <th scope="col">Type</th>
                      <th scope="col">Published</th>
                      <th scope="col">Retrieved</th>
                      <th scope="col">Reviewed</th>
                      <th scope="col">Version / Status</th>
                      <th scope="col">Source Link</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedProject.linkedDocuments.map((doc) => (
                      <tr key={doc.id}>
                        <td>
                          <strong>{doc.title}</strong>
                          <div className="tdmt-muted">{doc.summary}</div>
                        </td>
                        <td>{DOCUMENT_TYPE_LABELS[doc.documentType] || doc.documentType}</td>
                        <td>{doc.provenance?.publishedAt}</td>
                        <td>{doc.provenance?.retrievedAt}</td>
                        <td>{doc.provenance?.reviewedAt}</td>
                        <td>
                          v{doc.provenance?.documentVersion} ({doc.provenance?.retrievalStatus})
                        </td>
                        <td>
                          <a
                            className="tdmt-link"
                            href={doc.provenance?.sourceUrl}
                            target="_blank"
                            rel="noreferrer"
                          >
                            {doc.provenance?.sourceName}
                          </a>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {selectedProjectDiff && (
                <div>
                  <h3>
                    Version Change Diff (v{selectedProjectDiff.previousVersion} → v
                    {selectedProjectDiff.currentVersion})
                  </h3>
                  <div className="tdmt-table-wrap">
                    <table className="tdmt-table">
                      <caption>Field-level differences from archived revision</caption>
                      <thead>
                        <tr>
                          <th scope="col">Field</th>
                          <th scope="col">Previous (v{selectedProjectDiff.previousVersion})</th>
                          <th scope="col">Current (v{selectedProjectDiff.currentVersion})</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedProjectDiff.changes.map((ch) => (
                          <tr key={ch.field}>
                            <td>
                              <code>{ch.field}</code>
                            </td>
                            <td className="tdmt-muted">{String(ch.before ?? '—')}</td>
                            <td>{String(ch.after ?? '—')}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </article>
          )}
        </section>
      )}

      {/* TAB 2: TIMELINE */}
      {activeTab === 'timeline' && (
        <section id="panel-timeline" role="tabpanel" aria-labelledby="tab-timeline">
          <div className="tdmt-toolbar">
            <div className="tdmt-role-group">
              <label htmlFor="tdmt-timeline-project">Filter Timeline by Depot Project:</label>
              <select
                id="tdmt-timeline-project"
                className="tdmt-select"
                value={timelineProjectId}
                onChange={(e) => setTimelineProjectId(e.target.value)}
              >
                <option value="all">All depot projects</option>
                {index.enrichedProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.location?.depotCode} — {p.title}
                  </option>
                ))}
              </select>
            </div>
            <span className="tdmt-muted">{timelineEvents.length} dated events (newest first)</span>
          </div>

          <ol className="tdmt-timeline">
            {timelineEvents.map((evt) => (
              <li
                key={evt.id}
                className={`tdmt-timeline-item ${evt.isArchived ? 'is-archived' : ''}`}
              >
                <div className="tdmt-meta-row">
                  <span className={getLayerBadgeClass(evt.dataLayer)}>
                    {evt.dataLayer === 'official' ? 'Official' : 'Derived'}
                  </span>
                  {evt.lifecycleBadge && (
                    <span className={getWorkBadgeClass(evt.lifecycleBadge)}>
                      {STAGE_LABELS[evt.lifecycleBadge] || evt.lifecycleBadge}
                    </span>
                  )}
                  <span className="tdmt-badge tdmt-badge-muted">v{evt.documentVersion}</span>
                  {evt.isArchived && (
                    <span className="tdmt-badge tdmt-badge-muted">Archived Revision</span>
                  )}
                  {evt.retrievalStatus === 'unavailable' && (
                    <span className="tdmt-badge tdmt-badge-danger">Unavailable</span>
                  )}
                </div>
                <strong>{evt.title}</strong>
                <div className="tdmt-muted" style={{ marginTop: '0.25rem' }}>
                  Published: {evt.date || '—'} · Reviewed: {evt.reviewedAt || '—'} · Source:{' '}
                  {evt.sourceUrl ? (
                    <a className="tdmt-link" href={evt.sourceUrl} target="_blank" rel="noreferrer">
                      {evt.sourceName}
                    </a>
                  ) : (
                    evt.sourceName
                  )}
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* TAB 3: PUBLIC CORRECTIONS & EDITORIAL QUEUE */}
      {activeTab === 'corrections' && (
        <section id="panel-corrections" role="tabpanel" aria-labelledby="tab-corrections">
          <div className="tdmt-card">
            <div className="tdmt-meta-row">
              <span className={getLayerBadgeClass('submission')}>Public Submission Layer</span>
            </div>
            <h2>Submit a Public Record Correction Request</h2>
            <p className="tdmt-muted">
              Correction submissions are queued separately for editorial review and never directly
              overwrite official records. Do not enter personal phone numbers, emails, Aadhaar, or
              individual names — sensitive patterns are automatically redacted.
            </p>

            {corrFeedback && (
              <div
                className={`tdmt-status-msg ${corrFeedback.type === 'error' ? 'tdmt-status-error' : 'tdmt-status-ok'}`}
                role="alert"
              >
                {corrFeedback.text}
              </div>
            )}

            <form className="tdmt-form-grid" onSubmit={handleCorrectionSubmit}>
              <div className="tdmt-row-split">
                <div className="tdmt-field">
                  <label htmlFor="corr-target">Target Depot / Notice Record</label>
                  <select
                    id="corr-target"
                    className="tdmt-select"
                    value={corrTargetId}
                    onChange={(e) => setCorrTargetId(e.target.value)}
                  >
                    {index.enrichedProjects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.location?.depotCode} — {p.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="tdmt-field">
                  <label htmlFor="corr-category">Correction Category</label>
                  <select
                    id="corr-category"
                    className="tdmt-select"
                    value={corrCategory}
                    onChange={(e) => setCorrCategory(e.target.value)}
                  >
                    {CORRECTION_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {formatHumanEnum(cat)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="tdmt-field">
                <label htmlFor="corr-summary">Short Summary (min 10 chars)</label>
                <input
                  id="corr-summary"
                  className="tdmt-input"
                  value={corrSummary}
                  onChange={(e) => setCorrSummary(e.target.value)}
                  placeholder="Describe the discrepancy in the depot notice or diversion"
                />
              </div>

              <div className="tdmt-field">
                <label htmlFor="corr-details">Details (min 15 chars, PII auto-redacted)</label>
                <textarea
                  id="corr-details"
                  className="tdmt-textarea"
                  value={corrDetails}
                  onChange={(e) => setCorrDetails(e.target.value)}
                  placeholder="Reference the official bulletin date, depot bay, or route board observed..."
                />
              </div>

              <div className="tdmt-field">
                <label htmlFor="corr-ref-url">Supporting HTTPS URL (optional)</label>
                <input
                  id="corr-ref-url"
                  className="tdmt-input"
                  value={corrRefUrl}
                  onChange={(e) => setCorrRefUrl(e.target.value)}
                  placeholder="https://pmpml.gov.in/..."
                />
              </div>

              <div>
                <button type="submit" className="tdmt-btn tdmt-btn-primary">
                  Queue Correction Request
                </button>
              </div>
            </form>
          </div>

          <div className="tdmt-card">
            <h2>Editorial Correction Queue</h2>
            {!canViewQueue ? (
              <p className="tdmt-muted">
                Access boundary: Switch Preview Role to <strong>Contributor</strong> or higher to
                inspect the editorial correction queue. Triage requires{' '}
                <strong>Editorial Reviewer</strong> or higher.
              </p>
            ) : (
              <div className="tdmt-table-wrap">
                <table className="tdmt-table">
                  <caption>Queued public submissions ({correctionQueue.length})</caption>
                  <thead>
                    <tr>
                      <th scope="col">ID / Target</th>
                      <th scope="col">Category &amp; Summary</th>
                      <th scope="col">Status</th>
                      <th scope="col">Reviewer Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {correctionQueue.map((item) => (
                      <tr key={item.id}>
                        <td>
                          <code>{item.id}</code>
                          <div className="tdmt-muted">{item.targetRecordId}</div>
                        </td>
                        <td>
                          <strong>{item.summary}</strong>
                          <div className="tdmt-muted">{formatHumanEnum(item.category)}</div>
                          <p style={{ margin: '0.3rem 0' }}>{item.details}</p>
                          {item.redactionApplied && (
                            <span className="tdmt-badge tdmt-badge-warning">PII Redacted</span>
                          )}
                        </td>
                        <td>
                          <span className={getLayerBadgeClass('submission')}>
                            {formatHumanEnum(item.status)}
                          </span>
                          {item.reviewerNote && (
                            <div className="tdmt-muted" style={{ marginTop: '0.25rem' }}>
                              Note: {item.reviewerNote}
                            </div>
                          )}
                        </td>
                        <td>
                          {canTriage ? (
                            <div style={{ display: 'grid', gap: '0.4rem' }}>
                              <input
                                className="tdmt-input"
                                aria-label={`Reviewer note for ${item.id}`}
                                placeholder="Reviewer note..."
                                value={reviewerNotes[item.id] || ''}
                                onChange={(e) =>
                                  setReviewerNotes((prev) => ({
                                    ...prev,
                                    [item.id]: e.target.value,
                                  }))
                                }
                              />
                              <div className="tdmt-actions">
                                <button
                                  type="button"
                                  className="tdmt-btn"
                                  onClick={() => handleCorrectionTransition(item, 'under_review')}
                                  disabled={item.status === 'under_review'}
                                >
                                  Under Review
                                </button>
                                <button
                                  type="button"
                                  className="tdmt-btn"
                                  onClick={() => handleCorrectionTransition(item, 'needs_evidence')}
                                  disabled={item.status === 'needs_evidence'}
                                >
                                  Needs Evidence
                                </button>
                                {canVerify && (
                                  <button
                                    type="button"
                                    className="tdmt-btn tdmt-btn-primary"
                                    onClick={() =>
                                      handleCorrectionTransition(item, 'verified_for_draft')
                                    }
                                    disabled={
                                      item.status === 'submitted' ||
                                      item.status === 'verified_for_draft'
                                    }
                                  >
                                    Verify for Draft
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="tdmt-btn"
                                  onClick={() => handleCorrectionTransition(item, 'rejected')}
                                  disabled={item.status === 'rejected'}
                                >
                                  Reject
                                </button>
                              </div>
                            </div>
                          ) : (
                            <span className="tdmt-muted">Read-only (reviewer role required)</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {canViewAudit && (
            <div className="tdmt-card">
              <h3>Editorial Audit Log (Derived Layer)</h3>
              <ul style={{ margin: 0, paddingLeft: '1.25rem' }}>
                {auditLog.map((entry) => (
                  <li key={entry.id} style={{ marginBottom: '0.35rem' }}>
                    <code>{entry.timestamp}</code> · <strong>{entry.actorRole}</strong> ·{' '}
                    <code>{entry.action}</code> ({entry.targetId}): {entry.note}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {/* TAB 4: INGESTION & VERSIONS */}
      {activeTab === 'ingestion' && (
        <section id="panel-ingestion" role="tabpanel" aria-labelledby="tab-ingestion">
          <div className="tdmt-card">
            <h2>Validated Ingestion, Deduplication &amp; Schema Migration Sandbox</h2>
            <p className="tdmt-muted">
              Validates all 6 entity types, semantic version supersession, legacy v0.9.0 → v1.0.0
              migration, HTTPS <code>.gov.in</code> / <code>.nic.in</code> official URLs,
              service-impact notice traceability, forbidden PII keys, and forbidden fabricated
              live-status keys.
            </p>

            {!canIngest ? (
              <div className="tdmt-status-msg tdmt-status-error" role="alert">
                Access boundary: Current role <strong>{ROLE_LABELS[effectiveRole]}</strong> cannot
                run ingestion batches. Switch Preview Role to <strong>Editor</strong> or{' '}
                <strong>Maintainer</strong> to test ingestion locally.
              </div>
            ) : (
              <div className="tdmt-form-grid" style={{ maxWidth: '100%' }}>
                <div className="tdmt-field" style={{ maxWidth: 460 }}>
                  <label htmlFor="ingestion-preset">Load Sample Batch</label>
                  <select
                    id="ingestion-preset"
                    className="tdmt-select"
                    value={ingestionPreset}
                    onChange={(e) => handlePresetChange(e.target.value)}
                  >
                    {Object.entries(SAMPLE_INGESTION_PRESETS).map(([key, preset]) => (
                      <option key={key} value={key}>
                        {preset.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="tdmt-field">
                  <label htmlFor="ingestion-json">Incoming JSON Record Array</label>
                  <textarea
                    id="ingestion-json"
                    className="tdmt-textarea tdmt-code"
                    style={{ minHeight: 240 }}
                    value={ingestionJson}
                    onChange={(e) => setIngestionJson(e.target.value)}
                  />
                </div>

                <div className="tdmt-actions">
                  <button
                    type="button"
                    className="tdmt-btn tdmt-btn-primary"
                    onClick={handleRunIngestion}
                  >
                    Validate &amp; Run Ingestion Batch
                  </button>
                </div>

                {ingestionError && (
                  <div className="tdmt-status-msg tdmt-status-error" role="alert">
                    {ingestionError}
                  </div>
                )}

                {ingestionReport && (
                  <div className="tdmt-card" style={{ marginTop: '0.5rem' }}>
                    <h3>Ingestion Batch Report</h3>
                    <div className="tdmt-meta-row">
                      <span className="tdmt-badge tdmt-badge-healthy">
                        Added: {ingestionReport.added.length}
                      </span>
                      <span className="tdmt-badge tdmt-badge-planned">
                        Superseded: {ingestionReport.superseded.length}
                      </span>
                      <span className="tdmt-badge tdmt-badge-official">
                        Migrated: {ingestionReport.migrated.length}
                      </span>
                      <span className="tdmt-badge tdmt-badge-muted">
                        Duplicates: {ingestionReport.duplicates.length}
                      </span>
                      <span className="tdmt-badge tdmt-badge-danger">
                        Rejected: {ingestionReport.rejected.length}
                      </span>
                    </div>
                    {ingestionReport.rejected.length > 0 && (
                      <ul>
                        {ingestionReport.rejected.map((rej, idx) => (
                          <li key={idx}>
                            <code>{rej.id}</code>: {rej.errors.join(' | ')}
                          </li>
                        ))}
                      </ul>
                    )}
                    {ingestionReport.superseded.length > 0 && (
                      <ul>
                        {ingestionReport.superseded.map((sup, idx) => (
                          <li key={idx}>
                            <code>{sup.id}</code> superseded v{sup.fromVersion} → v{sup.toVersion}{' '}
                            (prior snapshot archived).
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {/* TAB 5: GOVERNANCE & DOCS */}
      {activeTab === 'governance' && (
        <section id="panel-governance" role="tabpanel" aria-labelledby="tab-governance">
          <div className="tdmt-table-wrap">
            <table className="tdmt-table">
              <caption>Update Frequency &amp; Source Maintenance Schedule</caption>
              <thead>
                <tr>
                  <th scope="col">Source Type</th>
                  <th scope="col">Update Cadence</th>
                  <th scope="col">Owner</th>
                </tr>
              </thead>
              <tbody>
                {GOVERNANCE_DOCS.updateFrequency.map((row) => (
                  <tr key={row.sourceType}>
                    <td>
                      <strong>{row.sourceType}</strong>
                    </td>
                    <td>{row.cadence}</td>
                    <td>{row.owner}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="tdmt-card">
            <h2>Source Limitations</h2>
            <ul>
              {GOVERNANCE_DOCS.sourceLimitations.map((item, idx) => (
                <li key={idx} style={{ marginBottom: '0.4rem' }}>
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div className="tdmt-table-wrap">
            <table className="tdmt-table">
              <caption>Maintenance Ownership</caption>
              <tbody>
                <tr>
                  <th scope="row">Primary Maintainers</th>
                  <td>{GOVERNANCE_DOCS.ownership.primaryMaintainers}</td>
                </tr>
                <tr>
                  <th scope="row">Editorial Review Role</th>
                  <td>{GOVERNANCE_DOCS.ownership.editorialReviewRole}</td>
                </tr>
                <tr>
                  <th scope="row">Schema Steward</th>
                  <td>{GOVERNANCE_DOCS.ownership.schemaSteward}</td>
                </tr>
                <tr>
                  <th scope="row">Escalation Channel</th>
                  <td>{GOVERNANCE_DOCS.ownership.escalationChannel}</td>
                </tr>
                <tr>
                  <th scope="row">Audit Cadence</th>
                  <td>{GOVERNANCE_DOCS.ownership.auditCadence}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
