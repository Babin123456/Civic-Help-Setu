import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  EVIDENCE_TYPES,
  ISSUE_CATEGORIES,
  JURISDICTIONS,
  LIFECYCLE_EVENTS,
  MITIGATION_CHECKLIST,
  RECORD_TYPES,
  RECORD_TYPE_META,
} from './catalog.js';
import { REDACTION_CHECKLIST_ITEMS, inspectPrivacyRisks } from './privacy.js';
import {
  LOW_BANDWIDTH_MAX_BYTES,
  addTimelineEvent,
  analyzeRepeatIncidents,
  buildAnonymizedSummary,
  categorizeRecordCounts,
  createCoordinationReport,
  findDuplicateReports,
  getAdvisoriesForJurisdiction,
  loadStoredReports,
  resolveResponsibleAgencies,
  saveStoredReports,
  todayIsoDate,
} from './engine.js';
import './hub.css';

const EMPTY_CHECKLIST = {
  facesRedacted: false,
  homeAddressExcluded: false,
  platesExcluded: false,
  identifiersExcluded: false,
};

function initialForm(defaultDate) {
  return {
    jurisdiction: 'DL',
    ward: '',
    landmark: '',
    observationDate: defaultDate,
    categoryId: ISSUE_CATEGORIES[0].id,
    recordType: RECORD_TYPES.OBSERVATION,
    description: '',
    evidenceType: 'Text-only note (low bandwidth)',
    attachmentSizeBytes: 0,
    attachmentName: '',
    allowDuplicateRecord: false,
    mitigationChecks: [],
    redactionChecklist: { ...EMPTY_CHECKLIST },
    measuredReading: {
      stationId: '',
      parameter: 'PM10',
      value: '',
      unit: 'ug/m3',
      sourceStatus: 'indicative_unverified',
    },
    officialNotice: {
      issuingAuthority: '',
      referenceNumber: '',
      noticeDate: defaultDate,
      sourceUrl: '',
    },
  };
}

function triggerDownload(filename, content, mimeType) {
  if (typeof document === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) {
    return false;
  }
  const blob = new Blob([content], { type: mimeType });
  const href = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(href);
  return true;
}

