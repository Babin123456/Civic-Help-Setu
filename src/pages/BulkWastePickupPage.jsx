import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  ExternalLink,
  PlusCircle,
  Printer,
  RotateCcw,
  Save,
  ShieldAlert,
  Truck,
} from 'lucide-react';
import {
  BULK_ITEM_CATEGORIES,
  FOOTPATH_AND_EMERGENCY_WARNING,
  LOCALITY_BULK_WASTE_CONFIGS,
  STATUTORY_BASELINE,
} from '../data/bulkWasteLocalities.js';
import {
  ALLOWED_BOOKING_TRANSITIONS,
  BOOKING_STATUSES,
  ITEM_RULE_STATUS,
  SERVICE_AVAILABILITY,
  buildBulkWasteChecklist,
  buildMissedPickupFollowUpText,
  clearBulkWasteState,
  computeChecklistSummary,
  createBookingRecord,
  formatPrintableChecklistText,
  loadBulkWasteState,
  resolveLocalityGuide,
  saveBulkWasteState,
  transitionBookingStatus,
  validateCustomLocalityConfig,
} from '../services/bulkWastePickupService.js';
import './BulkWastePickupPage.css';

const ITEM_STATUS_LABELS = Object.freeze({
  [ITEM_RULE_STATUS.ACCEPTED]: 'Accepted (Verified)',
  [ITEM_RULE_STATUS.RESTRICTED]: 'Restricted / Conditional',
  [ITEM_RULE_STATUS.EXCLUDED]: 'Excluded',
  [ITEM_RULE_STATUS.UNCONFIRMED]: 'Unconfirmed',
});

const BOOKING_STATUS_LABELS = Object.freeze({
  [BOOKING_STATUSES.DRAFT]: 'Draft',
  [BOOKING_STATUSES.BOOKED]: 'Booked',
  [BOOKING_STATUSES.COLLECTED]: 'Collected',
  [BOOKING_STATUSES.MISSED]: 'Missed Pickup',
  [BOOKING_STATUSES.FOLLOW_UP_FILED]: 'Follow-Up Filed',
  [BOOKING_STATUSES.RESCHEDULED]: 'Rescheduled',
  [BOOKING_STATUSES.ESCALATED]: 'Escalated',
  [BOOKING_STATUSES.CLOSED]: 'Closed',
});

function availabilityBadgeClass(status) {
  if (status === SERVICE_AVAILABILITY.AVAILABLE) return 'bw-badge bw-badge--verified';
  if (status === SERVICE_AVAILABILITY.UNAVAILABLE) return 'bw-badge bw-badge--unavailable';
  return 'bw-badge bw-badge--unconfirmed';
}

function availabilityLabel(status) {
  if (status === SERVICE_AVAILABILITY.AVAILABLE) return 'Verified Local Rules';
  if (status === SERVICE_AVAILABILITY.UNAVAILABLE) return 'Service Unavailable / Unconfirmed';
  return 'Unconfirmed — Verify Locally';
}

