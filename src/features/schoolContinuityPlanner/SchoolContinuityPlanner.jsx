import { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Building2,
  CalendarDays,
  CheckSquare,
  Copy,
  Download,
  ExternalLink,
  FileWarning,
  GraduationCap,
  Landmark,
  Plus,
  Printer,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import StandardPageHeader from '../../components/common/StandardPageHeader';
import { useLanguage } from '../../context/LanguageContext';
import { safeHttpUrl } from '../../utils/safeContent';
import {
  ACADEMIC_CALENDARS,
  BOARDS,
  CHECKLIST_TEMPLATES,
  DOCUMENT_STATUSES,
  DOCUMENT_TEMPLATES,
  GRADE_STAGES,
  NON_GUARANTEE_NOTICE,
  PRIVACY_MINIMIZATION_NOTICE,
  RULE_LAYER_ORDER,
  RULE_LAYERS,
  STATE_OPTIONS,
  SUBJECT_CATEGORIES,
  SUBJECT_MAPPING_STATUSES,
  TRANSFER_TIMINGS,
} from './data';
import {
  getPlannerLanguageStatus,
  translatePlannerMessage,
} from './messages';
import {
  buildPrintableChecklist,
  createChildProfile,
  duplicateProfileSettings,
  evaluateContinuityPlan,
  MAX_CHILDREN,
  sanitizeChildDraft,
} from './plannerEngine';
import {
  exportContinuityDraftsJson,
  purgeContinuityDrafts,
  readContinuityDrafts,
  saveContinuityDrafts,
} from './storage';
import './planner.css';

function RuleLayerIcon({ layer }) {
  if (layer === 'board_rule') return <Landmark size={13} aria-hidden="true" />;
  if (layer === 'state_rule') return <Scale size={13} aria-hidden="true" />;
  return <Building2 size={13} aria-hidden="true" />;
}

function RuleLayerBadge({ layer, label }) {
  return (
    <span className={`scp-layer-badge scp-layer-${layer}`}>
      <RuleLayerIcon layer={layer} />
      <span>{label}</span>
    </span>
  );
}

function triggerDownload(filename, content, mimeType) {
  if (typeof document === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) {
    return false;
  }
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 500);
  return true;
}