export default function DustControlHub({ initialReports, referenceDate: refDateProp }) {
  const defaultToday = refDateProp || todayIsoDate();
  const [lowBandwidth, setLowBandwidth] = useState(false);
  const [referenceDate, setReferenceDate] = useState(defaultToday);
  const [form, setForm] = useState(() => initialForm(defaultToday));
  const [reports, setReports] = useState(() =>
    Array.isArray(initialReports) ? initialReports : loadStoredReports(),
  );
  const [formErrors, setFormErrors] = useState([]);
  const [formWarnings, setFormWarnings] = useState([]);
  const [statusMessage, setStatusMessage] = useState('');
  const [activeSummaryId, setActiveSummaryId] = useState(null);
  const [followUpDrafts, setFollowUpDrafts] = useState({});
  const [followUpMessages, setFollowUpMessages] = useState({});

  useEffect(() => {
    if (!Array.isArray(initialReports)) {
      saveStoredReports(reports);
    }
  }, [reports, initialReports]);

  const routing = useMemo(
    () =>
      resolveResponsibleAgencies({
        jurisdiction: form.jurisdiction,
        categoryId: form.categoryId,
      }),
    [form.jurisdiction, form.categoryId],
  );

  const advisories = useMemo(
    () => getAdvisoriesForJurisdiction(form.jurisdiction, referenceDate),
    [form.jurisdiction, referenceDate],
  );

  const staleAdvisoryCount = useMemo(
    () => advisories.filter((a) => a.freshness.isStale).length,
    [advisories],
  );

  const livePrivacyCheck = useMemo(
    () => inspectPrivacyRisks(`${form.ward} ${form.landmark} ${form.description}`),
    [form.ward, form.landmark, form.description],
  );

  const liveDuplicates = useMemo(() => {
    if (!form.landmark.trim() || !form.observationDate) {
      return { isDuplicate: false, matches: [] };
    }
    return findDuplicateReports(
      {
        jurisdiction: form.jurisdiction,
        location: { ward: form.ward, landmark: form.landmark },
        observationDate: form.observationDate,
        categoryId: form.categoryId,
        description: form.description,
      },
      reports,
    );
  }, [form.jurisdiction, form.ward, form.landmark, form.observationDate, form.categoryId, form.description, reports]);

  const counts = useMemo(() => categorizeRecordCounts(reports), [reports]);
  const siteAnalyses = useMemo(() => analyzeRepeatIncidents(reports), [reports]);
  const siteAnalysisByKey = useMemo(
    () => new Map(siteAnalyses.map((entry) => [entry.siteKey, entry])),
    [siteAnalyses],
  );
  const repeatSiteCount = useMemo(
    () => siteAnalyses.filter((entry) => entry.isRepeatIncident).length,
    [siteAnalyses],
  );

  const activeSummaryReport = useMemo(
    () => reports.find((item) => item.id === activeSummaryId) || null,
    [reports, activeSummaryId],
  );

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const toggleLowBandwidth = (checked) => {
    setLowBandwidth(checked);
    if (checked) {
      setForm((prev) => ({
        ...prev,
        evidenceType: 'Text-only note (low bandwidth)',
        attachmentName: '',
        attachmentSizeBytes: 0,
      }));
      setStatusMessage('Low-bandwidth mode enabled: text-only evidence selected and previews disabled.');
    } else {
      setStatusMessage('Standard mode enabled.');
    }
  };

  const handleToggleMitigation = (id) => {
    setForm((prev) => {
      const exists = prev.mitigationChecks.includes(id);
      return {
        ...prev,
        mitigationChecks: exists
          ? prev.mitigationChecks.filter((item) => item !== id)
          : [...prev.mitigationChecks, id],
      };
    });
  };

  const handleRedactionChange = (key, checked) => {
    setForm((prev) => ({
      ...prev,
      redactionChecklist: { ...prev.redactionChecklist, [key]: checked },
    }));
  };

  const handleFileMetadataChange = (event) => {
    const file = event.target.files?.[0];
    if (!file) {
      updateField('attachmentName', '');
      updateField('attachmentSizeBytes', 0);
      return;
    }
    setForm((prev) => ({
      ...prev,
      attachmentName: file.name.slice(0, 80),
      attachmentSizeBytes: file.size || 0,
      evidenceType: 'Redacted photo metadata only',
    }));
    if (file.size > LOW_BANDWIDTH_MAX_BYTES) {
      setStatusMessage(
        `Selected file metadata is ${Math.round(file.size / 1024)} KB (above ${Math.round(
          LOW_BANDWIDTH_MAX_BYTES / 1024,
        )} KB low-bandwidth guideline). No file was uploaded.`,
      );
    } else {
      setStatusMessage('File metadata recorded locally only. Strip EXIF and blur faces before sharing externally.');
    }
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    setFormErrors([]);
    setFormWarnings([]);
    const result = createCoordinationReport(
      {
        ...form,
        lowBandwidthMode: lowBandwidth,
      },
      reports,
      { today: referenceDate },
    );

    if (!result.ok) {
      setFormErrors(result.errors);
      setFormWarnings(result.warnings || []);
      setStatusMessage('Report was not saved. Review the validation messages.');
      return;
    }

    setReports((prev) => [result.report, ...prev]);
    setFormWarnings(result.warnings || []);
    setActiveSummaryId(result.report.id);
    setStatusMessage(
      `Anonymized ${result.report.recordTypeLabel.toLowerCase()} saved locally (${result.report.id}). No complaint was filed externally.`,
    );
    setForm(initialForm(referenceDate));
  };

  const handleFollowUpChange = (reportId, key, value) => {
    setFollowUpDrafts((prev) => ({
      ...prev,
      [reportId]: {
        date: referenceDate,
        event: 'Acknowledgement received',
        note: '',
        evidenceType: 'Text-only note (low bandwidth)',
        ...(prev[reportId] || {}),
        [key]: value,
      },
    }));
  };

  const handleAddFollowUp = (event, report) => {
    event.preventDefault();
    const draft = followUpDrafts[report.id] || {
      date: referenceDate,
      event: 'Acknowledgement received',
      note: '',
      evidenceType: 'Text-only note (low bandwidth)',
    };
    const result = addTimelineEvent(report, draft, referenceDate);
    if (!result.ok) {
      setFollowUpMessages((prev) => ({
        ...prev,
        [report.id]: { kind: 'error', text: result.errors.join(' ') },
      }));
      return;
    }
    setReports((prev) => prev.map((item) => (item.id === report.id ? result.report : item)));
    setFollowUpDrafts((prev) => ({
      ...prev,
      [report.id]: {
        date: referenceDate,
        event: 'Repeat observation',
        note: '',
        evidenceType: 'Text-only note (low bandwidth)',
      },
    }));
    setFollowUpMessages((prev) => ({
      ...prev,
      [report.id]: { kind: 'ok', text: 'Follow-up event added to timeline.' },
    }));
  };

  const handleCopySummary = async (report) => {
    const text = buildAnonymizedSummary(report, referenceDate);
    if (navigator?.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        setStatusMessage('Anonymized summary copied to clipboard.');
        return;
      } catch {
        // Fallback below
      }
    }
    setActiveSummaryId(report.id);
    setStatusMessage('Summary opened below for manual copy.');
  };

  const handleDownloadText = (report) => {
    const text = buildAnonymizedSummary(report, referenceDate);
    triggerDownload(`${report.id}-summary.txt`, text, 'text/plain;charset=utf-8');
    setStatusMessage('Plain-text low-bandwidth summary download requested.');
  };

  const handleDownloadJson = (report) => {
    triggerDownload(`${report.id}-draft.json`, JSON.stringify(report, null, 2), 'application/json');
    setStatusMessage('Anonymized JSON draft download requested.');
  };

  const handleDeleteReport = (reportId) => {
    setReports((prev) => prev.filter((item) => item.id !== reportId));
    if (activeSummaryId === reportId) setActiveSummaryId(null);
    setStatusMessage(`Local draft ${reportId} removed.`);
  };

  const isOfficialNoticeMode = form.recordType === RECORD_TYPES.OFFICIAL_NOTICE;
  const requiresRedaction =
    form.evidenceType === 'Redacted photo metadata only' ||
    form.evidenceType === 'Public complaint acknowledgement reference';

  return (
    <main
      className={`dust-hub${lowBandwidth ? ' dust-hub--low-bw' : ''}`}
      aria-labelledby="dust-hub-title"
    >
      <a href="#dust-report-form" className="dust-skip-link">
        Skip to reporting form
      </a>

      <header className="dust-panel dust-hero">
        <p className="dust-kicker">Issue #5479 · Privacy-safe civic coordination tool</p>
        <h1 id="dust-hub-title">Municipal Construction Dust Control &amp; Evidence Hub</h1>
        <p className="dust-subtitle">
          Log construction dust and debris observations at a privacy-safe level, identify which
          municipal, pollution-control, or construction-site authorities may handle the report,
          check advisory freshness, and coordinate repeat follow-ups. Nothing is submitted
          externally by Civic Help Setu.
        </p>

        <div className="dust-alert" role="note">
          <strong>Safety &amp; evidentiary notice:</strong> Observe from a safe public area. Do not
          enter worksites or include reporter home addresses, bystander faces, vehicle plates,
          Aadhaar, PAN, phone numbers, or OTPs. In an active fire or emergency, call 112.
        </div>

        <div className="dust-toolbar">
          <nav className="dust-nav" aria-label="Page sections">
            <a href="#dust-report-form">Report form</a>
            <a href="#dust-authorities">Authorities</a>
            <a href="#dust-advisories">Advisories</a>
            <a href="#dust-tracker">Follow-up tracker</a>
          </nav>

          <label className="dust-toggle" htmlFor="dust-low-bw">
            <input
              id="dust-low-bw"
              type="checkbox"
              checked={lowBandwidth}
              onChange={(e) => toggleLowBandwidth(e.target.checked)}
            />
            <span>Low-bandwidth mode (text-only)</span>
          </label>
        </div>

        <p style={{ margin: '0.75rem 0 0', fontSize: '0.9rem' }}>
          <Link to="/learn">Back to all learning tools</Link>
        </p>
      </header>

      <section className="dust-metrics" aria-label="Evidence classification summary">
        <div className="dust-metric">
          <span className="dust-metric-value" data-testid="metric-observations">
            {counts.observations}
          </span>
          <span className="dust-metric-label">Citizen observations</span>
          <span className="dust-metric-hint">Unverified visual notes — not violations</span>
        </div>
        <div className="dust-metric">
          <span className="dust-metric-value" data-testid="metric-readings">
            {counts.measuredReadings}
          </span>
          <span className="dust-metric-label">Measured reading references</span>
          <span className="dust-metric-hint">Station/sensor PM2.5, PM10, or AQI links</span>
        </div>
        <div className="dust-metric">
          <span className="dust-metric-value" data-testid="metric-notices">
            {counts.noticeReferences}
          </span>
          <span className="dust-metric-label">User-cited notice references</span>
          <span className="dust-metric-hint">Not independently verified; not violation findings</span>
        </div>
        <div className="dust-metric">
          <span className="dust-metric-value" data-testid="metric-repeat-sites">
            {repeatSiteCount}
          </span>
          <span className="dust-metric-label">Repeat sites</span>
          <span className="dust-metric-hint">Logged on 2+ distinct observation dates</span>
        </div>
      </section>

      {statusMessage && (
        <p role="status" aria-live="polite" className="dust-alert dust-alert--info">
          {statusMessage}
        </p>
      )}

      <section id="dust-report-form" className="dust-panel" aria-labelledby="dust-form-heading">
        <h2 id="dust-form-heading">1. Record anonymized observation or reference</h2>
        <p className="dust-hint">
          Submissions stay in this browser session/local storage only. Reporter name, home address,
          email, and phone fields are intentionally omitted.
        </p>

        <form onSubmit={handleSubmit} noValidate>
          <div className="dust-grid">
            <div className="dust-field">
              <label htmlFor="dust-jurisdiction">Jurisdiction / city</label>
              <select
                id="dust-jurisdiction"
                value={form.jurisdiction}
                onChange={(e) => updateField('jurisdiction', e.target.value)}
              >
                {JURISDICTIONS.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="dust-field">
              <label htmlFor="dust-date">Observation date (required)</label>
              <input
                id="dust-date"
                type="date"
                max={referenceDate}
                value={form.observationDate}
                onChange={(e) => updateField('observationDate', e.target.value)}
                required
              />
            </div>

            <div className="dust-field">
              <label htmlFor="dust-ward">Ward / zone (optional, no house number)</label>
              <input
                id="dust-ward"
                type="text"
                maxLength={80}
                placeholder="e.g. Ward 14 or West Zone"
                value={form.ward}
                onChange={(e) => updateField('ward', e.target.value)}
                autoComplete="off"
              />
            </div>

            <div className="dust-field">
              <label htmlFor="dust-landmark">Public landmark / road corridor (required)</label>
              <input
                id="dust-landmark"
                type="text"
                maxLength={140}
                placeholder="e.g. Near Metro Gate 2 service road"
                value={form.landmark}
                onChange={(e) => updateField('landmark', e.target.value)}
                aria-describedby="dust-landmark-hint"
                autoComplete="off"
                required
              />
              <span id="dust-landmark-hint" className="dust-hint">
                Do not enter your home address, flat/house/door number, or private building.
              </span>
            </div>

            <div className="dust-field">
              <label htmlFor="dust-category">Issue category (required)</label>
              <select
                id="dust-category"
                value={form.categoryId}
                onChange={(e) => updateField('categoryId', e.target.value)}
              >
                {ISSUE_CATEGORIES.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="dust-field">
              <label htmlFor="dust-record-type">Record classification</label>
              <select
                id="dust-record-type"
                value={form.recordType}
                onChange={(e) => updateField('recordType', e.target.value)}
                aria-describedby="dust-type-hint"
              >
                {Object.entries(RECORD_TYPE_META).map(([value, meta]) => (
                  <option key={value} value={value}>
                    {meta.label}
                  </option>
                ))}
              </select>
              <span id="dust-type-hint" className="dust-hint">
                {RECORD_TYPE_META[form.recordType].explanation}
              </span>
            </div>
          </div>

          {form.recordType === RECORD_TYPES.MEASURED_READING && (
            <fieldset className="dust-fieldset">
              <legend>Measured reading reference details</legend>
              <div className="dust-grid">
                <div className="dust-field">
                  <label htmlFor="dust-station-id">Station / sensor ID</label>
                  <input
                    id="dust-station-id"
                    type="text"
                    value={form.measuredReading.stationId}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        measuredReading: { ...prev.measuredReading, stationId: e.target.value },
                      }))
                    }
                  />
                </div>
                <div className="dust-field">
                  <label htmlFor="dust-param">Parameter</label>
                  <select
                    id="dust-param"
                    value={form.measuredReading.parameter}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        measuredReading: { ...prev.measuredReading, parameter: e.target.value },
                      }))
                    }
                  >
                    <option value="PM10">PM10</option>
                    <option value="PM2.5">PM2.5</option>
                    <option value="AQI">AQI</option>
                  </select>
                </div>
                <div className="dust-field">
                  <label htmlFor="dust-reading-val">Measured value</label>
                  <input
                    id="dust-reading-val"
                    type="number"
                    min="0"
                    max="5000"
                    step="any"
                    value={form.measuredReading.value}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        measuredReading: { ...prev.measuredReading, value: e.target.value },
                      }))
                    }
                  />
                </div>
                <div className="dust-field">
                  <label htmlFor="dust-reading-unit">Unit</label>
                  <input
                    id="dust-reading-unit"
                    type="text"
                    value={form.measuredReading.unit}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        measuredReading: { ...prev.measuredReading, unit: e.target.value },
                      }))
                    }
                  />
                </div>
                <div className="dust-field">
                  <label htmlFor="dust-reading-status">Source calibration status</label>
                  <select
                    id="dust-reading-status"
                    value={form.measuredReading.sourceStatus}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        measuredReading: { ...prev.measuredReading, sourceStatus: e.target.value },
                      }))
                    }
                  >
                    <option value="indicative_unverified">Indicative / unverified sensor</option>
                    <option value="official_station">Published official station</option>
                  </select>
                </div>
              </div>
            </fieldset>
          )}

          {isOfficialNoticeMode && (
            <fieldset className="dust-fieldset">
              <legend>Notice reference (user-cited; not independently verified)</legend>
              <div className="dust-grid">
                <div className="dust-field">
                  <label htmlFor="dust-notice-auth">Issuing authority</label>
                  <input
                    id="dust-notice-auth"
                    type="text"
                    value={form.officialNotice.issuingAuthority}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        officialNotice: { ...prev.officialNotice, issuingAuthority: e.target.value },
                      }))
                    }
                  />
                </div>
                <div className="dust-field">
                  <label htmlFor="dust-notice-ref">Notice / order reference number</label>
                  <input
                    id="dust-notice-ref"
                    type="text"
                    value={form.officialNotice.referenceNumber}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        officialNotice: { ...prev.officialNotice, referenceNumber: e.target.value },
                      }))
                    }
                  />
                </div>
                <div className="dust-field">
                  <label htmlFor="dust-notice-date">Notice source date</label>
                  <input
                    id="dust-notice-date"
                    type="date"
                    value={form.officialNotice.noticeDate}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        officialNotice: { ...prev.officialNotice, noticeDate: e.target.value },
                      }))
                    }
                  />
                </div>
                <div className="dust-field">
                  <label htmlFor="dust-notice-url">Source link, if available (HTTPS)</label>
                  <input
                    id="dust-notice-url"
                    type="url"
                    placeholder="https://..."
                    value={form.officialNotice.sourceUrl}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        officialNotice: { ...prev.officialNotice, sourceUrl: e.target.value },
                      }))
                    }
                  />
                </div>
              </div>
              <p className="dust-hint">
                This reference is entered by the user. The hub does not verify the notice contents,
                confirm a violation, or name a responsible party.
              </p>
            </fieldset>
          )}

          <div className="dust-field" style={{ marginTop: '0.9rem' }}>
            <label htmlFor="dust-description">Neutral observation description (required)</label>
            <textarea
              id="dust-description"
              maxLength={1200}
              placeholder="Describe visible conditions objectively (e.g., loose sand uncovered along public footpath, visible dust during dry sweeping)."
              value={form.description}
              onChange={(e) => updateField('description', e.target.value)}
              aria-invalid={!livePrivacyCheck.safe ? 'true' : undefined}
              aria-describedby="dust-desc-hint"
              required
            />
            <span id="dust-desc-hint" className="dust-hint">
              Describe observable facts only. Do not name or blame a builder, contractor, or other
              party; this hub cannot independently verify responsibility.
            </span>
          </div>

          <p className="dust-hint" role="note">
            Responsible-party names are not collected or included in reports, even when a notice
            reference is entered.
          </p>

          {!livePrivacyCheck.safe && (
            <div className="dust-alert dust-alert--error" role="alert">
              <strong>Privacy / redaction warning:</strong>
              <ul>
                {livePrivacyCheck.issues.map((issue) => (
                  <li key={issue.code}>{issue.message}</li>
                ))}
              </ul>
            </div>
          )}

          {liveDuplicates.isDuplicate && (
            <div className="dust-alert" role="alert" data-testid="duplicate-warning">
              <strong>Possible duplicate report detected ({liveDuplicates.matches.length}):</strong>{' '}
              {liveDuplicates.matches[0].reason} Existing ID: {liveDuplicates.matches[0].reportId}.
              Consider adding a follow-up event to the existing report below instead.
              <label className="dust-check" htmlFor="dust-allow-dup">
                <input
                  id="dust-allow-dup"
                  type="checkbox"
                  checked={form.allowDuplicateRecord}
                  onChange={(e) => updateField('allowDuplicateRecord', e.target.checked)}
                />
                <span>Keep as a linked duplicate record for audit comparison</span>
              </label>
            </div>
          )}

          <fieldset className="dust-fieldset">
            <legend>Evidence &amp; low-bandwidth upload alternative</legend>
            <div className="dust-grid">
              <div className="dust-field">
                <label htmlFor="dust-evidence-type">Evidence option</label>
                <select
                  id="dust-evidence-type"
                  value={form.evidenceType}
                  onChange={(e) => updateField('evidenceType', e.target.value)}
                >
                  {EVIDENCE_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </div>

              {!lowBandwidth ? (
                <div className="dust-field">
                  <label htmlFor="dust-file-meta">
                    Optional redacted image metadata check (never uploaded)
                  </label>
                  <input
                    id="dust-file-meta"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleFileMetadataChange}
                    aria-describedby="dust-file-hint"
                  />
                  <span id="dust-file-hint" className="dust-hint">
                    Checks file size locally against {Math.round(LOW_BANDWIDTH_MAX_BYTES / 1024)} KB
                    low-bandwidth guideline. Remove faces, plates, and EXIF location first.
                  </span>
                </div>
              ) : (
                <p className="dust-hint" data-testid="low-bw-note">
                  Low-bandwidth mode active: file picker hidden. Use a text-only note, structured
                  mitigation checklist, and copy/download the plain-text summary.
                </p>
              )}
            </div>

            {form.attachmentName && (
              <p className="dust-hint">
                Checked locally: {form.attachmentName} (
                {Math.max(1, Math.round(form.attachmentSizeBytes / 1024))} KB) — not uploaded.
              </p>
            )}

            {requiresRedaction && (
              <div style={{ marginTop: '0.6rem' }}>
                <p style={{ margin: '0 0 0.25rem', fontWeight: 600 }}>
                  Confirm redaction before saving:
                </p>
                {REDACTION_CHECKLIST_ITEMS.map((item) => (
                  <label key={item.key} className="dust-check" htmlFor={`dust-red-${item.key}`}>
                    <input
                      id={`dust-red-${item.key}`}
                      type="checkbox"
                      checked={Boolean(form.redactionChecklist[item.key])}
                      onChange={(e) => handleRedactionChange(item.key, e.target.checked)}
                    />
                    <span>{item.label}</span>
                  </label>
                ))}
              </div>
            )}
          </fieldset>

          <details>
            <summary>Optional mitigation checklist (publicly notified controls)</summary>
            <fieldset className="dust-fieldset">
              <legend className="dust-sr-only">Mitigation controls observed</legend>
              {MITIGATION_CHECKLIST.map((item) => (
                <label key={item.id} className="dust-check" htmlFor={`dust-mit-${item.id}`}>
                  <input
                    id={`dust-mit-${item.id}`}
                    type="checkbox"
                    checked={form.mitigationChecks.includes(item.id)}
                    onChange={() => handleToggleMitigation(item.id)}
                  />
                  <span>
                    {item.label} <span className="dust-hint">({item.source})</span>
                  </span>
                </label>
              ))}
            </fieldset>
          </details>

          {formErrors.length > 0 && (
            <div className="dust-alert dust-alert--error" role="alert" data-testid="form-errors">
              <strong>Fix before saving:</strong>
              <ul>
                {formErrors.map((err) => (
                  <li key={err}>{err}</li>
                ))}
              </ul>
            </div>
          )}

          {formWarnings.length > 0 && (
            <div className="dust-alert" role="status">
              <ul>
                {formWarnings.map((warn) => (
                  <li key={warn}>{warn}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="dust-btn-row">
            <button type="submit" className="dust-btn dust-btn--primary">
              Save anonymized report locally
            </button>
            <button
              type="button"
              className="dust-btn"
              onClick={() => {
                setForm(initialForm(referenceDate));
                setFormErrors([]);
                setFormWarnings([]);
                setStatusMessage('Form cleared.');
              }}
            >
              Reset form
            </button>
          </div>
        </form>
      </section>

      <section id="dust-authorities" className="dust-panel" aria-labelledby="dust-auth-heading">
        <h2 id="dust-auth-heading">2. Which authority may handle this complaint?</h2>
        <p className="dust-subtitle">{routing.routingExplanation}</p>
        {routing.isMultiAgency && (
          <p className="dust-alert dust-alert--info" data-testid="multi-agency-notice">
            <strong>Multiple responsible agencies:</strong> This issue category spans{' '}
            {routing.distinctRoles.length} agency roles. Submit or track through the matching
            official portal for your locality.
          </p>
        )}

        <ul className="dust-list">
          {routing.agencies.map((agency) => (
            <li key={agency.id} className="dust-card" data-testid="authority-card">
              <div className="dust-badges">
                <span className="dust-badge">{agency.categoryLabel}</span>
                {agency.isFallback && <span className="dust-badge dust-badge--unknown">National baseline</span>}
              </div>
              <h3>{agency.name}</h3>
              <p>{agency.handles}</p>
              <p>
                <strong>Complaint channel:</strong> {agency.complaintChannel}
              </p>
              <p className="dust-hint">
                <strong>Provenance:</strong> {agency.provenanceNote} · Source: {agency.sourceLabel}
                {' · '}Response SLA: {agency.responseSla || 'Verify directly with authority'}
              </p>
              {agency.safeUrl && (
                <p>
                  <a href={agency.safeUrl} target="_blank" rel="noopener noreferrer">
                    Open official channel: {agency.sourceLabel}
                    <span className="dust-sr-only"> (opens in a new tab)</span>
                  </a>
                </p>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section id="dust-advisories" className="dust-panel" aria-labelledby="dust-adv-heading">
        <h2 id="dust-adv-heading">3. Official dust-control advisories &amp; freshness check</h2>
        <div className="dust-field" style={{ maxWidth: '280px', marginBottom: '0.75rem' }}>
          <label htmlFor="dust-ref-date">Check freshness as of date</label>
          <input
            id="dust-ref-date"
            type="date"
            value={referenceDate}
            onChange={(e) => setReferenceDate(e.target.value || defaultToday)}
          />
        </div>

        {staleAdvisoryCount > 0 && (
          <div className="dust-alert" role="alert" data-testid="stale-advisory-banner">
            <strong>{staleAdvisoryCount} advisory notice(s) are stale, revoked, or unverified</strong>{' '}
            as of {referenceDate}. Do not rely on outdated restrictions — verify directly on the
            official portal linked below.
          </div>
        )}

        <ul className="dust-list">
          {advisories.map((adv) => (
            <li key={adv.id} className="dust-card" data-testid="advisory-card">
              <div className="dust-badges">
                <span className={`dust-badge dust-badge--${adv.freshness.status}`}>
                  {adv.freshness.label}
                </span>
                <span className="dust-badge">{adv.scope}</span>
              </div>
              <h3>{adv.title}</h3>
              <p>{adv.summary}</p>
              {adv.freshness.warning && (
                <p className="dust-alert" role="note">
                  {adv.freshness.warning}
                </p>
              )}
              <p className="dust-hint">
                <strong>Authority:</strong> {adv.authority} ·{' '}
                <strong>Published:</strong> {adv.publishedDate || 'Unavailable'} ·{' '}
                <strong>Effective:</strong> {adv.effectiveDate || 'Verify locally'} ·{' '}
                {adv.revokedDate ? (
                  <>
                    <strong>Revoked:</strong> {adv.revokedDate} ·{' '}
                  </>
                ) : null}
                <strong>Last checked:</strong> {adv.lastChecked}
              </p>
              {adv.safeUrl && (
                <p>
                  <a href={adv.safeUrl} target="_blank" rel="noopener noreferrer">
                    Source: {adv.sourceLabel}
                    <span className="dust-sr-only"> (opens in a new tab)</span>
                  </a>
                </p>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section id="dust-tracker" className="dust-panel" aria-labelledby="dust-tracker-heading">
        <h2 id="dust-tracker-heading">4. Complaint follow-up &amp; repeat-incident coordination</h2>
        {reports.length === 0 ? (
          <p className="dust-hint">
            No local reports yet. Save an observation or reference above to track acknowledgements,
            inspections, actions taken, and repeat observations.
          </p>
        ) : (
          <ul className="dust-list">
            {reports.map((report) => {
              const analysis = siteAnalysisByKey.get(report.siteKey);
              const draft = followUpDrafts[report.id] || {
                date: referenceDate,
                event: 'Acknowledgement received',
                note: '',
                evidenceType: 'Text-only note (low bandwidth)',
              };
              const fb = followUpMessages[report.id];

              return (
                <li key={report.id} className="dust-card" data-testid="report-card">
                  <div className="dust-badges">
                    <span className="dust-badge">{report.recordTypeLabel}</span>
                    <span className="dust-badge">
                      {report.attributionStatus === 'user_cited_notice_reference_unverified'
                        ? 'User-cited notice · unverified'
                        : 'Party not identified'}
                    </span>
                    <span className="dust-badge">Anonymous</span>
                    {report.duplicateOf && (
                      <span className="dust-badge dust-badge--aging">
                        Duplicate of {report.duplicateOf}
                      </span>
                    )}
                    {analysis?.isRepeatIncident && (
                      <span className="dust-badge dust-badge--repeat">
                        Repeat site ({analysis.observationDays} days)
                      </span>
                    )}
                    {analysis?.recurredAfterAction && (
                      <span className="dust-badge dust-badge--revoked">
                        Recurred after reported action
                      </span>
                    )}
                  </div>

                  <h3>
                    {report.categoryLabel} · {report.location.landmark}
                  </h3>
                  <p className="dust-hint">
                    {report.id} · {report.jurisdiction} · {report.location.ward} · Observed{' '}
                    {report.observationDate} · {report.evidenceType}
                  </p>
                  <p>{report.description}</p>

                  {report.measuredReading && (
                    <p className="dust-hint">
                      <strong>Measured reading reference:</strong> {report.measuredReading.parameter}{' '}
                      {report.measuredReading.value} {report.measuredReading.unit} (Station{' '}
                      {report.measuredReading.stationId} · {report.measuredReading.sourceStatus})
                    </p>
                  )}

                  {report.officialNotice && (
                    <p className="dust-hint">
                      <strong>User-cited notice reference (not independently verified):</strong>{' '}
                      {report.officialNotice.issuingAuthority} · Ref{' '}
                      {report.officialNotice.referenceNumber} ({report.officialNotice.noticeDate})
                      {report.officialNotice.sourceUrl && (
                        <>
                          {' · '}
                          <a href={report.officialNotice.sourceUrl} target="_blank" rel="noopener noreferrer">
                            User-provided source link
                          </a>
                        </>
                      )}
                    </p>
                  )}

                  {analysis && (
                    <p className="dust-alert dust-alert--info" role="note">
                      <strong>Follow-up guidance:</strong> {analysis.recommendation}
                    </p>
                  )}

                  <ol className="dust-timeline" aria-label={`Timeline for ${report.id}`}>
                    {report.timeline.map((ev) => (
                      <li key={ev.id}>
                        <strong>{ev.date}</strong> · {ev.event} — {ev.note}{' '}
                        <span className="dust-hint">({ev.evidenceType})</span>
                      </li>
                    ))}
                  </ol>

                  <details>
                    <summary>Log acknowledgement, inspection, action, or repeat observation</summary>
                    <form onSubmit={(e) => handleAddFollowUp(e, report)} noValidate>
                      <div className="dust-grid">
                        <div className="dust-field">
                          <label htmlFor={`fu-date-${report.id}`}>Event date</label>
                          <input
                            id={`fu-date-${report.id}`}
                            type="date"
                            max={referenceDate}
                            value={draft.date}
                            onChange={(e) => handleFollowUpChange(report.id, 'date', e.target.value)}
                          />
                        </div>
                        <div className="dust-field">
                          <label htmlFor={`fu-event-${report.id}`}>Event type</label>
                          <select
                            id={`fu-event-${report.id}`}
                            value={draft.event}
                            onChange={(e) => handleFollowUpChange(report.id, 'event', e.target.value)}
                          >
                            {LIFECYCLE_EVENTS.map((kind) => (
                              <option key={kind} value={kind}>
                                {kind}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="dust-field">
                          <label htmlFor={`fu-evtype-${report.id}`}>Evidence note</label>
                          <select
                            id={`fu-evtype-${report.id}`}
                            value={draft.evidenceType}
                            onChange={(e) =>
                              handleFollowUpChange(report.id, 'evidenceType', e.target.value)
                            }
                          >
                            {EVIDENCE_TYPES.map((type) => (
                              <option key={type} value={type}>
                                {type}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                      <div className="dust-field" style={{ marginTop: '0.6rem' }}>
                        <label htmlFor={`fu-note-${report.id}`}>
                          Short update (no personal details or private IDs)
                        </label>
                        <input
                          id={`fu-note-${report.id}`}
                          type="text"
                          maxLength={400}
                          value={draft.note}
                          onChange={(e) => handleFollowUpChange(report.id, 'note', e.target.value)}
                        />
                      </div>
                      {fb && (
                        <p
                          role={fb.kind === 'error' ? 'alert' : 'status'}
                          className={`dust-alert${fb.kind === 'error' ? ' dust-alert--error' : ' dust-alert--info'}`}
                        >
                          {fb.text}
                        </p>
                      )}
                      <div className="dust-btn-row">
                        <button type="submit" className="dust-btn dust-btn--primary">
                          Add timeline update
                        </button>
                      </div>
                    </form>
                  </details>

                  <div className="dust-btn-row">
                    <button
                      type="button"
                      className="dust-btn"
                      onClick={() => handleCopySummary(report)}
                    >
                      Copy anonymized summary
                    </button>
                    <button
                      type="button"
                      className="dust-btn"
                      onClick={() =>
                        setActiveSummaryId((cur) => (cur === report.id ? null : report.id))
                      }
                    >
                      {activeSummaryId === report.id ? 'Hide summary' : 'View plain-text summary'}
                    </button>
                    <button
                      type="button"
                      className="dust-btn"
                      onClick={() => handleDownloadText(report)}
                    >
                      Download .txt
                    </button>
                    <button
                      type="button"
                      className="dust-btn"
                      onClick={() => handleDownloadJson(report)}
                    >
                      Download .json
                    </button>
                    <button
                      type="button"
                      className="dust-btn dust-btn--danger"
                      onClick={() => handleDeleteReport(report.id)}
                    >
                      Remove draft
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {activeSummaryReport && (
          <div style={{ marginTop: '1rem' }}>
            <h3>Anonymized plain-text summary ({activeSummaryReport.id})</h3>
            <pre className="dust-pre" data-testid="summary-preview">
              {buildAnonymizedSummary(activeSummaryReport, referenceDate)}
            </pre>
          </div>
        )}
      </section>
    </main>
  );
}
