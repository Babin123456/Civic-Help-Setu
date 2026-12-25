import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ALLOWED_UNITS,
  DOCUMENT_TYPE_LABELS,
  FACILITY_TYPE_LABELS,
  FRESHNESS_LABELS,
  FRESHNESS_STATUS,
  PROVENANCE,
  PROVENANCE_LABELS,
  formatQuantity,
} from './models.js';
import { MSW_CONTRACT_DATASET } from './dataset.js';
import {
  assessSourceHealth,
  validateIngestionRecord,
} from './ingestion.js';
import {
  ALLOWED_EDITORIAL_TRANSITIONS,
  EDITORIAL_STATUS_LABELS,
  PRIVACY_SECURITY_CONTROLS,
  RETENTION_POLICY,
  buildAccessibleSummaryText,
  buildCsvExport,
  buildJsonExport,
  createCommunityObservation,
  createCorrectionRequest,
  transitionEditorialReview,
} from './governance.js';
import {
  DEFAULT_FILTERS,
  buildComparisonRows,
  buildTimelineEvents,
  filterContractRecords,
  getFilterOptions,
  summarizeExplorerMetrics,
} from './explorerEngine.js';
import {
  clearLocalExplorerState,
  loadLocalExplorerState,
  saveLocalExplorerState,
} from './storage.js';
import './explorer.css';

const TABS = [
  { id: 'contracts', label: 'Contracts & Facilities' },
  { id: 'comparison', label: 'Comparison Table' },
  { id: 'timeline', label: 'Timeline & Versions' },
  { id: 'community', label: 'Community Submissions' },
  { id: 'health', label: 'Source Health & Ingestion' },
  { id: 'editorial', label: 'Editorial Review & Corrections' },
  { id: 'privacy', label: 'Privacy, Security & Retention' },
];

const SAMPLE_INGESTION_JSON = JSON.stringify(
  {
    id: 'disc-sample-2026-12',
    provenance: 'official',
    contractId: 'ctr-mh-pmc-2024-01',
    assetId: 'asset-pune-compost-01',
    documentId: 'doc-pmc-disc-2026-10',
    reportingPeriodId: '2026-12',
    lastVerifiedDate: '2026-12-25',
    metrics: [
      { metric: 'Average daily waste processed', value: 448, unit: 'TPD' },
    ],
  },
  null,
  2,
);

function downloadTextFile(filename, content, mimeType) {
  if (typeof window === 'undefined' || typeof Blob === 'undefined') return false;
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 500);
  return true;
}

function ProvenanceBadge({ provenance }) {
  const safeKey = PROVENANCE_LABELS[provenance] ? provenance : PROVENANCE.OFFICIAL;
  return (
    <span className={`msw-badge msw-badge-${safeKey}`}>
      {PROVENANCE_LABELS[safeKey]}
    </span>
  );
}

function StatusBadge({ status, label }) {
  return (
    <span className={`msw-badge msw-status-${status}`}>
      {label || FRESHNESS_LABELS[status] || EDITORIAL_STATUS_LABELS[status] || status}
    </span>
  );
}