export default function BulkWastePickupPage({
  initialLocalities = LOCALITY_BULK_WASTE_CONFIGS,
  storage,
  todayIso,
  onPrint,
} = {}) {
  const effectiveToday = todayIso || new Date().toISOString().slice(0, 10);
  const initialSaved = useMemo(() => loadBulkWasteState(storage), [storage]);

  const [customLocalities, setCustomLocalities] = useState(
    () => initialSaved.state.customLocalities || []
  );
  const allLocalities = useMemo(
    () => [...initialLocalities, ...customLocalities],
    [initialLocalities, customLocalities]
  );

  const [selectedLocalityId, setSelectedLocalityId] = useState(() => {
    const savedId = initialSaved.state.selectedLocalityId;
    return allLocalities.some((l) => l.id === savedId)
      ? savedId
      : allLocalities[0]?.id || '';
  });

  const [checkedMap, setCheckedMap] = useState(() => initialSaved.state.checkedMap || {});
  const [bookings, setBookings] = useState(() => initialSaved.state.bookings || []);
  const [persistenceNotice, setPersistenceNotice] = useState(() =>
    initialSaved.error
      ? initialSaved.error
      : initialSaved.state.savedAt
        ? `Loaded saved checklist from this browser (${initialSaved.state.savedAt.slice(0, 10)}).`
        : ''
  );
  const [printablePreview, setPrintablePreview] = useState('');

  // Custom locality configuration form state
  const [showConfigForm, setShowConfigForm] = useState(false);
  const [configErrors, setConfigErrors] = useState([]);
  const [configDraft, setConfigDraft] = useState({
    localityName: '',
    state: '',
    authorityName: '',
    serviceStatus: SERVICE_AVAILABILITY.UNCONFIRMED,
    sourceUrl: '',
    sourceName: '',
    lastVerified: effectiveToday,
    bookingChannel: '',
    bookingDetails: '',
    chargesSummary: '',
    stagingWindow: '',
    preparation: '',
    missedInstructions: '',
  });
  const [configItemStatuses, setConfigItemStatuses] = useState(() =>
    Object.fromEntries(BULK_ITEM_CATEGORIES.map((c) => [c.id, ITEM_RULE_STATUS.UNCONFIRMED]))
  );

  // Booking tracker form state
  const [bookingForm, setBookingForm] = useState({
    bookingReference: '',
    scheduledDate: effectiveToday,
    channel: '',
    itemCategories: [],
    notes: '',
    safetyAcknowledged: false,
  });
  const [bookingErrors, setBookingErrors] = useState([]);
  const [bookingStatusMessage, setBookingStatusMessage] = useState('');

  // Active missed/follow-up input state per booking id
  const [transitionInputs, setTransitionInputs] = useState({});
  const [transitionError, setTransitionError] = useState('');

  const activeConfig = useMemo(
    () => allLocalities.find((loc) => loc.id === selectedLocalityId) || allLocalities[0] || null,
    [allLocalities, selectedLocalityId]
  );

  const guide = useMemo(
    () => resolveLocalityGuide(activeConfig, new Date(`${effectiveToday}T00:00:00Z`)),
    [activeConfig, effectiveToday]
  );

  const checklist = useMemo(
    () => buildBulkWasteChecklist(guide, checkedMap),
    [guide, checkedMap]
  );
  const checklistSummary = useMemo(
    () => computeChecklistSummary(checklist),
    [checklist]
  );

  const handleToggleChecklistItem = (itemId) => {
    setCheckedMap((prev) => ({ ...prev, [itemId]: !prev[itemId] }));
    setPersistenceNotice('');
  };

  const handleSaveChecklist = () => {
    const result = saveBulkWasteState(
      {
        selectedLocalityId: guide.id,
        customLocalities,
        checkedMap,
        bookings,
      },
      storage
    );
    if (result.ok) {
      setPersistenceNotice('Checklist and booking tracker saved locally in this browser (no personal data stored).');
    } else {
      setPersistenceNotice(result.error);
    }
  };

  const handleClearSaved = () => {
    const res = clearBulkWasteState(storage);
    setCheckedMap({});
    setBookings([]);
    setCustomLocalities([]);
    setSelectedLocalityId(initialLocalities[0]?.id || '');
    setPrintablePreview('');
    setPersistenceNotice(
      res.ok ? 'Cleared saved bulk waste checklist and booking tracker from this browser.' : res.error
    );
  };

  const handlePrintChecklist = () => {
    const summaryText = formatPrintableChecklistText({ localityGuide: guide, checklist, bookings });
    setPrintablePreview(summaryText);
    const printer = onPrint || (typeof window !== 'undefined' && typeof window.print === 'function' ? () => window.print() : null);
    if (printer) {
      try {
        printer();
        setPersistenceNotice('Print dialog opened for your booking checklist.');
      } catch {
        setPersistenceNotice('Print dialog could not be opened. Use the plain-text summary below to copy or save.');
      }
    } else {
      setPersistenceNotice('Printing is unavailable in this environment. Use the plain-text summary below.');
    }
  };

  const handleCopyChecklistText = async () => {
    const summaryText = formatPrintableChecklistText({ localityGuide: guide, checklist, bookings });
    setPrintablePreview(summaryText);
    try {
      if (typeof navigator !== 'undefined' && navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(summaryText);
        setPersistenceNotice('Checklist summary copied to clipboard.');
        return;
      }
    } catch {
      // Fallback to visible textarea below
    }
    setPersistenceNotice('Plain-text checklist summary prepared below for copying.');
  };

  const handleSaveCustomLocality = (event) => {
    event.preventDefault();
    setConfigErrors([]);
    const itemStatuses = Object.fromEntries(
      Object.entries(configItemStatuses).map(([catId, status]) => [
        catId,
        { status, ruleText: `Configured locally as: ${ITEM_STATUS_LABELS[status]}` },
      ])
    );
    const validation = validateCustomLocalityConfig(
      { ...configDraft, itemStatuses },
      effectiveToday
    );
    if (!validation.ok) {
      setConfigErrors(validation.errors);
      return;
    }
    setCustomLocalities((prev) => {
      const filtered = prev.filter((item) => item.id !== validation.config.id);
      return [...filtered, validation.config];
    });
    setSelectedLocalityId(validation.config.id);
    setShowConfigForm(false);
    setPersistenceNotice(`Added locality configuration for ${validation.config.localityName}.`);
  };

  const handleToggleBookingCategory = (catId) => {
    setBookingForm((prev) => {
      const exists = prev.itemCategories.includes(catId);
      return {
        ...prev,
        itemCategories: exists
          ? prev.itemCategories.filter((id) => id !== catId)
          : [...prev.itemCategories, catId],
      };
    });
  };

  const handleCreateBooking = (event) => {
    event.preventDefault();
    setBookingErrors([]);
    setBookingStatusMessage('');
    const result = createBookingRecord(
      {
        ...bookingForm,
        localityId: guide.id,
        localityName: guide.localityName,
        channel:
          bookingForm.channel ||
          guide.bookingMethods[0]?.channel ||
          'Municipal Office / Official Portal',
      },
      { todayIso: effectiveToday }
    );
    if (!result.ok) {
      setBookingErrors(result.errors);
      return;
    }
    setBookings((prev) => [result.booking, ...prev]);
    setBookingForm((prev) => ({
      ...prev,
      bookingReference: '',
      notes: '',
      itemCategories: [],
      safetyAcknowledged: false,
    }));
    setBookingStatusMessage(
      `Recorded booking reference ${result.booking.bookingReference} for ${result.booking.scheduledDate}. Save locally if you want to keep it across reloads.`
    );
  };

  const updateTransitionField = (bookingId, field, value) => {
    setTransitionInputs((prev) => ({
      ...prev,
      [bookingId]: { ...(prev[bookingId] || {}), [field]: value },
    }));
  };

  const handleTransition = (booking, nextStatus) => {
    setTransitionError('');
    const fields = transitionInputs[booking.id] || {};
    const result = transitionBookingStatus(booking, nextStatus, {
      note: fields.note || '',
      missedReason: fields.missedReason || '',
      followUpReference: fields.followUpReference || '',
      rescheduledDate: fields.rescheduledDate || '',
    });
    if (!result.ok) {
      setTransitionError(result.errors.join(' '));
      return;
    }
    setBookings((prev) => prev.map((b) => (b.id === booking.id ? result.booking : b)));
    setBookingStatusMessage(
      `Booking ${booking.bookingReference} moved to "${BOOKING_STATUS_LABELS[nextStatus]}".`
    );
  };

  return (
    <div className="section bw-page">
      <div className="container bw-container">
        <header className="bw-header">
          <div className="no-print" style={{ marginBottom: '0.75rem' }}>
            <Link to="/services" className="btn btn-secondary bw-btn">
              Back to Services
            </Link>
          </div>
          <h1>Municipal Bulk Waste Pickup Booking &amp; Missed-Collection Follow-Up</h1>
          <p className="bw-subtitle">
            Locality-configurable guide for requesting bulky household waste collection through
            authorised municipal services. Rules, accepted items, and user fees are shown only when
            verified from official local notices and are never guessed.
          </p>
        </header>

        {/* Prominent Footpath & Emergency Access Safety Warning */}
        <section
          className="bw-safety-banner"
          aria-labelledby="bw-safety-heading"
          role="region"
        >
          <h2 id="bw-safety-heading" className="bw-safety-title">
            <ShieldAlert size={20} aria-hidden="true" />
            <span>{FOOTPATH_AND_EMERGENCY_WARNING.title}</span>
          </h2>
          <p style={{ margin: '0 0 0.5rem' }}>{FOOTPATH_AND_EMERGENCY_WARNING.summary}</p>
          <ul style={{ margin: 0, paddingLeft: '1.25rem' }}>
            {FOOTPATH_AND_EMERGENCY_WARNING.guidance.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </section>

        {/* Locality Selector & Configuration */}
        <section className="bw-card" aria-labelledby="bw-locality-heading">
          <h2 id="bw-locality-heading">
            <Truck size={20} aria-hidden="true" />
            <span>1. Select or Configure Your Locality</span>
          </h2>

          <div className="bw-field">
            <label htmlFor="bw-locality-select">Municipal locality / ULB profile</label>
            <select
              id="bw-locality-select"
              value={guide.id}
              onChange={(e) => setSelectedLocalityId(e.target.value)}
            >
              {allLocalities.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.localityName} ({loc.serviceStatus === SERVICE_AVAILABILITY.AVAILABLE ? 'Verified Rules' : 'Unconfirmed'})
                </option>
              ))}
            </select>
          </div>

          <div className="bw-badge-row">
            <span className={availabilityBadgeClass(guide.serviceStatus)}>
              {availabilityLabel(guide.serviceStatus)}
            </span>
            {guide.isTemplate && (
              <span className="bw-badge bw-badge--unconfirmed">
                Illustrative Template — Replace with Your ULB Circular
              </span>
            )}
            <span className="bw-badge bw-badge--unconfirmed">
              Freshness: {guide.freshness.state}
              {guide.lastVerified ? ` (${guide.lastVerified})` : ''}
            </span>
          </div>

          <p style={{ margin: '0.4rem 0' }}>
            <strong>Responsible authority:</strong> {guide.authorityName}
          </p>
          {guide.sourceUrl ? (
            <p style={{ margin: '0.4rem 0' }}>
              <strong>Official reference:</strong>{' '}
              <a href={guide.sourceUrl} target="_blank" rel="noopener noreferrer">
                {guide.sourceName || guide.sourceUrl} <ExternalLink size={14} aria-hidden="true" />
              </a>
            </p>
          ) : (
            <p style={{ margin: '0.4rem 0' }}>
              <strong>Official reference:</strong> Unconfirmed — no verified municipal circular URL recorded.
            </p>
          )}

          {guide.unconfirmedNotice && (
            <div className="bw-unconfirmed-banner" role="status">
              <p style={{ margin: 0, fontWeight: 700 }}>
                <AlertTriangle size={16} aria-hidden="true" /> Unconfirmed / Unavailable Local Service
              </p>
              <p style={{ margin: '0.35rem 0 0' }}>{guide.unconfirmedNotice}</p>
            </div>
          )}

          <div className="bw-actions no-print">
            <button
              type="button"
              className="btn btn-secondary bw-btn"
              aria-expanded={showConfigForm}
              onClick={() => setShowConfigForm((v) => !v)}
            >
              <PlusCircle size={16} aria-hidden="true" />
              <span>{showConfigForm ? 'Hide Locality Rule Configurator' : 'Configure Verified Locality Rules'}</span>
            </button>
          </div>

          {showConfigForm && (
            <form onSubmit={handleSaveCustomLocality} noValidate style={{ marginTop: '1rem' }}>
              <h3>Add or Update Locality Configuration</h3>
              <p className="bw-subtitle" style={{ marginBottom: '0.75rem' }}>
                To mark rules as verified/available, supply an official <code>.gov.in</code> or{' '}
                <code>.nic.in</code> circular URL and verification date. Blank fees remain marked as
                unconfirmed. Never enter personal phone numbers, emails, or ID numbers.
              </p>

              {configErrors.length > 0 && (
                <ul className="bw-error-list" role="alert">
                  {configErrors.map((err) => (
                    <li key={err}>{err}</li>
                  ))}
                </ul>
              )}

              <div className="bw-grid">
                <div className="bw-field">
                  <label htmlFor="cfg-locality-name">Locality / Municipal Ward Name</label>
                  <input
                    id="cfg-locality-name"
                    value={configDraft.localityName}
                    onChange={(e) => setConfigDraft({ ...configDraft, localityName: e.target.value })}
                    placeholder="e.g., Pune PMC — Aundh Ward"
                  />
                </div>
                <div className="bw-field">
                  <label htmlFor="cfg-authority-name">Municipal Authority</label>
                  <input
                    id="cfg-authority-name"
                    value={configDraft.authorityName}
                    onChange={(e) => setConfigDraft({ ...configDraft, authorityName: e.target.value })}
                    placeholder="e.g., Pune Municipal Corporation SWM Dept"
                  />
                </div>
                <div className="bw-field">
                  <label htmlFor="cfg-service-status">Service Availability Status</label>
                  <select
                    id="cfg-service-status"
                    value={configDraft.serviceStatus}
                    onChange={(e) => setConfigDraft({ ...configDraft, serviceStatus: e.target.value })}
                  >
                    <option value={SERVICE_AVAILABILITY.AVAILABLE}>Available (Verified Official Rules)</option>
                    <option value={SERVICE_AVAILABILITY.UNCONFIRMED}>Unconfirmed</option>
                    <option value={SERVICE_AVAILABILITY.UNAVAILABLE}>Unavailable</option>
                  </select>
                </div>
                <div className="bw-field">
                  <label htmlFor="cfg-source-url">Official Circular URL (.gov.in / .nic.in)</label>
                  <input
                    id="cfg-source-url"
                    type="url"
                    value={configDraft.sourceUrl}
                    onChange={(e) => setConfigDraft({ ...configDraft, sourceUrl: e.target.value })}
                    placeholder="https://example.gov.in/bulk-waste"
                  />
                </div>
                <div className="bw-field">
                  <label htmlFor="cfg-last-verified">Verification Date</label>
                  <input
                    id="cfg-last-verified"
                    type="date"
                    value={configDraft.lastVerified}
                    onChange={(e) => setConfigDraft({ ...configDraft, lastVerified: e.target.value })}
                  />
                </div>
                <div className="bw-field">
                  <label htmlFor="cfg-booking-channel">Official Booking Channel</label>
                  <input
                    id="cfg-booking-channel"
                    value={configDraft.bookingChannel}
                    onChange={(e) => setConfigDraft({ ...configDraft, bookingChannel: e.target.value })}
                    placeholder="e.g., Official ULB Portal / Ward Counter"
                  />
                </div>
              </div>

              <div className="bw-field">
                <label htmlFor="cfg-charges">Published Charges (leave blank if unconfirmed)</label>
                <input
                  id="cfg-charges"
                  value={configDraft.chargesSummary}
                  onChange={(e) => setConfigDraft({ ...configDraft, chargesSummary: e.target.value })}
                  placeholder="Exact fee from municipal notice, or leave blank"
                />
              </div>
              <div className="bw-field">
                <label htmlFor="cfg-staging">Collection &amp; Staging Instructions</label>
                <textarea
                  id="cfg-staging"
                  rows={2}
                  value={configDraft.stagingWindow}
                  onChange={(e) => setConfigDraft({ ...configDraft, stagingWindow: e.target.value })}
                  placeholder="Placement window and bundling rules from official notice"
                />
              </div>

              <fieldset style={{ border: '1px solid var(--border-light, #334155)', borderRadius: '0.5rem', padding: '0.85rem', marginBottom: '0.85rem' }}>
                <legend style={{ fontWeight: 700, padding: '0 0.4rem' }}>Item Category Rules for This Locality</legend>
                <div className="bw-grid">
                  {BULK_ITEM_CATEGORIES.map((cat) => (
                    <div className="bw-field" key={cat.id} style={{ marginBottom: 0 }}>
                      <label htmlFor={`cfg-item-${cat.id}`}>{cat.label}</label>
                      <select
                        id={`cfg-item-${cat.id}`}
                        value={configItemStatuses[cat.id]}
                        onChange={(e) =>
                          setConfigItemStatuses((prev) => ({ ...prev, [cat.id]: e.target.value }))
                        }
                      >
                        <option value={ITEM_RULE_STATUS.UNCONFIRMED}>Unconfirmed</option>
                        <option value={ITEM_RULE_STATUS.ACCEPTED}>Accepted</option>
                        <option value={ITEM_RULE_STATUS.RESTRICTED}>Restricted / Conditional</option>
                        <option value={ITEM_RULE_STATUS.EXCLUDED}>Excluded</option>
                      </select>
                    </div>
                  ))}
                </div>
              </fieldset>

              <button type="submit" className="btn bw-btn">
                Save Locality Configuration
              </button>
            </form>
          )}
        </section>

        {/* Accepted Items Based on Verified Local Rules */}
        <section className="bw-card" aria-labelledby="bw-items-heading">
          <h2 id="bw-items-heading">2. Accepted Items (Verified Local Rules)</h2>
          <p className="bw-subtitle" style={{ marginBottom: '0.85rem' }}>
            Items are marked accepted, restricted, or excluded only when backed by verified local
            rules. Unverified categories default to <strong>Unconfirmed</strong>.
          </p>
          <div className="bw-grid">
            {guide.itemEvaluations.map((ev) => {
              const cat = BULK_ITEM_CATEGORIES.find((c) => c.id === ev.categoryId);
              const badgeCls =
                ev.status === ITEM_RULE_STATUS.ACCEPTED
                  ? 'bw-badge bw-badge--verified'
                  : ev.status === ITEM_RULE_STATUS.EXCLUDED
                    ? 'bw-badge bw-badge--unavailable'
                    : 'bw-badge bw-badge--unconfirmed';
              return (
                <article key={ev.categoryId} className="bw-item-card">
                  <h3>{cat?.label || ev.categoryId}</h3>
                  <p style={{ margin: '0 0 0.45rem', fontSize: '0.85rem', color: 'var(--text-secondary, #94a3b8)' }}>
                    Examples: {cat?.examples}
                  </p>
                  <div className="bw-badge-row">
                    <span className={badgeCls}>{ITEM_STATUS_LABELS[ev.status]}</span>
                  </div>
                  <p style={{ margin: '0.35rem 0', fontSize: '0.92rem' }}>{ev.ruleText}</p>
                  {ev.conditions && (
                    <p style={{ margin: '0.35rem 0 0', fontSize: '0.85rem', color: 'var(--text-secondary, #94a3b8)' }}>
                      Note: {ev.conditions}
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        </section>

        {/* Official Booking Methods, Published Charges & Collection Instructions */}
        <section className="bw-card" aria-labelledby="bw-booking-info-heading">
          <h2 id="bw-booking-info-heading">3. Official Booking Methods, Published Charges &amp; Instructions</h2>

          <div className="bw-grid">
            <div className="bw-item-card">
              <h3>Official Booking Channels</h3>
              {guide.bookingMethods.length > 0 ? (
                <ul style={{ margin: 0, paddingLeft: '1.2rem' }}>
                  {guide.bookingMethods.map((method) => (
                    <li key={method.channel} style={{ marginBottom: '0.5rem' }}>
                      <strong>{method.channel}:</strong> {method.details}{' '}
                      {method.url && (
                        <a href={method.url} target="_blank" rel="noopener noreferrer">
                          Official link
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p style={{ margin: 0 }}>
                  <strong>Unconfirmed:</strong> Official booking channels for this locality are not
                  verified. Contact your municipal ward sanitation office directly.
                </p>
              )}
            </div>

            <div className="bw-item-card">
              <h3>Published Charges</h3>
              <p style={{ margin: 0 }}>
                <span className={guide.chargesConfirmed ? 'bw-badge bw-badge--verified' : 'bw-badge bw-badge--unconfirmed'}>
                  {guide.chargesConfirmed ? 'Published Tariff Verified' : 'Charges Unconfirmed'}
                </span>
              </p>
              <p style={{ margin: '0.5rem 0 0' }}>{guide.chargesSummary}</p>
            </div>
          </div>

          <div className="bw-item-card" style={{ marginTop: '0.9rem' }}>
            <h3>Collection &amp; Preparation Instructions</h3>
            {guide.collectionInstructions ? (
              <ul style={{ margin: 0, paddingLeft: '1.2rem' }}>
                <li>
                  <strong>Staging window:</strong> {guide.collectionInstructions.stagingWindow}
                </li>
                <li>
                  <strong>Preparation:</strong> {guide.collectionInstructions.preparation}
                </li>
                <li>
                  <strong>Prohibited placement:</strong> {guide.collectionInstructions.prohibitedPlacement}
                </li>
              </ul>
            ) : (
              <p style={{ margin: 0 }}>
                <strong>Unconfirmed:</strong> Local staging hours and vehicle access requirements are
                not verified. Keep items inside private premises until your municipality confirms a
                slot.
              </p>
            )}
          </div>

          <details style={{ marginTop: '0.9rem' }}>
            <summary style={{ cursor: 'pointer', fontWeight: 600 }}>
              National Statutory Baseline ({STATUTORY_BASELINE.title})
            </summary>
            <ul style={{ marginTop: '0.5rem', paddingLeft: '1.25rem' }}>
              {STATUTORY_BASELINE.rules.map((rule) => (
                <li key={rule}>{rule}</li>
              ))}
            </ul>
            <p style={{ margin: '0.4rem 0 0', fontSize: '0.88rem' }}>
              Source:{' '}
              <a href={STATUTORY_BASELINE.sourceUrl} target="_blank" rel="noopener noreferrer">
                {STATUTORY_BASELINE.authority}
              </a>{' '}
              (Last verified: {STATUTORY_BASELINE.lastVerified})
            </p>
          </details>
        </section>

        {/* Saveable & Printable Booking Checklist */}
        <section className="bw-card" aria-labelledby="bw-checklist-heading">
          <h2 id="bw-checklist-heading">
            <ClipboardCheck size={20} aria-hidden="true" />
            <span>4. Booking &amp; Safety Checklist (Save or Print)</span>
          </h2>
          <p role="status" aria-live="polite" style={{ margin: '0 0 0.5rem', fontWeight: 600 }}>
            Checklist progress: {checklistSummary.completed} of {checklistSummary.total} completed (
            {checklistSummary.mandatoryRemaining} required remaining).
          </p>
          <p className="bw-print-only">
            Printed on {effectiveToday} — Locality: {guide.localityName}
          </p>

          <ul className="bw-checklist">
            {checklist.map((item) => (
              <li key={item.id} className="bw-checklist-item">
                <label className="bw-checklist-label">
                  <input
                    type="checkbox"
                    checked={item.checked}
                    onChange={() => handleToggleChecklistItem(item.id)}
                  />
                  <span>
                    {item.label}{' '}
                    {item.mandatory && <strong>(Required)</strong>}
                  </span>
                </label>
              </li>
            ))}
          </ul>

          <div className="bw-actions no-print">
            <button type="button" className="btn bw-btn" onClick={handleSaveChecklist}>
              <Save size={16} aria-hidden="true" />
              <span>Save Checklist</span>
            </button>
            <button type="button" className="btn btn-secondary bw-btn" onClick={handlePrintChecklist}>
              <Printer size={16} aria-hidden="true" />
              <span>Print Checklist</span>
            </button>
            <button type="button" className="btn btn-secondary bw-btn" onClick={handleCopyChecklistText}>
              <Copy size={16} aria-hidden="true" />
              <span>Copy Text Summary</span>
            </button>
            <button type="button" className="btn btn-secondary bw-btn" onClick={handleClearSaved}>
              <RotateCcw size={16} aria-hidden="true" />
              <span>Clear Saved Data</span>
            </button>
          </div>

          <div aria-live="polite">
            {persistenceNotice && (
              <p className="bw-status-note" role="status">
                {persistenceNotice}
              </p>
            )}
          </div>

          {printablePreview && (
            <div className="bw-field no-print" style={{ marginTop: '0.85rem' }}>
              <label htmlFor="bw-printable-summary">Printable / copyable checklist summary</label>
              <textarea id="bw-printable-summary" readOnly rows={8} value={printablePreview} />
            </div>
          )}
        </section>

        {/* Booking Reference & Missed-Pickup Follow-Up Tracker */}
        <section className="bw-card" aria-labelledby="bw-tracker-heading">
          <h2 id="bw-tracker-heading">
            <CheckCircle2 size={20} aria-hidden="true" />
            <span>5. Booking Reference &amp; Missed-Pickup Follow-Up Tracker</span>
          </h2>
          <p className="bw-subtitle" style={{ marginBottom: '0.85rem' }}>
            Track your municipal booking reference and missed-collection follow-up locally. Do not
            enter personal phone numbers, email addresses, Aadhaar, PAN, or bank details.
          </p>

          <form onSubmit={handleCreateBooking} noValidate className="no-print">
            {bookingErrors.length > 0 && (
              <ul className="bw-error-list" role="alert">
                {bookingErrors.map((err) => (
                  <li key={err}>{err}</li>
                ))}
              </ul>
            )}

            <div className="bw-grid">
              <div className="bw-field">
                <label htmlFor="bw-booking-ref">Official Booking Reference Number</label>
                <input
                  id="bw-booking-ref"
                  value={bookingForm.bookingReference}
                  onChange={(e) => setBookingForm({ ...bookingForm, bookingReference: e.target.value })}
                  placeholder="e.g., MCD-BW-2026-041"
                />
              </div>
              <div className="bw-field">
                <label htmlFor="bw-scheduled-date">Scheduled Pickup Date</label>
                <input
                  id="bw-scheduled-date"
                  type="date"
                  value={bookingForm.scheduledDate}
                  onChange={(e) => setBookingForm({ ...bookingForm, scheduledDate: e.target.value })}
                />
              </div>
              <div className="bw-field">
                <label htmlFor="bw-booking-channel">Booking Method Used</label>
                <input
                  id="bw-booking-channel"
                  value={bookingForm.channel}
                  onChange={(e) => setBookingForm({ ...bookingForm, channel: e.target.value })}
                  placeholder={guide.bookingMethods[0]?.channel || 'e.g., Official ULB Portal / Ward Office'}
                />
              </div>
            </div>

            <fieldset style={{ border: '1px solid var(--border-light, #334155)', borderRadius: '0.5rem', padding: '0.85rem', marginBottom: '0.85rem' }}>
              <legend style={{ fontWeight: 700, padding: '0 0.4rem' }}>Items Included in Booking</legend>
              <div className="bw-checkbox-group">
                {BULK_ITEM_CATEGORIES.map((cat) => (
                  <label
                    key={cat.id}
                    className={`bw-checkbox-chip${bookingForm.itemCategories.includes(cat.id) ? ' is-selected' : ''}`}
                  >
                    <input
                      type="checkbox"
                      aria-label={`Include ${cat.label} in booking`}
                      checked={bookingForm.itemCategories.includes(cat.id)}
                      onChange={() => handleToggleBookingCategory(cat.id)}
                    />
                    <span>{cat.label}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="bw-field">
              <label htmlFor="bw-booking-notes">Staging &amp; Item Notes (no phone or ID numbers)</label>
              <textarea
                id="bw-booking-notes"
                rows={2}
                value={bookingForm.notes}
                onChange={(e) => setBookingForm({ ...bookingForm, notes: e.target.value })}
                placeholder="e.g., 1 wooden sofa kept inside front gate; slot 08:00-11:00."
              />
            </div>

            <div className="bw-checklist-item" style={{ marginBottom: '0.85rem' }}>
              <label className="bw-checklist-label">
                <input
                  type="checkbox"
                  checked={bookingForm.safetyAcknowledged}
                  onChange={(e) =>
                    setBookingForm({ ...bookingForm, safetyAcknowledged: e.target.checked })
                  }
                />
                <span>
                  I confirm items will NOT be left on footpaths, tactile paving, drains, or emergency
                  access routes.
                </span>
              </label>
            </div>

            <button type="submit" className="btn bw-btn">
              Record Booking Reference
            </button>
          </form>

          <div aria-live="polite">
            {bookingStatusMessage && (
              <p className="bw-status-note" role="status">
                {bookingStatusMessage}
              </p>
            )}
          </div>
          {transitionError && (
            <p className="bw-error-list" role="alert">
              {transitionError}
            </p>
          )}

          {bookings.length === 0 ? (
            <p style={{ marginTop: '0.85rem', color: 'var(--text-secondary, #94a3b8)' }}>
              No booking references recorded yet.
            </p>
          ) : (
            <div>
              {bookings.map((booking) => {
                const allowed = ALLOWED_BOOKING_TRANSITIONS[booking.status] || [];
                const inputs = transitionInputs[booking.id] || {};
                const showFollowUpNotice =
                  booking.status === BOOKING_STATUSES.MISSED ||
                  booking.status === BOOKING_STATUSES.FOLLOW_UP_FILED ||
                  booking.status === BOOKING_STATUSES.ESCALATED;

                return (
                  <article key={booking.id} className="bw-booking-card">
                    <div className="bw-badge-row">
                      <strong>Ref: {booking.bookingReference}</strong>
                      <span className="bw-badge bw-badge--verified">
                        {BOOKING_STATUS_LABELS[booking.status] || booking.status}
                      </span>
                    </div>
                    <p style={{ margin: '0.25rem 0' }}>
                      <strong>Locality:</strong> {booking.localityName} | <strong>Scheduled:</strong>{' '}
                      {booking.scheduledDate} | <strong>Channel:</strong> {booking.channel}
                    </p>
                    {booking.followUpReference && (
                      <p style={{ margin: '0.25rem 0' }}>
                        <strong>Follow-Up Reference:</strong> {booking.followUpReference}
                      </p>
                    )}
                    {booking.missedReason && (
                      <p style={{ margin: '0.25rem 0' }}>
                        <strong>Missed-Pickup Note:</strong> {booking.missedReason}
                      </p>
                    )}

                    {allowed.length > 0 && (
                      <div className="no-print" style={{ marginTop: '0.75rem' }}>
                        <div className="bw-grid">
                          {allowed.includes(BOOKING_STATUSES.MISSED) && (
                            <div className="bw-field">
                              <label htmlFor={`miss-${booking.id}`}>Missed-pickup observation</label>
                              <input
                                id={`miss-${booking.id}`}
                                value={inputs.missedReason || ''}
                                onChange={(e) =>
                                  updateTransitionField(booking.id, 'missedReason', e.target.value)
                                }
                                placeholder="e.g., No vehicle arrived during 08:00-12:00 window"
                              />
                            </div>
                          )}
                          {allowed.includes(BOOKING_STATUSES.FOLLOW_UP_FILED) && (
                            <div className="bw-field">
                              <label htmlFor={`fup-${booking.id}`}>Follow-up ticket reference</label>
                              <input
                                id={`fup-${booking.id}`}
                                value={inputs.followUpReference || ''}
                                onChange={(e) =>
                                  updateTransitionField(booking.id, 'followUpReference', e.target.value)
                                }
                                placeholder="e.g., GRV-2026-881"
                              />
                            </div>
                          )}
                          {allowed.includes(BOOKING_STATUSES.RESCHEDULED) && (
                            <div className="bw-field">
                              <label htmlFor={`res-${booking.id}`}>Rescheduled pickup date</label>
                              <input
                                id={`res-${booking.id}`}
                                type="date"
                                value={inputs.rescheduledDate || ''}
                                onChange={(e) =>
                                  updateTransitionField(booking.id, 'rescheduledDate', e.target.value)
                                }
                              />
                            </div>
                          )}
                        </div>

                        <div className="bw-actions">
                          {allowed.includes(BOOKING_STATUSES.COLLECTED) && (
                            <button
                              type="button"
                              className="btn bw-btn"
                              onClick={() => handleTransition(booking, BOOKING_STATUSES.COLLECTED)}
                            >
                              Mark Collected
                            </button>
                          )}
                          {allowed.includes(BOOKING_STATUSES.MISSED) && (
                            <button
                              type="button"
                              className="btn btn-secondary bw-btn"
                              onClick={() => handleTransition(booking, BOOKING_STATUSES.MISSED)}
                            >
                              Report Missed Pickup
                            </button>
                          )}
                          {allowed.includes(BOOKING_STATUSES.FOLLOW_UP_FILED) && (
                            <button
                              type="button"
                              className="btn bw-btn"
                              onClick={() => handleTransition(booking, BOOKING_STATUSES.FOLLOW_UP_FILED)}
                            >
                              Log Follow-Up Ticket
                            </button>
                          )}
                          {allowed.includes(BOOKING_STATUSES.RESCHEDULED) && (
                            <button
                              type="button"
                              className="btn btn-secondary bw-btn"
                              onClick={() => handleTransition(booking, BOOKING_STATUSES.RESCHEDULED)}
                            >
                              Mark Rescheduled
                            </button>
                          )}
                          {allowed.includes(BOOKING_STATUSES.ESCALATED) && (
                            <button
                              type="button"
                              className="btn btn-secondary bw-btn"
                              onClick={() => handleTransition(booking, BOOKING_STATUSES.ESCALATED)}
                            >
                              Escalate Follow-Up
                            </button>
                          )}
                          {allowed.includes(BOOKING_STATUSES.CLOSED) && (
                            <button
                              type="button"
                              className="btn btn-secondary bw-btn"
                              onClick={() => handleTransition(booking, BOOKING_STATUSES.CLOSED)}
                            >
                              Close Record
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {showFollowUpNotice && (
                      <div className="bw-field" style={{ marginTop: '0.85rem' }}>
                        <label htmlFor={`notice-${booking.id}`}>
                          Missed-pickup follow-up summary (copy for municipal grievance portal)
                        </label>
                        <textarea
                          id={`notice-${booking.id}`}
                          readOnly
                          rows={6}
                          value={buildMissedPickupFollowUpText(booking, guide)}
                        />
                      </div>
                    )}

                    {Array.isArray(booking.history) && booking.history.length > 0 && (
                      <ul className="bw-history-list">
                        {booking.history.map((entry, idx) => (
                          <li key={`${entry.at}-${idx}`}>
                            <strong>{BOOKING_STATUS_LABELS[entry.to] || entry.to}</strong> ({entry.at.slice(0, 10)}):{' '}
                            {entry.note}
                          </li>
                        ))}
                      </ul>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