export default function SchoolContinuityPlanner() {
  const { language } = useLanguage();
  const [plannerState, setPlannerState] = useState(() => readContinuityDrafts());
  const [layerFilter, setLayerFilter] = useState('all');
  const [pendingDeleteId, setPendingDeleteId] = useState(null);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [showPrintPreview, setShowPrintPreview] = useState(false);

  const [newSubject, setNewSubject] = useState({
    category: 'core',
    originSubject: '',
    destSubject: '',
    status: 'aligned',
  });

  const tr = useCallback((key) => translatePlannerMessage(language, key).text, [language]);
  const langStatus = useMemo(() => getPlannerLanguageStatus(language), [language]);

  const activeChild = useMemo(
    () =>
      plannerState.children.find((child) => child.id === plannerState.activeChildId) ||
      plannerState.children[0],
    [plannerState]
  );

  const evaluation = useMemo(
    () => evaluateContinuityPlan(activeChild, layerFilter),
    [activeChild, layerFilter]
  );

  const livePrivacyIssues = useMemo(
    () => sanitizeChildDraft(activeChild).sensitiveIssues,
    [activeChild]
  );

  const printableText = useMemo(
    () => buildPrintableChecklist(activeChild, evaluation),
    [activeChild, evaluation]
  );

  const updateActiveChild = useCallback((updater) => {
    setErrorMessage('');
    setPlannerState((prev) => ({
      ...prev,
      children: prev.children.map((child) =>
        child.id === prev.activeChildId ? updater(child) : child
      ),
    }));
  }, []);

  const handleSelectChild = (childId) => {
    setPendingDeleteId(null);
    setStatusMessage('');
    setErrorMessage('');
    setPlannerState((prev) => ({ ...prev, activeChildId: childId }));
    const found = plannerState.children.find((c) => c.id === childId);
    if (found) setStatusMessage(`Switched to profile: ${found.alias}. Records are isolated.`);
  };

  const handleAddChild = () => {
    if (plannerState.children.length >= MAX_CHILDREN) {
      setErrorMessage(`Maximum ${MAX_CHILDREN} local child profiles supported in one draft.`);
      return;
    }
    const letter = String.fromCharCode(65 + plannerState.children.length);
    const next = createChildProfile({ alias: `Child ${letter}` });
    setPlannerState((prev) => ({
      ...prev,
      children: [...prev.children, next],
      activeChildId: next.id,
    }));
    setStatusMessage(`Added isolated child profile: ${next.alias}.`);
    setErrorMessage('');
  };

  const handleDuplicateSettings = () => {
    if (plannerState.children.length >= MAX_CHILDREN) {
      setErrorMessage(`Maximum ${MAX_CHILDREN} local child profiles supported in one draft.`);
      return;
    }
    const letter = String.fromCharCode(65 + plannerState.children.length);
    const next = duplicateProfileSettings(activeChild, `Child ${letter} (same route)`);
    setPlannerState((prev) => ({
      ...prev,
      children: [...prev.children, next],
      activeChildId: next.id,
    }));
    setStatusMessage(
      `Created ${next.alias} with copied origin/destination settings only. Checklist, documents, subjects, and notes start empty.`
    );
    setErrorMessage('');
  };

  const handleConfirmDeleteChild = (childId) => {
    if (plannerState.children.length <= 1) {
      setErrorMessage('At least one profile must remain. Use reset to clear this profile.');
      setPendingDeleteId(null);
      return;
    }
    const remaining = plannerState.children.filter((c) => c.id !== childId);
    setPlannerState((prev) => ({
      ...prev,
      children: remaining,
      activeChildId: remaining[0].id,
    }));
    setPendingDeleteId(null);
    setStatusMessage('Deleted selected child profile from the local draft.');
  };

  const handleSaveLocally = () => {
    setErrorMessage('');
    try {
      const saved = saveContinuityDrafts(plannerState);
      setPlannerState((prev) => ({ ...prev, updatedAt: saved.updatedAt, consentGranted: true }));
      setStatusMessage('Draft saved locally on this device. Nothing was sent to any server.');
    } catch (err) {
      setErrorMessage(err.message || 'Unable to save draft locally.');
    }
  };

  const handleConsentToggle = (checked) => {
    setErrorMessage('');
    setPlannerState((prev) => ({ ...prev, consentGranted: checked }));
    if (!checked) {
      setStatusMessage('Local storage consent unchecked. Click "Revoke consent & delete all local drafts" to erase saved browser data.');
    }
  };

  const handleExportJson = () => {
    if (livePrivacyIssues.length > 0) {
      setErrorMessage(
        `Remove sensitive data (${livePrivacyIssues.join(', ')}) before exporting.`
      );
      return;
    }
    const json = exportContinuityDraftsJson(plannerState);
    triggerDownload('school-continuity-draft.json', json, 'application/json');
    setStatusMessage('Exported local JSON draft without server upload.');
  };

  const handleResetActiveChild = () => {
    updateActiveChild((child) =>
      createChildProfile({
        id: child.id,
        alias: child.alias,
        originState: child.originState,
        destState: child.destState,
        originBoard: child.originBoard,
        destBoard: child.destBoard,
        gradeStage: child.gradeStage,
      })
    );
    setStatusMessage(`Reset checklist, documents, subjects, timeline, and notes for ${activeChild.alias} only.`);
  };

  const handlePurgeAll = () => {
    const fresh = purgeContinuityDrafts();
    setPlannerState(fresh);
    setPendingDeleteId(null);
    setErrorMessage('');
    setStatusMessage('Consent revoked and all locally saved drafts deleted from this browser.');
  };

  const handlePrint = () => {
    setShowPrintPreview(true);
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
      try {
        window.print();
      } catch {
        // Print dialog unavailable in non-interactive environments.
      }
    }
  };

  const handleAddSubject = (e) => {
    e.preventDefault();
    if (!newSubject.originSubject.trim() && !newSubject.destSubject.trim()) {
      setErrorMessage('Enter at least an origin or destination subject label.');
      return;
    }
    const row = {
      id: `subj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      category: newSubject.category,
      originSubject: newSubject.originSubject.trim(),
      destSubject: newSubject.destSubject.trim(),
      status: newSubject.status,
    };
    updateActiveChild((child) => ({
      ...child,
      subjectMappings: [...child.subjectMappings, row],
    }));
    setNewSubject({ category: 'core', originSubject: '', destSubject: '', status: 'aligned' });
    setStatusMessage('Added subject mapping row to active child profile.');
  };

  const handleRemoveSubject = (rowId) => {
    updateActiveChild((child) => ({
      ...child,
      subjectMappings: child.subjectMappings.filter((row) => row.id !== rowId),
    }));
  };

  const idPrefix = `scp-${activeChild.id}`;

  return (
    <main className="scp-page" id="school-continuity-planner-main">
      <div className="scp-no-print">
        <StandardPageHeader
          eyebrow={tr('header.eyebrow')}
          eyebrowIcon={<GraduationCap size={16} />}
          title={tr('header.title')}
          subtitle={tr('header.subtitle')}
          badgeText={tr('header.badge')}
          badgeType="accent"
          align="left"
          maxWidth="840px"
        />
      </div>

      {/* Persistent Non-Guarantee & Privacy Banners */}
      <div className="scp-banner scp-banner-disclaimer" role="note" aria-label={tr('notice.nonGuaranteeTitle')}>
        <AlertTriangle size={20} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
        <div>
          <strong>{tr('notice.nonGuaranteeTitle')}:</strong> {NON_GUARANTEE_NOTICE}
        </div>
      </div>

      <div className="scp-banner scp-banner-privacy scp-no-print" role="note" aria-label={tr('notice.privacyTitle')}>
        <ShieldCheck size={20} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
        <div>
          <strong>{tr('notice.privacyTitle')}:</strong> {PRIVACY_MINIMIZATION_NOTICE}
        </div>
      </div>

      {langStatus.usesEnglishFallback && (
        <div className="scp-banner scp-banner-fallback scp-no-print" role="status">
          <span>
            {tr('notice.fallback')} ({langStatus.translatedCount}/{langStatus.totalCount} labels translated)
          </span>
        </div>
      )}

      {livePrivacyIssues.length > 0 && (
        <div className="scp-banner scp-banner-warning" role="alert">
          <ShieldAlert size={20} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>Sensitive data detected ({livePrivacyIssues.join(', ')}):</strong>{' '}
            Remove Aadhaar numbers, OTPs, passwords, PAN, phone numbers, email addresses, or student IDs. Local save and export are blocked until removed.
          </div>
        </div>
      )}

      {/* Multi-child Switcher (Isolated Records) */}
      <section className="scp-card scp-no-print" aria-labelledby="scp-children-heading">
        <div className="scp-row" style={{ justifyContent: 'space-between' }}>
          <div>
            <h2 id="scp-children-heading">
              <Users size={18} aria-hidden="true" style={{ verticalAlign: '-3px', marginRight: 6 }} />
              {tr('children.heading')}
            </h2>
            <p className="scp-muted">{tr('children.hint')}</p>
          </div>
          <div className="scp-row">
            <button type="button" className="scp-btn" onClick={handleAddChild}>
              <Plus size={16} aria-hidden="true" />
              <span>{tr('children.add')}</span>
            </button>
            <button type="button" className="scp-btn" onClick={handleDuplicateSettings}>
              <Copy size={16} aria-hidden="true" />
              <span>{tr('children.duplicateSettings')}</span>
            </button>
          </div>
        </div>

        <div className="scp-row" role="group" aria-label="Select child profile" style={{ marginTop: '0.5rem' }}>
          {plannerState.children.map((child) => (
            <button
              key={child.id}
              type="button"
              className="scp-chip-tab"
              aria-pressed={child.id === activeChild.id}
              onClick={() => handleSelectChild(child.id)}
            >
              <span>{child.alias}</span>
              <span style={{ fontSize: '0.78rem', opacity: 0.85 }}>
                ({child.originState} → {child.destState})
              </span>
            </button>
          ))}
        </div>

        <div className="scp-grid" style={{ marginTop: '0.9rem', alignItems: 'end' }}>
          <div className="scp-field">
            <label htmlFor={`${idPrefix}-alias`}>{tr('children.aliasLabel')}</label>
            <input
              id={`${idPrefix}-alias`}
              type="text"
              maxLength={60}
              value={activeChild.alias}
              onChange={(e) =>
                updateActiveChild((child) => ({ ...child, alias: e.target.value }))
              }
            />
          </div>

          <div className="scp-row">
            {pendingDeleteId === activeChild.id ? (
              <>
                <button
                  type="button"
                  className="scp-btn scp-btn-danger"
                  onClick={() => handleConfirmDeleteChild(activeChild.id)}
                >
                  {tr('children.confirmDelete')}
                </button>
                <button
                  type="button"
                  className="scp-btn"
                  onClick={() => setPendingDeleteId(null)}
                >
                  {tr('children.cancelDelete')}
                </button>
              </>
            ) : (
              <button
                type="button"
                className="scp-btn scp-btn-danger"
                disabled={plannerState.children.length <= 1}
                onClick={() => setPendingDeleteId(activeChild.id)}
              >
                <Trash2 size={16} aria-hidden="true" />
                <span>{tr('children.delete')}</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Summary Metrics */}
      <div className="scp-stats" aria-label="Active child transfer summary">
        <div className="scp-stat">
          <span className="scp-stat-value">{evaluation.summaryStats.applicableRulesCount}</span>
          <span className="scp-stat-label">Published rules shown</span>
        </div>
        <div className="scp-stat">
          <span className="scp-stat-value">{evaluation.summaryStats.conflictCount}</span>
          <span className="scp-stat-label">Missing / conflict alerts</span>
        </div>
        <div className="scp-stat">
          <span className="scp-stat-value">{evaluation.summaryStats.highPriorityFlags}</span>
          <span className="scp-stat-label">High-priority confirmations</span>
        </div>
        <div className="scp-stat">
          <span className="scp-stat-value">{evaluation.checklistProgress.percent}%</span>
          <span className="scp-stat-label">
            Checklist ({evaluation.checklistProgress.done}/{evaluation.checklistProgress.total})
          </span>
        </div>
      </div>

      {/* Section 1: Origin & Destination */}
      <section className="scp-card" aria-labelledby="scp-journey-heading">
        <h2 id="scp-journey-heading">{tr('section.journey')}</h2>
        <p className="scp-muted">
          Active profile: <strong>{activeChild.alias}</strong> · Cycle:{' '}
          <strong>{evaluation.comparison.effectiveCycle}</strong> · Source review date:{' '}
          {evaluation.comparison.lastVerified}
        </p>

        <div className="scp-grid">
          <div className="scp-field">
            <label htmlFor={`${idPrefix}-origin-state`}>Origin State / UT</label>
            <select
              id={`${idPrefix}-origin-state`}
              value={activeChild.originState}
              onChange={(e) =>
                updateActiveChild((child) => ({ ...child, originState: e.target.value }))
              }
            >
              {STATE_OPTIONS.map((st) => (
                <option key={st} value={st}>{st}</option>
              ))}
            </select>
          </div>

          <div className="scp-field">
            <label htmlFor={`${idPrefix}-dest-state`}>Destination State / UT</label>
            <select
              id={`${idPrefix}-dest-state`}
              value={activeChild.destState}
              onChange={(e) =>
                updateActiveChild((child) => ({ ...child, destState: e.target.value }))
              }
            >
              {STATE_OPTIONS.map((st) => (
                <option key={st} value={st}>{st}</option>
              ))}
            </select>
          </div>

          <div className="scp-field">
            <label htmlFor={`${idPrefix}-origin-board`}>Origin Board / Authority</label>
            <select
              id={`${idPrefix}-origin-board`}
              value={activeChild.originBoard}
              onChange={(e) =>
                updateActiveChild((child) => ({ ...child, originBoard: e.target.value }))
              }
            >
              {BOARDS.map((b) => (
                <option key={b.id} value={b.id}>{b.label}</option>
              ))}
            </select>
          </div>

          <div className="scp-field">
            <label htmlFor={`${idPrefix}-dest-board`}>Destination Board / Authority</label>
            <select
              id={`${idPrefix}-dest-board`}
              value={activeChild.destBoard}
              onChange={(e) =>
                updateActiveChild((child) => ({ ...child, destBoard: e.target.value }))
              }
            >
              {BOARDS.map((b) => (
                <option key={b.id} value={b.id}>{b.label}</option>
              ))}
            </select>
          </div>

          <div className="scp-field">
            <label htmlFor={`${idPrefix}-grade-stage`}>Target Class Stage</label>
            <select
              id={`${idPrefix}-grade-stage`}
              value={activeChild.gradeStage}
              onChange={(e) =>
                updateActiveChild((child) => ({ ...child, gradeStage: e.target.value }))
              }
            >
              {GRADE_STAGES.map((stage) => (
                <option key={stage.id} value={stage.id}>{stage.label}</option>
              ))}
            </select>
          </div>

          <div className="scp-field">
            <label htmlFor={`${idPrefix}-timing`}>Transfer Timing</label>
            <select
              id={`${idPrefix}-timing`}
              value={activeChild.transferTiming}
              onChange={(e) =>
                updateActiveChild((child) => ({ ...child, transferTiming: e.target.value }))
              }
            >
              {TRANSFER_TIMINGS.map((t) => (
                <option key={t.id} value={t.id}>{t.label}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="scp-grid-two" style={{ marginTop: '0.9rem' }}>
          <div className="scp-rule-item">
            <strong>Origin Authority Overview</strong>
            <p className="scp-muted" style={{ marginBottom: '0.35rem' }}>
              {evaluation.comparison.originBoardInfo.authorityName} — {evaluation.comparison.originBoardInfo.migrationNote}
            </p>
            {safeHttpUrl(evaluation.comparison.originBoardInfo.officialUrl) && (
              <a
                className="scp-inline-link"
                href={safeHttpUrl(evaluation.comparison.originBoardInfo.officialUrl)}
                target="_blank"
                rel="noopener noreferrer"
              >
                <span>Origin board portal</span>
                <ExternalLink size={13} aria-hidden="true" />
              </a>
            )}
          </div>
          <div className="scp-rule-item">
            <strong>Destination Authority Overview</strong>
            <p className="scp-muted" style={{ marginBottom: '0.35rem' }}>
              {evaluation.comparison.destBoardInfo.authorityName} — {evaluation.comparison.destBoardInfo.languageStructure}
            </p>
            {safeHttpUrl(evaluation.comparison.destBoardInfo.officialUrl) && (
              <a
                className="scp-inline-link"
                href={safeHttpUrl(evaluation.comparison.destBoardInfo.officialUrl)}
                target="_blank"
                rel="noopener noreferrer"
              >
                <span>Destination board portal</span>
                <ExternalLink size={13} aria-hidden="true" />
              </a>
            )}
          </div>
        </div>
      </section>

      {/* Section 2: Rule Layer Distinction */}
      <section className="scp-card" aria-labelledby="scp-rules-heading">
        <h2 id="scp-rules-heading">{tr('section.rules')}</h2>
        <p className="scp-muted">
          Every requirement below is separated into Board Rules, State / UT Rules, or Individual School Policies so you know who actually controls each requirement.
        </p>

        <div className="scp-grid" style={{ marginBottom: '0.85rem' }}>
          {RULE_LAYER_ORDER.map((layerId) => {
            const info = RULE_LAYERS[layerId];
            return (
              <div key={layerId} className="scp-rule-item">
                <RuleLayerBadge layer={layerId} label={tr(`ruleLayer.${layerId}`)} />
                <p className="scp-muted" style={{ marginBottom: 0 }}>{info.description}</p>
              </div>
            );
          })}
        </div>

        <div className="scp-row scp-no-print" role="group" aria-label="Filter requirements by rule layer">
          <button
            type="button"
            className="scp-chip-tab"
            aria-pressed={layerFilter === 'all'}
            onClick={() => setLayerFilter('all')}
          >
            {tr('ruleLayer.all')}
          </button>
          {RULE_LAYER_ORDER.map((layerId) => (
            <button
              key={layerId}
              type="button"
              className="scp-chip-tab"
              aria-pressed={layerFilter === layerId}
              onClick={() => setLayerFilter(layerId)}
            >
              {tr(`ruleLayer.${layerId}`)}
            </button>
          ))}
        </div>

        <div className="scp-rule-list">
          {evaluation.comparison.rules.map((rule) => {
            const sourceReview = rule.sourceReview;
            const href = safeHttpUrl(sourceReview?.url || rule.officialSourceUrl);
            const sourceStatusKey = `source.status.${sourceReview?.status || 'official_portal_reference'}`;
            return (
              <article key={rule.id} className="scp-rule-item">
                <div className="scp-rule-header">
                  <RuleLayerBadge layer={rule.ruleLayer} label={tr(`ruleLayer.${rule.ruleLayer}`)} />
                  <span className="scp-severity scp-severity-info">
                    {rule.side === 'both' ? 'Origin & Destination' : `${rule.side} side`}
                  </span>
                  {rule.requiresDirectConfirmation && (
                    <span className="scp-severity scp-severity-medium">
                      {tr('status.needsConfirmation')}
                    </span>
                  )}
                </div>
                <h3 className="scp-rule-title">{rule.title}</h3>
                <p style={{ margin: '0.2rem 0 0.45rem', lineHeight: 1.5 }}>{rule.summary}</p>
                <div className="scp-rule-meta">
                  <span>Authority: {rule.authority}</span>
                </div>
                <div
                  className="scp-rule-provenance"
                  data-testid={`rule-source-${rule.id}`}
                >
                  <span className={`scp-source-status scp-source-status-${sourceReview?.status || 'unknown'}`}>
                    {tr(sourceStatusKey)}
                  </span>
                  {sourceReview?.title && <p><strong>{sourceReview.title}</strong></p>}
                  {sourceReview?.authority && (
                    <p><strong>Source issuer:</strong> {sourceReview.authority}</p>
                  )}
                  {sourceReview?.jurisdiction && (
                    <p><strong>{tr('source.scope')}:</strong> {sourceReview.jurisdiction}</p>
                  )}
                  {sourceReview?.publicationDate && (
                    <p><strong>{tr('source.published')}:</strong> {sourceReview.publicationDate}</p>
                  )}
                  {sourceReview?.effectiveDate && (
                    <p><strong>{tr('source.effective')}:</strong> {sourceReview.effectiveDate}</p>
                  )}
                  {sourceReview?.lastVerifiedDate && (
                    <p><strong>{tr('source.checked')}:</strong> {sourceReview.lastVerifiedDate}</p>
                  )}
                  {sourceReview?.note && <p>{sourceReview.note}</p>}
                  {href && (
                    <a
                      className="scp-inline-link"
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <span>{tr('source.open')}</span>
                      <ExternalLink size={13} aria-hidden="true" />
                    </a>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Section 3: Documents, Missing Records & Name Consistency */}
      <section className="scp-card" aria-labelledby="scp-docs-heading">
        <h2 id="scp-docs-heading">
          <FileWarning size={18} aria-hidden="true" style={{ verticalAlign: '-3px', marginRight: 6 }} />
          {tr('section.documents')}
        </h2>
        <p className="scp-muted">
          Track document availability and check for conflicting class levels, dates, or name/initial variations across records. Use short placeholder labels (for example, &ldquo;A. Rao&rdquo; vs &ldquo;Ananya Rao&rdquo;) — stays strictly local.
        </p>

        <div className="scp-table-wrap">
          <table className="scp-table">
            <caption>Source document readiness for {activeChild.alias}</caption>
            <thead>
              <tr>
                <th scope="col">Document &amp; Rule Layer</th>
                <th scope="col">Availability</th>
                <th scope="col">Non-PII Note</th>
              </tr>
            </thead>
            <tbody>
              {DOCUMENT_TEMPLATES.map((tpl) => {
                const entry = activeChild.documents[tpl.id] || { status: 'pending', note: '' };
                const href = safeHttpUrl(tpl.officialUrl);
                return (
                  <tr key={tpl.id}>
                    <td>
                      <div style={{ fontWeight: 600, marginBottom: 4 }}>{tpl.label}</div>
                      <RuleLayerBadge layer={tpl.ruleLayer} label={tr(`ruleLayer.${tpl.ruleLayer}`)} />
                      <div className="scp-muted" style={{ marginTop: 4, marginBottom: 0 }}>
                        {tpl.description}{' '}
                        {href && (
                          <a className="scp-inline-link" href={href} target="_blank" rel="noopener noreferrer">
                            <span>Source</span>
                            <ExternalLink size={12} aria-hidden="true" />
                          </a>
                        )}
                      </div>
                    </td>
                    <td>
                      <label htmlFor={`${idPrefix}-doc-status-${tpl.id}`} className="sr-only">
                        Status for {tpl.label}
                      </label>
                      <select
                        id={`${idPrefix}-doc-status-${tpl.id}`}
                        value={entry.status}
                        onChange={(e) =>
                          updateActiveChild((child) => ({
                            ...child,
                            documents: {
                              ...child.documents,
                              [tpl.id]: { ...entry, status: e.target.value },
                            },
                          }))
                        }
                      >
                        {DOCUMENT_STATUSES.map((st) => (
                          <option key={st.id} value={st.id}>{st.label}</option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <label htmlFor={`${idPrefix}-doc-note-${tpl.id}`} className="sr-only">
                        Note for {tpl.label}
                      </label>
                      <input
                        id={`${idPrefix}-doc-note-${tpl.id}`}
                        type="text"
                        maxLength={160}
                        placeholder="Optional status note (no IDs)"
                        value={entry.note}
                        onChange={(e) =>
                          updateActiveChild((child) => ({
                            ...child,
                            documents: {
                              ...child.documents,
                              [tpl.id]: { ...entry, note: e.target.value },
                            },
                          }))
                        }
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <h3>Record Consistency Checks (Class, TC Dates &amp; Name Variations)</h3>
        <div className="scp-grid">
          <div className="scp-field">
            <label htmlFor={`${idPrefix}-origin-class`}>TC Last Class Attended (1–12)</label>
            <input
              id={`${idPrefix}-origin-class`}
              type="number"
              min="1"
              max="12"
              value={activeChild.recordMeta.originLastClass}
              onChange={(e) =>
                updateActiveChild((child) => ({
                  ...child,
                  recordMeta: { ...child.recordMeta, originLastClass: e.target.value },
                }))
              }
            />
          </div>
          <div className="scp-field">
            <label htmlFor={`${idPrefix}-marksheet-class`}>Marksheet Class (1–12)</label>
            <input
              id={`${idPrefix}-marksheet-class`}
              type="number"
              min="1"
              max="12"
              value={activeChild.recordMeta.marksheetClass}
              onChange={(e) =>
                updateActiveChild((child) => ({
                  ...child,
                  recordMeta: { ...child.recordMeta, marksheetClass: e.target.value },
                }))
              }
            />
          </div>
          <div className="scp-field">
            <label htmlFor={`${idPrefix}-target-class`}>Target Admission Class (1–12)</label>
            <input
              id={`${idPrefix}-target-class`}
              type="number"
              min="1"
              max="12"
              value={activeChild.recordMeta.targetClass}
              onChange={(e) =>
                updateActiveChild((child) => ({
                  ...child,
                  recordMeta: { ...child.recordMeta, targetClass: e.target.value },
                }))
              }
            />
          </div>
          <div className="scp-field">
            <label htmlFor={`${idPrefix}-leaving-date`}>TC Leaving Date (optional)</label>
            <input
              id={`${idPrefix}-leaving-date`}
              type="date"
              value={activeChild.recordMeta.tcLeavingDate}
              onChange={(e) =>
                updateActiveChild((child) => ({
                  ...child,
                  recordMeta: { ...child.recordMeta, tcLeavingDate: e.target.value },
                }))
              }
            />
          </div>
          <div className="scp-field">
            <label htmlFor={`${idPrefix}-issue-date`}>TC Issue Date (optional)</label>
            <input
              id={`${idPrefix}-issue-date`}
              type="date"
              value={activeChild.recordMeta.tcIssueDate}
              onChange={(e) =>
                updateActiveChild((child) => ({
                  ...child,
                  recordMeta: { ...child.recordMeta, tcIssueDate: e.target.value },
                }))
              }
            />
          </div>
          <div className="scp-field">
            <label htmlFor={`${idPrefix}-dob-consistency`}>Date of Birth Consistency (do not enter DOB)</label>
            <select
              id={`${idPrefix}-dob-consistency`}
              value={activeChild.recordMeta.dobConsistency}
              onChange={(e) =>
                updateActiveChild((child) => ({
                  ...child,
                  recordMeta: { ...child.recordMeta, dobConsistency: e.target.value },
                }))
              }
            >
              <option value="unknown">Not yet compared</option>
              <option value="matches">Consistent across documents</option>
              <option value="mismatch">Mismatch found across documents</option>
            </select>
          </div>
          <div className="scp-field">
            <label htmlFor={`${idPrefix}-parent-consistency`}>Parent / Guardian Name Consistency</label>
            <select
              id={`${idPrefix}-parent-consistency`}
              value={activeChild.recordMeta.parentNameConsistency}
              onChange={(e) =>
                updateActiveChild((child) => ({
                  ...child,
                  recordMeta: { ...child.recordMeta, parentNameConsistency: e.target.value },
                }))
              }
            >
              <option value="unknown">Not yet compared</option>
              <option value="matches">Consistent across documents</option>
              <option value="mismatch">Spelling / format mismatch found</option>
            </select>
          </div>
        </div>

        <h3>Local Name-Variation Checker (Initials / Placeholders Only)</h3>
        <div className="scp-grid">
          <div className="scp-field">
            <label htmlFor={`${idPrefix}-name-ref`}>Reference Format (e.g., A. Sharma)</label>
            <input
              id={`${idPrefix}-name-ref`}
              type="text"
              maxLength={60}
              value={activeChild.nameCheck.referenceLabel}
              onChange={(e) =>
                updateActiveChild((child) => ({
                  ...child,
                  nameCheck: { ...child.nameCheck, referenceLabel: e.target.value },
                }))
              }
            />
          </div>
          <div className="scp-field">
            <label htmlFor={`${idPrefix}-name-tc`}>TC Format</label>
            <input
              id={`${idPrefix}-name-tc`}
              type="text"
              maxLength={60}
              value={activeChild.nameCheck.tcLabel}
              onChange={(e) =>
                updateActiveChild((child) => ({
                  ...child,
                  nameCheck: { ...child.nameCheck, tcLabel: e.target.value },
                }))
              }
            />
          </div>
          <div className="scp-field">
            <label htmlFor={`${idPrefix}-name-ms`}>Marksheet Format</label>
            <input
              id={`${idPrefix}-name-ms`}
              type="text"
              maxLength={60}
              value={activeChild.nameCheck.marksheetLabel}
              onChange={(e) =>
                updateActiveChild((child) => ({
                  ...child,
                  nameCheck: { ...child.nameCheck, marksheetLabel: e.target.value },
                }))
              }
            />
          </div>
          <div className="scp-field">
            <label htmlFor={`${idPrefix}-name-mig`}>Migration Cert Format</label>
            <input
              id={`${idPrefix}-name-mig`}
              type="text"
              maxLength={60}
              value={activeChild.nameCheck.migrationLabel}
              onChange={(e) =>
                updateActiveChild((child) => ({
                  ...child,
                  nameCheck: { ...child.nameCheck, migrationLabel: e.target.value },
                }))
              }
            />
          </div>
          <div className="scp-field">
            <label htmlFor={`${idPrefix}-name-birth`}>Birth Record Format</label>
            <input
              id={`${idPrefix}-name-birth`}
              type="text"
              maxLength={60}
              value={activeChild.nameCheck.birthRecordLabel}
              onChange={(e) =>
                updateActiveChild((child) => ({
                  ...child,
                  nameCheck: { ...child.nameCheck, birthRecordLabel: e.target.value },
                }))
              }
            />
          </div>
        </div>

        {evaluation.conflicts.length > 0 && (
          <div className="scp-rule-list" aria-live="polite">
            {evaluation.conflicts.map((finding) => (
              <div key={finding.id} className="scp-rule-item">
                <div className="scp-rule-header">
                  <span className={`scp-severity scp-severity-${finding.severity}`}>
                    {finding.severity}
                  </span>
                  <RuleLayerBadge layer={finding.ruleLayer} label={tr(`ruleLayer.${finding.ruleLayer}`)} />
                </div>
                <p style={{ margin: '0.2rem 0' }}>{finding.message}</p>
                <p className="scp-muted" style={{ marginBottom: 0 }}>{finding.action}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Section 4: Subject Mapping Organizer */}
      <section className="scp-card" aria-labelledby="scp-subjects-heading">
        <h2 id="scp-subjects-heading">{tr('section.subjects')}</h2>
        <p className="scp-muted">
          Map languages, core subjects, and electives between origin and destination schools. Subject acceptance is never guaranteed and depends on individual school offerings and board rules.
        </p>

        <form className="scp-grid scp-no-print" onSubmit={handleAddSubject} style={{ alignItems: 'end' }}>
          <div className="scp-field">
            <label htmlFor={`${idPrefix}-subj-cat`}>Subject Category</label>
            <select
              id={`${idPrefix}-subj-cat`}
              value={newSubject.category}
              onChange={(e) => setNewSubject((prev) => ({ ...prev, category: e.target.value }))}
            >
              {SUBJECT_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </select>
          </div>
          <div className="scp-field">
            <label htmlFor={`${idPrefix}-subj-origin`}>Origin Subject</label>
            <input
              id={`${idPrefix}-subj-origin`}
              type="text"
              maxLength={60}
              value={newSubject.originSubject}
              onChange={(e) => setNewSubject((prev) => ({ ...prev, originSubject: e.target.value }))}
            />
          </div>
          <div className="scp-field">
            <label htmlFor={`${idPrefix}-subj-dest`}>Proposed Destination Subject</label>
            <input
              id={`${idPrefix}-subj-dest`}
              type="text"
              maxLength={60}
              value={newSubject.destSubject}
              onChange={(e) => setNewSubject((prev) => ({ ...prev, destSubject: e.target.value }))}
            />
          </div>
          <div className="scp-field">
            <label htmlFor={`${idPrefix}-subj-status`}>Mapping Status</label>
            <select
              id={`${idPrefix}-subj-status`}
              value={newSubject.status}
              onChange={(e) => setNewSubject((prev) => ({ ...prev, status: e.target.value }))}
            >
              {SUBJECT_MAPPING_STATUSES.map((s) => (
                <option key={s.id} value={s.id}>{s.label}</option>
              ))}
            </select>
          </div>
          <button type="submit" className="scp-btn scp-btn-primary">
            <Plus size={16} aria-hidden="true" />
            <span>Add subject</span>
          </button>
        </form>

        {activeChild.subjectMappings.length > 0 && (
          <div className="scp-table-wrap" style={{ marginTop: '0.9rem' }}>
            <table className="scp-table">
              <caption>Subject mapping for {activeChild.alias}</caption>
              <thead>
                <tr>
                  <th scope="col">Category</th>
                  <th scope="col">Origin</th>
                  <th scope="col">Destination</th>
                  <th scope="col">Status</th>
                  <th scope="col" className="scp-no-print">Action</th>
                </tr>
              </thead>
              <tbody>
                {activeChild.subjectMappings.map((row) => (
                  <tr key={row.id}>
                    <td>{row.category.replace(/_/g, ' ')}</td>
                    <td>{row.originSubject || '—'}</td>
                    <td>{row.destSubject || '—'}</td>
                    <td>{row.status.replace(/_/g, ' ')}</td>
                    <td className="scp-no-print">
                      <button
                        type="button"
                        className="scp-btn scp-btn-danger"
                        onClick={() => handleRemoveSubject(row.id)}
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {evaluation.subjectReview.issues.length > 0 && (
          <div className="scp-rule-list">
            {evaluation.subjectReview.issues.map((issue) => (
              <div key={issue.id} className="scp-rule-item">
                <span className={`scp-severity scp-severity-${issue.severity}`}>{issue.severity}</span>{' '}
                <RuleLayerBadge layer={issue.ruleLayer} label={tr(`ruleLayer.${issue.ruleLayer}`)} />
                <p style={{ margin: '0.35rem 0 0' }}>{issue.message}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Section 5: Academic Calendar & Admission Timeline */}
      <section className="scp-card" aria-labelledby="scp-timeline-heading">
        <h2 id="scp-timeline-heading">
          <CalendarDays size={18} aria-hidden="true" style={{ verticalAlign: '-3px', marginRight: 6 }} />
          {tr('section.timeline')}
        </h2>
        <div className="scp-grid">
          <div className="scp-field">
            <label htmlFor={`${idPrefix}-origin-cal`}>Origin Academic Calendar</label>
            <select
              id={`${idPrefix}-origin-cal`}
              value={activeChild.originCalendar}
              onChange={(e) =>
                updateActiveChild((child) => ({ ...child, originCalendar: e.target.value }))
              }
            >
              {ACADEMIC_CALENDARS.map((c) => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </select>
          </div>
          <div className="scp-field">
            <label htmlFor={`${idPrefix}-dest-cal`}>Destination Academic Calendar</label>
            <select
              id={`${idPrefix}-dest-cal`}
              value={activeChild.destCalendar}
              onChange={(e) =>
                updateActiveChild((child) => ({ ...child, destCalendar: e.target.value }))
              }
            >
              {ACADEMIC_CALENDARS.map((c) => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </select>
          </div>
          <div className="scp-field">
            <label htmlFor={`${idPrefix}-tl-applied`}>TC Application Date</label>
            <input
              id={`${idPrefix}-tl-applied`}
              type="date"
              value={activeChild.timeline.tcAppliedDate}
              onChange={(e) =>
                updateActiveChild((child) => ({
                  ...child,
                  timeline: { ...child.timeline, tcAppliedDate: e.target.value },
                }))
              }
            />
          </div>
          <div className="scp-field">
            <label htmlFor={`${idPrefix}-tl-expected`}>Expected TC Issue Date</label>
            <input
              id={`${idPrefix}-tl-expected`}
              type="date"
              value={activeChild.timeline.tcExpectedDate}
              onChange={(e) =>
                updateActiveChild((child) => ({
                  ...child,
                  timeline: { ...child.timeline, tcExpectedDate: e.target.value },
                }))
              }
            />
          </div>
          <div className="scp-field">
            <label htmlFor={`${idPrefix}-tl-open`}>Destination Admission Window Opens</label>
            <input
              id={`${idPrefix}-tl-open`}
              type="date"
              value={activeChild.timeline.destWindowOpen}
              onChange={(e) =>
                updateActiveChild((child) => ({
                  ...child,
                  timeline: { ...child.timeline, destWindowOpen: e.target.value },
                }))
              }
            />
          </div>
          <div className="scp-field">
            <label htmlFor={`${idPrefix}-tl-deadline`}>Destination Document Deadline</label>
            <input
              id={`${idPrefix}-tl-deadline`}
              type="date"
              value={activeChild.timeline.destDeadline}
              onChange={(e) =>
                updateActiveChild((child) => ({
                  ...child,
                  timeline: { ...child.timeline, destDeadline: e.target.value },
                }))
              }
            />
          </div>
          <div className="scp-field">
            <label htmlFor={`${idPrefix}-tl-board`}>Board Registration / LOC Cut-Off (IX–XII)</label>
            <input
              id={`${idPrefix}-tl-board`}
              type="date"
              value={activeChild.timeline.boardRegCutoff}
              onChange={(e) =>
                updateActiveChild((child) => ({
                  ...child,
                  timeline: { ...child.timeline, boardRegCutoff: e.target.value },
                }))
              }
            />
          </div>
        </div>

        {evaluation.timelineReview.warnings.length > 0 && (
          <div className="scp-rule-list">
            {evaluation.timelineReview.warnings.map((w) => (
              <div key={w.id} className="scp-rule-item">
                <div className="scp-rule-header">
                  <span className={`scp-severity scp-severity-${w.severity}`}>{w.severity}</span>
                  <RuleLayerBadge layer={w.ruleLayer} label={tr(`ruleLayer.${w.ruleLayer}`)} />
                </div>
                <p style={{ margin: '0.2rem 0' }}>{w.message}</p>
                <p className="scp-muted" style={{ marginBottom: 0 }}>{w.action}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Section 6: Direct Confirmation Flags */}
      <section className="scp-card" aria-labelledby="scp-flags-heading">
        <h2 id="scp-flags-heading">{tr('section.flags')}</h2>
        <p className="scp-muted">
          Questions to confirm in writing directly with the receiving institution, DEO/BEO, or examination board before withdrawing from the origin school.
        </p>
        <div className="scp-rule-list">
          {evaluation.confirmationFlags.map((flag) => (
            <div key={flag.id} className="scp-rule-item">
              <div className="scp-rule-header">
                <span className={`scp-severity scp-severity-${flag.severity}`}>{flag.severity}</span>
                <RuleLayerBadge layer={flag.ruleLayer} label={tr(`ruleLayer.${flag.ruleLayer}`)} />
                <span style={{ fontSize: '0.8rem', opacity: 0.8 }}>{flag.reason}</span>
              </div>
              <p style={{ margin: '0.15rem 0', fontWeight: 600 }}>{flag.title}</p>
              <p className="scp-muted" style={{ marginBottom: 0 }}>Ask: {flag.question}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Section 7: Per-Child Checklist & Notes */}
      <section className="scp-card" aria-labelledby="scp-checklist-heading">
        <h2 id="scp-checklist-heading">
          <CheckSquare size={18} aria-hidden="true" style={{ verticalAlign: '-3px', marginRight: 6 }} />
          {tr('section.checklist')} — {activeChild.alias}
        </h2>
        <div
          className="scp-progress-track"
          role="progressbar"
          aria-label="Checklist completion"
          aria-valuenow={evaluation.checklistProgress.percent}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className="scp-progress-fill"
            style={{ width: `${evaluation.checklistProgress.percent}%` }}
          />
        </div>
        <p className="scp-muted">
          {evaluation.checklistProgress.done} of {evaluation.checklistProgress.total} steps completed ({evaluation.checklistProgress.percent}%)
        </p>

        <ul className="scp-checklist">
          {CHECKLIST_TEMPLATES.map((item) => {
            const checkId = `${idPrefix}-chk-${item.id}`;
            return (
              <li key={item.id} className="scp-check-item">
                <input
                  id={checkId}
                  type="checkbox"
                  checked={Boolean(activeChild.checklist[item.id])}
                  onChange={(e) =>
                    updateActiveChild((child) => ({
                      ...child,
                      checklist: { ...child.checklist, [item.id]: e.target.checked },
                    }))
                  }
                />
                <label htmlFor={checkId} style={{ cursor: 'pointer', flex: 1 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                    <RuleLayerBadge layer={item.ruleLayer} label={tr(`ruleLayer.${item.ruleLayer}`)} />
                    <strong>{item.category}:</strong>
                    <span>{item.label}</span>
                  </span>
                </label>
              </li>
            );
          })}
        </ul>

        <div className="scp-field" style={{ marginTop: '1rem' }}>
          <label htmlFor={`${idPrefix}-notes`}>Private Local Notes (no Aadhaar, OTP, phone, email, or student IDs)</label>
          <textarea
            id={`${idPrefix}-notes`}
            maxLength={400}
            value={activeChild.notes}
            onChange={(e) =>
              updateActiveChild((child) => ({ ...child, notes: e.target.value }))
            }
          />
        </div>
      </section>

      {/* Local-Only Draft Controls & Printable Preview */}
      <section className="scp-card scp-no-print" aria-labelledby="scp-draft-heading">
        <h2 id="scp-draft-heading">{tr('draft.heading')}</h2>
        <label className="scp-checkbox-inline" htmlFor="scp-local-consent">
          <input
            id="scp-local-consent"
            type="checkbox"
            checked={plannerState.consentGranted}
            onChange={(e) => handleConsentToggle(e.target.checked)}
          />
          <span>{tr('draft.consentLabel')}</span>
        </label>

        <div className="scp-row" style={{ marginTop: '0.85rem' }}>
          <button
            type="button"
            className="scp-btn scp-btn-primary"
            disabled={!plannerState.consentGranted || livePrivacyIssues.length > 0}
            onClick={handleSaveLocally}
          >
            {tr('draft.save')}
          </button>
          <button type="button" className="scp-btn" onClick={handlePrint}>
            <Printer size={16} aria-hidden="true" />
            <span>{tr('draft.print')}</span>
          </button>
          <button
            type="button"
            className="scp-btn"
            disabled={livePrivacyIssues.length > 0}
            onClick={handleExportJson}
          >
            <Download size={16} aria-hidden="true" />
            <span>{tr('draft.export')}</span>
          </button>
          <button type="button" className="scp-btn" onClick={handleResetActiveChild}>
            {tr('draft.clearChild')}
          </button>
          <button type="button" className="scp-btn scp-btn-danger" onClick={handlePurgeAll}>
            <Trash2 size={16} aria-hidden="true" />
            <span>{tr('draft.purgeAll')}</span>
          </button>
        </div>

        <div aria-live="polite" className="scp-status-message">
          {errorMessage && (
            <span style={{ color: '#b91c1c' }} role="alert">{errorMessage}</span>
          )}
          {!errorMessage && statusMessage && (
            <span style={{ color: '#0f766e' }}>{statusMessage}</span>
          )}
        </div>

        {plannerState.updatedAt && (
          <p className="scp-muted" style={{ marginTop: '0.5rem', marginBottom: 0 }}>
            Last saved locally: {plannerState.updatedAt}
          </p>
        )}
      </section>

      {/* Printable Preview (Active Child Only) */}
      <section className="scp-card" aria-labelledby="scp-print-heading">
        <div className="scp-row" style={{ justifyContent: 'space-between' }}>
          <div>
            <h2 id="scp-print-heading">
              {tr('print.heading')} — {activeChild.alias}
            </h2>
            <p className="scp-muted" style={{ marginBottom: 0 }}>
              {tr('print.activeOnlyNote')}
            </p>
          </div>
          <button
            type="button"
            className="scp-btn scp-no-print"
            onClick={() => setShowPrintPreview((prev) => !prev)}
          >
            {showPrintPreview ? 'Hide print preview' : 'Show print preview'}
          </button>
        </div>
        {showPrintPreview && (
          <pre className="scp-print-sheet">{printableText}</pre>
        )}
      </section>

      {/* Related existing tools */}
      <section className="scp-card scp-no-print" aria-labelledby="scp-related-heading">
        <h2 id="scp-related-heading">{tr('links.relatedTitle')}</h2>
        <div className="scp-row">
          <Link to="/school-transfer-guide" className="scp-btn">
            {tr('links.equivalenceGuide')}
          </Link>
          <Link to="/school-transfer-certificate-follow-up" className="scp-btn">
            {tr('links.tcFollowUp')}
          </Link>
        </div>
      </section>
    </main>
  );
}