export default function MswContractPerformanceExplorer({
  initialDataset = MSW_CONTRACT_DATASET,
}) {
  const [activeTab, setActiveTab] = useState('contracts');
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [selectedContractId, setSelectedContractId] = useState('');
  const [localState, setLocalState] = useState(() => loadLocalExplorerState());
  const [announcement, setAnnouncement] = useState('');
  const [exportMessage, setExportMessage] = useState('');

  // Community observation form state
  const [obsForm, setObsForm] = useState({
    contractId: initialDataset.contracts[0]?.id || '',
    category: 'odour_or_air',
    observedDate: initialDataset.asOfDate || '2026-12-25',
    value: '',
    unit: 'days',
    summary: '',
    sourceNote: 'Resident visual observation (local draft)',
  });
  const [obsFeedback, setObsFeedback] = useState('');

  // Correction request form state
  const [corrForm, setCorrForm] = useState({
    entityType: 'performanceDisclosure',
    entityId: 'disc-pmc-2026-11',
    contractId: initialDataset.contracts[0]?.id || '',
    field: 'Average daily waste processed',
    currentValue: '446',
    proposedValue: '',
    unit: 'TPD',
    reportingPeriodId: '2026-11',
    sourceUrl: '',
    submitterType: 'resident',
    rationale: '',
  });
  const [corrFeedback, setCorrFeedback] = useState('');

  // Editorial note draft per review case
  const [reviewNotes, setReviewNotes] = useState({});

  // Ingestion payload validator state
  const [ingestionType, setIngestionType] = useState('performanceDisclosure');
  const [ingestionInput, setIngestionInput] = useState(SAMPLE_INGESTION_JSON);
  const [ingestionResult, setIngestionResult] = useState(null);

  const mergedDataset = useMemo(() => {
    const mergedReviews = (initialDataset.editorialReviews || []).map((review) => {
      const override = localState.editorialReviewOverrides?.[review.id];
      return override ? override : review;
    });
    return {
      ...initialDataset,
      communityObservations: [
        ...(initialDataset.communityObservations || []),
        ...(localState.communityObservations || []),
      ],
      correctionRequests: [
        ...(initialDataset.correctionRequests || []),
        ...(localState.correctionRequests || []),
      ],
      editorialReviews: mergedReviews,
    };
  }, [initialDataset, localState]);

  const filterOptions = useMemo(() => getFilterOptions(mergedDataset), [mergedDataset]);
  const filteredEntries = useMemo(
    () => filterContractRecords(mergedDataset, filters),
    [mergedDataset, filters],
  );
  const comparisonRows = useMemo(
    () => buildComparisonRows(filteredEntries, filters),
    [filteredEntries, filters],
  );
  const healthReport = useMemo(
    () => assessSourceHealth(mergedDataset),
    [mergedDataset],
  );
  const summary = useMemo(
    () =>
      summarizeExplorerMetrics(
        filteredEntries,
        comparisonRows,
        mergedDataset.editorialReviews,
        mergedDataset.communityObservations,
      ),
    [filteredEntries, comparisonRows, mergedDataset.editorialReviews, mergedDataset.communityObservations],
  );

  const timelineEvents = useMemo(() => {
    const ids = selectedContractId
      ? [selectedContractId]
      : filteredEntries.map((entry) => entry.contract.id);
    return buildTimelineEvents(mergedDataset, ids);
  }, [mergedDataset, filteredEntries, selectedContractId]);

  const filteredCommunity = useMemo(() => {
    const allowedIds = new Set(filteredEntries.map((e) => e.contract.id));
    return mergedDataset.communityObservations.filter((obs) => {
      if (allowedIds.size > 0 && !allowedIds.has(obs.contractId)) return false;
      if (filters.reportingPeriodId && obs.reportingPeriodId !== filters.reportingPeriodId) return false;
      return true;
    });
  }, [mergedDataset.communityObservations, filteredEntries, filters.reportingPeriodId]);

  const updateFilter = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  const resetFilters = () => {
    setFilters(DEFAULT_FILTERS);
    setSelectedContractId('');
    setAnnouncement('All filters cleared.');
  };

  const handleExportCsv = () => {
    const csv = buildCsvExport(comparisonRows, [
      { label: 'Contract Code', key: 'contractCode' },
      { label: 'Authority', key: 'authorityName' },
      { label: 'State', key: 'state' },
      { label: 'District', key: 'district' },
      { label: 'Facility', key: 'facilityName' },
      { label: 'Reporting Period', key: 'reportingPeriodId' },
      { label: 'Metric', key: 'metric' },
      { label: 'Target Value', key: 'targetValue' },
      { label: 'Target Unit', key: 'targetUnit' },
      { label: 'Official Disclosed Value', key: 'disclosedValue' },
      { label: 'Official Disclosed Unit', key: 'disclosedUnit' },
      { label: 'Inspection Value', key: 'inspectionValue' },
      { label: 'Inspection Unit', key: 'inspectionUnit' },
      { label: 'Delta vs Target', key: 'deltaFromTarget' },
      { label: 'Disclosure vs Inspection Delta', key: 'disclosureVsInspectionDelta' },
      { label: 'Data Status', key: 'status' },
      { label: 'Provenance', key: 'provenance' },
      { label: 'Source URL', key: 'sourceUrl' },
      { label: 'Last Verified Date', key: 'lastVerifiedDate' },
      { label: 'SHA-256 Checksum', key: 'checksum' },
    ]);
    downloadTextFile('msw-contract-comparisons.csv', csv, 'text/csv;charset=utf-8');
    setExportMessage(`Prepared CSV export with ${comparisonRows.length} derived comparison rows (community data excluded).`);
    setAnnouncement(`Exported ${comparisonRows.length} comparison rows as CSV.`);
  };

  const handleExportJson = () => {
    const json = buildJsonExport({
      dataset: mergedDataset,
      comparisons: comparisonRows,
      healthReport,
      filters,
    });
    downloadTextFile('msw-contract-disclosure-bundle.json', json, 'application/json;charset=utf-8');
    setExportMessage('Prepared structured JSON export separating officialData, derivedComparisons, and communitySubmissions.');
    setAnnouncement('Exported disclosure bundle as JSON.');
  };

  const handleExportText = () => {
    const text = buildAccessibleSummaryText({
      summary,
      comparisons: comparisonRows,
      communityCount: filteredCommunity.length,
      healthReport,
    });
    downloadTextFile('msw-contract-accessible-summary.txt', text, 'text/plain;charset=utf-8');
    setExportMessage('Prepared plain-text accessible summary.');
    setAnnouncement('Exported accessible plain-text summary.');
  };

  const handleCommunitySubmit = (event) => {
    event.preventDefault();
    setObsFeedback('');
    try {
      const targetContract = mergedDataset.contracts.find((c) => c.id === obsForm.contractId);
      const record = createCommunityObservation({
        contractId: obsForm.contractId,
        assetId: targetContract?.assetId || null,
        locationId: targetContract?.locationId || null,
        category: obsForm.category,
        observedDate: obsForm.observedDate,
        value: obsForm.value === '' ? null : obsForm.value,
        unit: obsForm.value === '' ? null : obsForm.unit,
        summary: obsForm.summary,
        sourceNote: obsForm.sourceNote,
      });
      const next = {
        ...localState,
        communityObservations: [record, ...localState.communityObservations],
      };
      setLocalState(next);
      saveLocalExplorerState(next);
      setObsForm((prev) => ({ ...prev, value: '', summary: '' }));
      const redactionNote = record.redactionsApplied.length > 0
        ? ` PII redactions applied (${record.redactionsApplied.map((r) => `${r.count}× ${r.type}`).join(', ')}); placed in held_sensitive status.`
        : '';
      setObsFeedback(`Saved locally as Community-Submitted (kept separate from official metrics).${redactionNote}`);
      setAnnouncement('Community observation saved locally.');
    } catch (error) {
      setObsFeedback(`Could not save observation: ${error.message}`);
    }
  };

  const handleCorrectionSubmit = (event) => {
    event.preventDefault();
    setCorrFeedback('');
    try {
      const req = createCorrectionRequest({
        ...corrForm,
        submittedAt: initialDataset.asOfDate || '2026-12-25',
      });
      const next = {
        ...localState,
        correctionRequests: [req, ...localState.correctionRequests],
      };
      setLocalState(next);
      saveLocalExplorerState(next);
      setCorrForm((prev) => ({ ...prev, proposedValue: '', rationale: '', sourceUrl: '' }));
      setCorrFeedback(`Correction request ${req.id} recorded in pending_review queue (local browser storage only).`);
      setAnnouncement('Correction request submitted to local review queue.');
    } catch (error) {
      setCorrFeedback(`Could not submit correction: ${error.message}`);
    }
  };

  const handleReviewTransition = (reviewCase, nextStatus) => {
    try {
      const updated = transitionEditorialReview(reviewCase, {
        nextStatus,
        reviewerRole: 'local_reviewer',
        resolutionNote: reviewNotes[reviewCase.id] || '',
        decidedAt: initialDataset.asOfDate || '2026-12-25',
      });
      const next = {
        ...localState,
        editorialReviewOverrides: {
          ...(localState.editorialReviewOverrides || {}),
          [reviewCase.id]: updated,
        },
      };
      setLocalState(next);
      saveLocalExplorerState(next);
      setReviewNotes((prev) => ({ ...prev, [reviewCase.id]: '' }));
      setAnnouncement(`Review case ${reviewCase.id} updated to ${EDITORIAL_STATUS_LABELS[nextStatus]}.`);
    } catch (error) {
      setAnnouncement(`Transition blocked: ${error.message}`);
    }
  };

  const handleValidateIngestion = () => {
    try {
      const parsed = JSON.parse(ingestionInput);
      const context = {
        contractsById: new Map(mergedDataset.contracts.map((c) => [c.id, c])),
        assetsById: new Map(mergedDataset.assets.map((a) => [a.id, a])),
        documentsById: new Map(mergedDataset.documents.map((d) => [d.id, d])),
      };
      const result = validateIngestionRecord(ingestionType, parsed, context);
      setIngestionResult(result);
      setAnnouncement(result.valid ? 'Ingestion payload passed validation.' : 'Ingestion payload has validation errors.');
    } catch (error) {
      setIngestionResult({
        valid: false,
        errors: [`Invalid JSON syntax: ${error.message}`],
        warnings: [],
      });
    }
  };

  const handleClearLocalData = () => {
    clearLocalExplorerState();
    setLocalState({
      schemaVersion: initialDataset.schemaVersion,
      communityObservations: [],
      correctionRequests: [],
      editorialReviewOverrides: {},
    });
    setAnnouncement('Cleared all local community observations, corrections, and review overrides.');
  };

  return (
    <main className="msw-page">
      <Link to="/learn" className="msw-breadcrumb">
        ← Back to Civic Learning Tools
      </Link>

      <header className="msw-header">
        <span className="msw-kicker">NSOC26 • Issue #5635 • Public Disclosure Explorer</span>
        <h1>Public State Municipal Solid Waste Processing Contract Performance Disclosure Explorer</h1>
        <p className="msw-subtitle">
          Link municipal waste-processing contract service scopes, facilities, monthly performance
          disclosures, inspection findings, corrective notices, source checksums, and editorial
          reviews in one transparent explorer. Illustrative structured records are paired with
          official SWM Rules 2016 / MoHUA / CPCB / SPCB portal references for independent checking.
        </p>
      </header>

      <section className="msw-guardrail" aria-label="Scope and non-verdict notice">
        <strong>Out of scope: No official certification, legal entitlement decision, or automatic compliance verdict</strong>
        <p>
          This explorer presents official records, derived arithmetic comparisons, and separate
          community-submitted observations side by side. It never declares a facility compliant,
          non-compliant, certified, or liable for penalties, and it does not transmit government
          transactions. Every material row shows its source provenance and last-verified date.
        </p>
      </section>

      <section className="msw-legend" aria-label="Provenance legend">
        <strong>Provenance Legend:</strong>
        <span><ProvenanceBadge provenance={PROVENANCE.OFFICIAL} /> Sourced from ULB / SPCB / statutory portals</span>
        <span><ProvenanceBadge provenance={PROVENANCE.DERIVED} /> Computed deltas preserving exact units</span>
        <span><ProvenanceBadge provenance={PROVENANCE.COMMUNITY} /> Resident observations (never merged into official totals)</span>
      </section>

      <div className="sr-only" role="status" aria-live="polite">{announcement}</div>

      <section className="msw-kpi-grid" aria-label="Neutral coverage summary">
        <div className="msw-kpi-card">
          <span className="msw-kpi-value">{summary.contractCount}</span>
          <span className="msw-kpi-label">Contracts shown</span>
        </div>
        <div className="msw-kpi-card">
          <span className="msw-kpi-value">{summary.currentCount}</span>
          <span className="msw-kpi-label">Current reporting periods</span>
        </div>
        <div className="msw-kpi-card">
          <span className="msw-kpi-value">{summary.staleCount}</span>
          <span className="msw-kpi-label">Stale reporting periods</span>
        </div>
        <div className="msw-kpi-card">
          <span className="msw-kpi-value">{summary.missingCount}</span>
          <span className="msw-kpi-label">Missing disclosures</span>
        </div>
        <div className="msw-kpi-card">
          <span className="msw-kpi-value">{summary.conflictingCount}</span>
          <span className="msw-kpi-label">Conflicting periods</span>
        </div>
        <div className="msw-kpi-card">
          <span className="msw-kpi-value">{summary.openReviewCount}</span>
          <span className="msw-kpi-label">Open editorial reviews</span>
        </div>
        <div className="msw-kpi-card">
          <span className="msw-kpi-value">{summary.communityCount}</span>
          <span className="msw-kpi-label">Community items (separate)</span>
        </div>
      </section>

      <section className="msw-panel" aria-label="Search and filters">
        <h2>Search &amp; Jurisdiction Filters</h2>
        <div className="msw-filter-grid">
          <div className="msw-field">
            <label htmlFor="msw-search">Search contract, facility, ward</label>
            <input
              id="msw-search"
              type="search"
              placeholder="e.g., composting, MRF, Ward 14"
              value={filters.search}
              onChange={(e) => updateFilter('search', e.target.value)}
            />
          </div>
          <div className="msw-field">
            <label htmlFor="msw-state">State</label>
            <select id="msw-state" value={filters.state} onChange={(e) => updateFilter('state', e.target.value)}>
              <option value="">All states</option>
              {filterOptions.states.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div className="msw-field">
            <label htmlFor="msw-district">District</label>
            <select id="msw-district" value={filters.district} onChange={(e) => updateFilter('district', e.target.value)}>
              <option value="">All districts</option>
              {filterOptions.districts.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>
          <div className="msw-field">
            <label htmlFor="msw-ward">Ward</label>
            <input
              id="msw-ward"
              type="text"
              placeholder="e.g., Ward 14"
              value={filters.ward}
              onChange={(e) => updateFilter('ward', e.target.value)}
            />
          </div>
          <div className="msw-field">
            <label htmlFor="msw-authority">Authority</label>
            <select id="msw-authority" value={filters.authorityId} onChange={(e) => updateFilter('authorityId', e.target.value)}>
              <option value="">All authorities</option>
              {filterOptions.authorities.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </div>
          <div className="msw-field">
            <label htmlFor="msw-facility-type">Facility type</label>
            <select id="msw-facility-type" value={filters.facilityType} onChange={(e) => updateFilter('facilityType', e.target.value)}>
              <option value="">All types</option>
              {filterOptions.facilityTypes.map((ft) => (
                <option key={ft} value={ft}>{FACILITY_TYPE_LABELS[ft] || ft}</option>
              ))}
            </select>
          </div>
          <div className="msw-field">
            <label htmlFor="msw-period">Reporting period</label>
            <select id="msw-period" value={filters.reportingPeriodId} onChange={(e) => updateFilter('reportingPeriodId', e.target.value)}>
              <option value="">All periods</option>
              {filterOptions.reportingPeriods.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
          <div className="msw-field">
            <label htmlFor="msw-status">Data status</label>
            <select id="msw-status" value={filters.freshnessStatus} onChange={(e) => updateFilter('freshnessStatus', e.target.value)}>
              <option value="">All statuses</option>
              {Object.values(FRESHNESS_STATUS).map((st) => (
                <option key={st} value={st}>{FRESHNESS_LABELS[st]}</option>
              ))}
            </select>
          </div>
          <div className="msw-field">
            <label htmlFor="msw-provenance">Provenance filter</label>
            <select id="msw-provenance" value={filters.provenance} onChange={(e) => updateFilter('provenance', e.target.value)}>
              <option value="">All provenance classes</option>
              <option value={PROVENANCE.OFFICIAL}>Official records</option>
              <option value={PROVENANCE.DERIVED}>Derived comparisons</option>
              <option value={PROVENANCE.COMMUNITY}>Contracts with community items</option>
            </select>
          </div>
        </div>

        <div className="msw-filter-actions">
          <label className="msw-checkbox">
            <input
              type="checkbox"
              checked={filters.onlyConflicts}
              onChange={(e) => updateFilter('onlyConflicts', e.target.checked)}
            />
            Conflicting data only
          </label>
          <label className="msw-checkbox">
            <input
              type="checkbox"
              checked={filters.onlyWithNotices}
              onChange={(e) => updateFilter('onlyWithNotices', e.target.checked)}
            />
            With corrective notices
          </label>
          <button type="button" className="msw-btn" onClick={resetFilters}>
            Reset filters
          </button>
        </div>
      </section>

      <div className="msw-toolbar">
        <div className="msw-btn-group" role="group" aria-label="Accessible exports">
          <button type="button" className="msw-btn" onClick={handleExportCsv}>
            Export CSV (Formula-Safe)
          </button>
          <button type="button" className="msw-btn" onClick={handleExportJson}>
            Export JSON (Separated Provenance)
          </button>
          <button type="button" className="msw-btn" onClick={handleExportText}>
            Export Plain-Text Summary
          </button>
        </div>
        <span className="msw-status-line">
          As of {mergedDataset.asOfDate} • Schema v{mergedDataset.schemaVersion}
          {exportMessage ? ` • ${exportMessage}` : ''}
        </span>
      </div>

      <nav className="msw-tablist" role="tablist" aria-label="Explorer sections">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            id={`tab-${tab.id}`}
            type="button"
            role="tab"
            className="msw-tab"
            aria-selected={activeTab === tab.id}
            aria-controls={`panel-${tab.id}`}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {activeTab === 'contracts' && (
        <section id="panel-contracts" role="tabpanel" aria-labelledby="tab-contracts">
          <h2>Contracts, Facilities &amp; Provenance Records ({filteredEntries.length})</h2>
          {filteredEntries.length === 0 ? (
            <div className="msw-callout">No contracts match the active filters. Reset filters to inspect all states.</div>
          ) : (
            filteredEntries.map((entry) => (
              <article key={entry.contract.id} className="msw-contract-card">
                <div className="msw-contract-head">
                  <div>
                    <div className="msw-chip-row">
                      <ProvenanceBadge provenance={entry.contract.provenance} />
                      <StatusBadge status={entry.overallDataStatus} />
                      <span className="msw-muted">{entry.contract.contractCode}</span>
                    </div>
                    <h3 className="msw-contract-title">{entry.contract.title}</h3>
                  </div>
                  <button
                    type="button"
                    className="msw-btn"
                    onClick={() => {
                      setSelectedContractId(entry.contract.id);
                      setActiveTab('timeline');
                    }}
                  >
                    View Timeline &amp; Versions
                  </button>
                </div>

                <p className="msw-muted">{entry.contract.serviceScope}</p>

                <div className="msw-meta-grid">
                  <div>
                    <strong>Authority:</strong> {entry.authority?.name || 'Unknown'}
                    <br />
                    <span className="msw-muted">Regulator: {entry.authority?.regulatorRef}</span>
                  </div>
                  <div>
                    <strong>Facility / Programme:</strong> {entry.asset?.name}
                    <br />
                    <span className="msw-muted">
                      {FACILITY_TYPE_LABELS[entry.asset?.facilityType]} • Design: {formatQuantity(entry.asset?.designCapacity)}
                    </span>
                  </div>
                  <div>
                    <strong>Jurisdiction &amp; Wards:</strong> {entry.location?.district}, {entry.location?.state}
                    <br />
                    <span className="msw-muted">
                      {entry.location?.zone} • {(entry.location?.wards || []).join(', ')}
                    </span>
                    <br />
                    <span className="msw-mono">Key: {entry.location?.jurisdictionKey}</span>
                  </div>
                  <div>
                    <strong>Term &amp; Last Verified:</strong> {entry.contract.startDate} → {entry.contract.endDate}
                    <br />
                    <span className="msw-muted">
                      Last verified: {entry.contract.lastVerifiedDate} • Cadence: {entry.contract.reportingCadence}
                    </span>
                    <br />
                    <a
                      href={entry.contract.sourceUrl}
                      className="msw-source-link"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Official Framework Portal ↗
                    </a>
                  </div>
                </div>

                <h3>Contract Service Targets (Units Preserved)</h3>
                <div className="msw-chip-row">
                  {entry.contract.serviceTargets.map((target) => (
                    <span key={target.metric} className="msw-badge msw-badge-official">
                      {target.metric}: {target.value} {target.unit}
                    </span>
                  ))}
                </div>

                <h3>Reporting Period Coverage</h3>
                <div className="msw-chip-row">
                  {entry.periods.map((period) => (
                    <span key={period.id} className={`msw-badge msw-status-${period.status}`}>
                      {period.periodId}: {FRESHNESS_LABELS[period.status]} (checked {period.lastCheckedDate})
                    </span>
                  ))}
                </div>

                {entry.notices.length > 0 && (
                  <>
                    <h3>Corrective Notices ({entry.notices.length})</h3>
                    <ul className="msw-doc-list">
                      {entry.notices.map((notice) => (
                        <li key={notice.id} className="msw-doc-item">
                          <strong>{notice.officialNoticeStatus}</strong> — Issued {notice.issuedDate}, Due {notice.dueDate} • Last verified {notice.lastVerifiedDate}
                          <div>{notice.directiveText}</div>
                        </li>
                      ))}
                    </ul>
                  </>
                )}

                <h3>Indexed Official Source Documents &amp; Checksums ({entry.documents.length})</h3>
                <ul className="msw-doc-list">
                  {entry.documents.map((doc) => (
                    <li key={doc.id} className="msw-doc-item">
                      <div className="msw-chip-row">
                        <ProvenanceBadge provenance={doc.provenance} />
                        <StatusBadge status={doc.freshnessStatus} />
                        <strong>{doc.title}</strong>
                        <span className="msw-muted">
                          ({DOCUMENT_TYPE_LABELS[doc.docType] || doc.docType} • v{doc.version || doc.versionHistory?.length || 1})
                        </span>
                      </div>
                      <div className="msw-muted">
                        Retrieved: {doc.retrievedAt} • Last verified: {doc.lastVerifiedDate} •{' '}
                        <a href={doc.sourceUrl} className="msw-source-link" target="_blank" rel="noopener noreferrer">
                          {doc.sourceUrl} ↗
                        </a>
                      </div>
                      <div className="msw-mono">
                        SHA-256: {doc.checksum || `Unavailable (${doc.checksumUnavailableReason || 'not captured'})`}
                      </div>
                    </li>
                  ))}
                </ul>

                <p className="msw-muted" style={{ marginTop: '0.6rem', marginBottom: 0 }}>
                  Separate community-submitted observations linked to this contract: <strong>{entry.communityObservationCount}</strong> (view in Community Submissions tab; excluded from official metrics).
                </p>
              </article>
            ))
          )}
        </section>
      )}

      {activeTab === 'comparison' && (
        <section id="panel-comparison" role="tabpanel" aria-labelledby="tab-comparison" className="msw-panel">
          <h2>Target vs Official Disclosure vs Inspection Comparison Table</h2>
          <p className="msw-callout">
            Every row is a <strong>Derived Comparison</strong> calculated only from official records with matching units.
            Missing, stale, and conflicting periods are labelled explicitly — no pass/fail compliance verdict is generated.
          </p>
          <div className="msw-table-wrap">
            <table className="msw-table">
              <thead>
                <tr>
                  <th>Period</th>
                  <th>Contract &amp; Facility</th>
                  <th>Metric</th>
                  <th>Target</th>
                  <th>Official Disclosed</th>
                  <th>Inspection Observed</th>
                  <th>Derived Delta (vs Target)</th>
                  <th>Disclosure vs Inspection</th>
                  <th>Data Status</th>
                  <th>Provenance &amp; Last Verified</th>
                </tr>
              </thead>
              <tbody>
                {comparisonRows.length === 0 ? (
                  <tr>
                    <td colSpan={10}>No comparison rows match the current filter selection.</td>
                  </tr>
                ) : (
                  comparisonRows.map((row) => (
                    <tr key={row.id}>
                      <td><strong>{row.reportingPeriodId}</strong></td>
                      <td>
                        <div>{row.facilityName}</div>
                        <div className="msw-muted">{row.state} • {row.contractCode}</div>
                      </td>
                      <td>{row.metric}</td>
                      <td>{row.targetValue} {row.targetUnit}</td>
                      <td>
                        {row.disclosedValue === null
                          ? `Missing (${row.disclosedUnit})`
                          : `${row.disclosedValue} ${row.disclosedUnit}`}
                      </td>
                      <td>
                        {row.inspectionValue === null
                          ? 'Not recorded'
                          : `${row.inspectionValue} ${row.inspectionUnit}`}
                      </td>
                      <td>
                        {row.unitMismatch
                          ? 'Unit mismatch'
                          : row.deltaFromTarget === null
                            ? '—'
                            : `${row.deltaFromTarget > 0 ? '+' : ''}${row.deltaFromTarget} ${row.targetUnit}`}
                      </td>
                      <td>
                        {row.disclosureVsInspectionDelta === null
                          ? '—'
                          : `${row.disclosureVsInspectionDelta > 0 ? '+' : ''}${row.disclosureVsInspectionDelta} ${row.targetUnit}`}
                      </td>
                      <td>
                        <StatusBadge status={row.status} />
                      </td>
                      <td>
                        <ProvenanceBadge provenance={row.provenance} />
                        <div className="msw-muted">Verified: {row.lastVerifiedDate || 'Unverified'}</div>
                        {row.sourceUrl && (
                          <a href={row.sourceUrl} className="msw-source-link" target="_blank" rel="noopener noreferrer">
                            Source ↗
                          </a>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {activeTab === 'timeline' && (
        <section id="panel-timeline" role="tabpanel" aria-labelledby="tab-timeline" className="msw-panel">
          <div className="msw-toolbar">
            <h2 style={{ margin: 0 }}>Chronological Timeline &amp; Document Version History</h2>
            <div className="msw-field" style={{ minWidth: 260 }}>
              <label htmlFor="msw-timeline-contract">Filter timeline to contract</label>
              <select
                id="msw-timeline-contract"
                value={selectedContractId}
                onChange={(e) => setSelectedContractId(e.target.value)}
              >
                <option value="">All filtered contracts</option>
                {mergedDataset.contracts.map((c) => (
                  <option key={c.id} value={c.id}>{c.contractCode} — {c.title}</option>
                ))}
              </select>
            </div>
          </div>

          <ul className="msw-timeline">
            {timelineEvents.map((ev) => (
              <li
                key={ev.id}
                className={`msw-timeline-item ${ev.provenance === PROVENANCE.COMMUNITY ? 'community' : ''}`}
              >
                <div className="msw-timeline-head">
                  <strong>{ev.date}</strong>
                  <ProvenanceBadge provenance={ev.provenance} />
                  <span className="msw-muted">{ev.contractCode}</span>
                </div>
                <div><strong>{ev.title}</strong></div>
                <div className="msw-muted">{ev.detail}</div>
                <div className="msw-muted" style={{ marginTop: '0.2rem' }}>
                  Last verified: {ev.lastVerifiedDate || 'Unverified'}
                  {ev.sourceUrl && (
                    <>
                      {' '}•{' '}
                      <a href={ev.sourceUrl} className="msw-source-link" target="_blank" rel="noopener noreferrer">
                        Official source ↗
                      </a>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {activeTab === 'community' && (
        <section id="panel-community" role="tabpanel" aria-labelledby="tab-community" className="msw-panel">
          <h2>Community-Submitted Observations (Strictly Separated)</h2>
          <div className="msw-callout">
            Community observations are labelled <strong>Community-Submitted</strong>, scrubbed for
            personal identifiers on intake, stored locally in your browser, and <strong>never merged
            into official performance metrics or totals</strong>.
          </div>

          <div className="msw-table-wrap" style={{ marginBottom: '1.1rem' }}>
            <table className="msw-table">
              <thead>
                <tr>
                  <th>Date &amp; Period</th>
                  <th>Contract</th>
                  <th>Category</th>
                  <th>Observation &amp; Quantity (Optional)</th>
                  <th>Provenance &amp; Editorial Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredCommunity.length === 0 ? (
                  <tr><td colSpan={5}>No community observations for the active filters.</td></tr>
                ) : (
                  filteredCommunity.map((obs) => (
                    <tr key={obs.id}>
                      <td>
                        <strong>{obs.observedDate}</strong>
                        <div className="msw-muted">Period: {obs.reportingPeriodId}</div>
                      </td>
                      <td className="msw-mono">{obs.contractId}</td>
                      <td>{obs.category.replace(/_/g, ' ')}</td>
                      <td>
                        <div>{obs.summary}</div>
                        {obs.value !== null && obs.unit && (
                          <div className="msw-muted">Observed quantity: {obs.value} {obs.unit}</div>
                        )}
                        <div className="msw-muted">{obs.sourceNote}</div>
                      </td>
                      <td>
                        <div className="msw-chip-row">
                          <ProvenanceBadge provenance={obs.provenance} />
                          <StatusBadge status={obs.editorialStatus} />
                        </div>
                        {obs.redactionsApplied?.length > 0 && (
                          <div className="msw-muted">
                            Redacted: {obs.redactionsApplied.map((r) => `${r.count}× ${r.type}`).join(', ')}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <h3>Add Local Community Observation Draft</h3>
          <form onSubmit={handleCommunitySubmit}>
            <div className="msw-form-grid">
              <div className="msw-field">
                <label htmlFor="obs-contract">Linked contract</label>
                <select
                  id="obs-contract"
                  value={obsForm.contractId}
                  onChange={(e) => setObsForm((prev) => ({ ...prev, contractId: e.target.value }))}
                >
                  {mergedDataset.contracts.map((c) => (
                    <option key={c.id} value={c.id}>{c.contractCode}</option>
                  ))}
                </select>
              </div>
              <div className="msw-field">
                <label htmlFor="obs-category">Category</label>
                <select
                  id="obs-category"
                  value={obsForm.category}
                  onChange={(e) => setObsForm((prev) => ({ ...prev, category: e.target.value }))}
                >
                  <option value="odour_or_air">Odour or air</option>
                  <option value="leachate_runoff">Leachate / runoff</option>
                  <option value="dispatch_traffic">Dispatch / vehicle queue</option>
                  <option value="board_disclosure">Site display board missing/outdated</option>
                </select>
              </div>
              <div className="msw-field">
                <label htmlFor="obs-date">Observed date</label>
                <input
                  id="obs-date"
                  type="date"
                  value={obsForm.observedDate}
                  onChange={(e) => setObsForm((prev) => ({ ...prev, observedDate: e.target.value }))}
                  required
                />
              </div>
              <div className="msw-field">
                <label htmlFor="obs-value">Optional quantity</label>
                <input
                  id="obs-value"
                  type="number"
                  step="any"
                  placeholder="Optional number"
                  value={obsForm.value}
                  onChange={(e) => setObsForm((prev) => ({ ...prev, value: e.target.value }))}
                />
              </div>
              <div className="msw-field">
                <label htmlFor="obs-unit">Unit (if quantity entered)</label>
                <select
                  id="obs-unit"
                  value={obsForm.unit}
                  onChange={(e) => setObsForm((prev) => ({ ...prev, unit: e.target.value }))}
                >
                  {ALLOWED_UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
                </select>
              </div>
            </div>
            <div className="msw-field" style={{ marginBottom: '0.75rem' }}>
              <label htmlFor="obs-summary">Factual observation (do not include personal phone/Aadhaar)</label>
              <textarea
                id="obs-summary"
                rows={3}
                required
                placeholder="Describe date, location, and visible condition neutrally..."
                value={obsForm.summary}
                onChange={(e) => setObsForm((prev) => ({ ...prev, summary: e.target.value }))}
              />
            </div>
            <button type="submit" className="msw-btn msw-btn-primary">
              Save Community Observation Locally
            </button>
            {obsFeedback && <p className="msw-status-line" style={{ marginTop: '0.5rem' }}>{obsFeedback}</p>}
          </form>
        </section>
      )}

      {activeTab === 'health' && (
        <section id="panel-health" role="tabpanel" aria-labelledby="tab-health" className="msw-panel">
          <h2>Source Health Monitoring &amp; Ingestion Validation</h2>
          <div className="msw-kpi-grid">
            <div className="msw-kpi-card">
              <span className="msw-kpi-value"><StatusBadge status={healthReport.overallStatus} label={healthReport.overallStatus.toUpperCase()} /></span>
              <span className="msw-kpi-label">Overall source health</span>
            </div>
            <div className="msw-kpi-card">
              <span className="msw-kpi-value">{healthReport.totals.checksumCoveragePct}%</span>
              <span className="msw-kpi-label">SHA-256 checksum coverage</span>
            </div>
            <div className="msw-kpi-card">
              <span className="msw-kpi-value">{healthReport.totals.healthyDocuments}</span>
              <span className="msw-kpi-label">Healthy official docs</span>
            </div>
            <div className="msw-kpi-card">
              <span className="msw-kpi-value">{healthReport.totals.attentionDocuments}</span>
              <span className="msw-kpi-label">Attention (stale/no hash)</span>
            </div>
            <div className="msw-kpi-card">
              <span className="msw-kpi-value">{healthReport.totals.degradedDocuments}</span>
              <span className="msw-kpi-label">Degraded / conflicting docs</span>
            </div>
          </div>

          <h3>Duplicate Detection Summary</h3>
          <div className="msw-callout">
            Documents scanned: {healthReport.duplicates.documents.totalScanned} ({healthReport.duplicates.documents.duplicates.length} duplicates) •{' '}
            Disclosures scanned: {healthReport.duplicates.disclosures.totalScanned} ({healthReport.duplicates.disclosures.duplicates.length} duplicates) •{' '}
            Community entries scanned: {healthReport.duplicates.community.totalScanned} ({healthReport.duplicates.community.duplicates.length} duplicates)
          </div>

          <h3>Official Document Source Health</h3>
          <div className="msw-table-wrap" style={{ marginBottom: '1.1rem' }}>
            <table className="msw-table">
              <thead>
                <tr>
                  <th>Document</th>
                  <th>Health</th>
                  <th>Version</th>
                  <th>Last Verified &amp; Age</th>
                  <th>Checksum</th>
                  <th>Flags</th>
                </tr>
              </thead>
              <tbody>
                {healthReport.documents.map((doc) => (
                  <tr key={doc.id}>
                    <td>
                      <strong>{doc.title}</strong>
                      <div>
                        <a href={doc.sourceUrl} className="msw-source-link" target="_blank" rel="noopener noreferrer">
                          {doc.sourceUrl} ↗
                        </a>
                      </div>
                    </td>
                    <td><StatusBadge status={doc.health} label={doc.health} /></td>
                    <td>v{doc.version}</td>
                    <td>{doc.lastVerifiedDate || 'Missing'} ({doc.ageDays ?? '?'}d)</td>
                    <td className="msw-mono">{doc.checksum ? `${doc.checksum.slice(0, 14)}…` : 'Missing'}</td>
                    <td>{doc.issues.length ? doc.issues.join(', ') : 'None'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h3>Interactive Ingestion Payload Validator</h3>
          <div className="msw-form-grid">
            <div className="msw-field">
              <label htmlFor="ing-type">Entity type</label>
              <select id="ing-type" value={ingestionType} onChange={(e) => setIngestionType(e.target.value)}>
                <option value="performanceDisclosure">performanceDisclosure</option>
                <option value="document">document</option>
                <option value="contract">contract</option>
                <option value="communityObservation">communityObservation</option>
              </select>
            </div>
          </div>
          <div className="msw-field" style={{ marginBottom: '0.65rem' }}>
            <label htmlFor="ing-json">Candidate JSON record (checks units, provenance, HTTPS URL, and blocks verdict fields)</label>
            <textarea
              id="ing-json"
              rows={9}
              className="msw-mono"
              value={ingestionInput}
              onChange={(e) => setIngestionInput(e.target.value)}
            />
          </div>
          <button type="button" className="msw-btn msw-btn-primary" onClick={handleValidateIngestion}>
            Validate Payload
          </button>
          {ingestionResult && (
            <div className="msw-callout" style={{ marginTop: '0.75rem' }}>
              <strong>Result: {ingestionResult.valid ? 'VALID' : 'REJECTED'}</strong>
              {ingestionResult.errors.length > 0 && (
                <ul>{ingestionResult.errors.map((err) => <li key={err}>{err}</li>)}</ul>
              )}
              {ingestionResult.warnings.length > 0 && (
                <ul>{ingestionResult.warnings.map((w) => <li key={w}>Warning: {w}</li>)}</ul>
              )}
            </div>
          )}
        </section>
      )}

      {activeTab === 'editorial' && (
        <section id="panel-editorial" role="tabpanel" aria-labelledby="tab-editorial" className="msw-panel">
          <h2>Editorial Review Queue (Contradictions &amp; Sensitive Disclosures)</h2>
          <p className="msw-muted">
            Contradictions between official filings and sensitive/PII-containing submissions remain
            visibly flagged with an auditable review transition history.
          </p>

          {mergedDataset.editorialReviews.map((review) => {
            const allowedNext = ALLOWED_EDITORIAL_TRANSITIONS[review.status] || [];
            return (
              <article key={review.id} className="msw-contract-card">
                <div className="msw-contract-head">
                  <div>
                    <div className="msw-chip-row">
                      <StatusBadge status={review.status} />
                      <ProvenanceBadge provenance={review.provenance} />
                      <span className="msw-muted">Severity: {review.severity} • Target: {review.targetId}</span>
                    </div>
                    <h3 className="msw-contract-title">{review.reason}</h3>
                  </div>
                </div>
                <p className="msw-muted">{review.notes}</p>
                {review.sensitivityFlags?.length > 0 && (
                  <p className="msw-muted">Flags: {review.sensitivityFlags.join(', ')}</p>
                )}

                <ul className="msw-doc-list">
                  {(review.auditTrail || []).map((entry, idx) => (
                    <li key={`${review.id}-${idx}`} className="msw-doc-item">
                      <strong>{EDITORIAL_STATUS_LABELS[entry.status] || entry.status}</strong> • {entry.at} • {entry.actorRole}: {entry.note}
                    </li>
                  ))}
                </ul>

                {allowedNext.length > 0 && (
                  <div style={{ marginTop: '0.7rem' }}>
                    <div className="msw-field" style={{ maxWidth: 460, marginBottom: '0.5rem' }}>
                      <label htmlFor={`note-${review.id}`}>Review transition note (optional, PII-scrubbed)</label>
                      <input
                        id={`note-${review.id}`}
                        type="text"
                        placeholder="Record reason for status transition..."
                        value={reviewNotes[review.id] || ''}
                        onChange={(e) => setReviewNotes((prev) => ({ ...prev, [review.id]: e.target.value }))}
                      />
                    </div>
                    <div className="msw-btn-group">
                      {allowedNext.map((nextStatus) => (
                        <button
                          key={nextStatus}
                          type="button"
                          className="msw-btn"
                          onClick={() => handleReviewTransition(review, nextStatus)}
                        >
                          Mark: {EDITORIAL_STATUS_LABELS[nextStatus]}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </article>
            );
          })}

          <h3>Submit Correction Request</h3>
          <form onSubmit={handleCorrectionSubmit}>
            <div className="msw-form-grid">
              <div className="msw-field">
                <label htmlFor="cor-entity-id">Record ID</label>
                <input
                  id="cor-entity-id"
                  type="text"
                  required
                  value={corrForm.entityId}
                  onChange={(e) => setCorrForm((prev) => ({ ...prev, entityId: e.target.value }))}
                />
              </div>
              <div className="msw-field">
                <label htmlFor="cor-field">Field to correct</label>
                <input
                  id="cor-field"
                  type="text"
                  required
                  value={corrForm.field}
                  onChange={(e) => setCorrForm((prev) => ({ ...prev, field: e.target.value }))}
                />
              </div>
              <div className="msw-field">
                <label htmlFor="cor-current">Current displayed value</label>
                <input
                  id="cor-current"
                  type="text"
                  value={corrForm.currentValue}
                  onChange={(e) => setCorrForm((prev) => ({ ...prev, currentValue: e.target.value }))}
                />
              </div>
              <div className="msw-field">
                <label htmlFor="cor-proposed">Proposed value</label>
                <input
                  id="cor-proposed"
                  type="text"
                  required
                  value={corrForm.proposedValue}
                  onChange={(e) => setCorrForm((prev) => ({ ...prev, proposedValue: e.target.value }))}
                />
              </div>
              <div className="msw-field">
                <label htmlFor="cor-url">Supporting HTTPS source URL (optional)</label>
                <input
                  id="cor-url"
                  type="url"
                  placeholder="https://..."
                  value={corrForm.sourceUrl}
                  onChange={(e) => setCorrForm((prev) => ({ ...prev, sourceUrl: e.target.value }))}
                />
              </div>
              <div className="msw-field">
                <label htmlFor="cor-period">Reporting period (YYYY-MM)</label>
                <input
                  id="cor-period"
                  type="text"
                  placeholder="2026-11"
                  value={corrForm.reportingPeriodId}
                  onChange={(e) => setCorrForm((prev) => ({ ...prev, reportingPeriodId: e.target.value }))}
                />
              </div>
            </div>
            <div className="msw-field" style={{ marginBottom: '0.7rem' }}>
              <label htmlFor="cor-rationale">Factual rationale (no verdict language or personal IDs)</label>
              <textarea
                id="cor-rationale"
                rows={2}
                required
                value={corrForm.rationale}
                onChange={(e) => setCorrForm((prev) => ({ ...prev, rationale: e.target.value }))}
              />
            </div>
            <button type="submit" className="msw-btn msw-btn-primary">
              Submit Correction to Local Queue
            </button>
            {corrFeedback && <p className="msw-status-line" style={{ marginTop: '0.5rem' }}>{corrFeedback}</p>}
          </form>

          {mergedDataset.correctionRequests.length > 0 && (
            <>
              <h3>Recorded Correction Requests ({mergedDataset.correctionRequests.length})</h3>
              <ul className="msw-doc-list">
                {mergedDataset.correctionRequests.map((req) => (
                  <li key={req.id} className="msw-doc-item">
                    <strong>{req.entityId}</strong> ({req.field}): {req.currentValue || '—'} → {req.proposedValue} {req.unit} •{' '}
                    <StatusBadge status={req.status} /> <ProvenanceBadge provenance={req.provenance} />
                    <div className="msw-muted">{req.rationale}</div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}

      {activeTab === 'privacy' && (
        <section id="panel-privacy" role="tabpanel" aria-labelledby="tab-privacy" className="msw-panel">
          <h2>Privacy, Security &amp; Data Retention Policy</h2>
          <p className="msw-muted">
            Storage key: <span className="msw-mono">{RETENTION_POLICY.storageKey}</span> • Scope: {RETENTION_POLICY.storageScope}
          </p>

          <h3>Retention Schedule</h3>
          <div className="msw-table-wrap" style={{ marginBottom: '1rem' }}>
            <table className="msw-table">
              <thead>
                <tr>
                  <th>Data Class</th>
                  <th>Retention Window</th>
                  <th>Purpose / Basis</th>
                </tr>
              </thead>
              <tbody>
                {RETENTION_POLICY.schedules.map((row) => (
                  <tr key={row.dataClass}>
                    <td><strong>{row.dataClass}</strong></td>
                    <td>{row.retention}</td>
                    <td>{row.basis}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h3>Active Security &amp; Privacy Safeguards</h3>
          <ul>
            {PRIVACY_SECURITY_CONTROLS.map((item) => (
              <li key={item} style={{ marginBottom: '0.35rem' }}>{item}</li>
            ))}
          </ul>

          <div style={{ marginTop: '1rem' }}>
            <button type="button" className="msw-btn msw-btn-danger" onClick={handleClearLocalData}>
              Clear All Local Browser Drafts &amp; Overrides
            </button>
          </div>
        </section>
      )}
    </main>
  );
}
