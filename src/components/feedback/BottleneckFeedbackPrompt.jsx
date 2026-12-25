import { useState, useRef, useEffect } from 'react';
import {
  HelpCircle,
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
  Send,
} from 'lucide-react';
import {
  FEEDBACK_CATEGORIES,
  PLATFORM_FEEDBACK_DISCLAIMER,
  submitBottleneckFeedback,
} from '../../services/bottleneckFeedbackService';

import { useOptionalAuth } from '../../context/AuthContext';
import {
  feedbackRequest,
  encodeFeedbackAttachment,
  checkFeedbackAttachment,
  FEEDBACK_ATTACHMENT_TYPES,
} from '../../services/bottleneckFeedbackApi.js';

const BottleneckFeedbackPrompt = ({
  serviceId,
  serviceName,
  currentStepIndex = null,
  currentStepTitle = null,
  onDismiss = null,
}) => {
  const { isDemoMode, getSessionToken } = useOptionalAuth() || {};
  const localDemo = isDemoMode && import.meta.env.DEV && import.meta.env.VITE_SHARED_FEEDBACK !== 'true';
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState(null);
  const [fileError, setFileError] = useState('');
  const fileInput = useRef(null);
  const receipt = useRef(null);
  const inFlight = useRef(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const [isOpen, setIsOpen] = useState(false);
  const [category, setCategory] = useState(FEEDBACK_CATEGORIES[0].id);
  const [rating, setRating] = useState(3);
  const [notes, setNotes] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');
  const [piiWarning, setPiiWarning] = useState(false);

  const handleNotesChange = (e) => {
    const val = e.target.value;
    setNotes(val);
    // Simple client-side hint if user enters numbers that look like phone or Aadhaar
    const hasSuspectNumbers = /\b\d{10,12}\b/.test(val) || /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(val);
    setPiiWarning(hasSuspectNumbers);
  };

  const handleFilePick = (event) => {
    const chosen = event.target.files?.[0] || null;
    const problem = checkFeedbackAttachment(chosen);
    setFileError(problem);
    setFile(problem ? null : chosen);
    // Clearing the input lets the same file be picked again after it has been fixed.
    if (problem) event.target.value = '';
  };

  const removeFile = () => {
    setFile(null);
    setFileError('');
    if (fileInput.current) fileInput.current.value = '';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (inFlight.current) return;
    inFlight.current = true; setBusy(true); setError('');

    try {
      const payload = {
        serviceId,
        serviceName,
        stepIndex: currentStepIndex,
        stepTitle: currentStepTitle,
        category,
        rating,
        notes,
        ...(file ? { attachment: await encodeFeedbackAttachment(file) } : {}),
      };
      if (localDemo) submitBottleneckFeedback(payload);
      else {
        const fingerprint = JSON.stringify(payload);
        if (receipt.current?.fingerprint !== fingerprint) receipt.current = { fingerprint, key: crypto.randomUUID() };
        await feedbackRequest({ method: 'POST', body: payload, key: receipt.current.key, getToken: getSessionToken });
      }

      setSubmitted(true);
      timer.current = setTimeout(() => {
        setSubmitted(false);
        setIsOpen(false);
        setNotes(''); setFile(null); setFileError(''); receipt.current = null;
        if (onDismiss) onDismiss();
      }, 2500);
    } catch (err) {
      setError(err.message || 'Could not save feedback.');
    } finally { inFlight.current = false; setBusy(false); }
  };

  return (
    <div
      className="bottleneck-feedback-container"
      style={{
        margin: '1.5rem 0',
        borderRadius: '1rem',
        border: '1px solid var(--border-light, rgba(255, 255, 255, 0.1))',
        background: 'var(--glass-bg, rgba(255, 255, 255, 0.03))',
        overflow: 'hidden',
        transition: 'all 0.2s ease',
      }}
    >
      {localDemo && <p role="status" style={{ padding: '0 1rem' }}>Local demonstration: feedback stays on this device and is not sent to maintainers.</p>}
      {/* Non-intrusive Collapsible Trigger */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        style={{
          width: '100%',
          padding: '0.85rem 1.25rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          background: 'transparent',
          border: 'none',
          color: 'var(--text-primary)',
          cursor: 'pointer',
          textAlign: 'left',
          fontSize: '0.9rem',
          fontWeight: '600',
        }}
        aria-expanded={isOpen}
      >
        <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--accent-main)' }}>
          <HelpCircle size={18} />
          {currentStepTitle
            ? `Struggling with "${currentStepTitle}"? Share optional feedback`
            : 'Stuck or confused by this process? Help improve our guide'}
        </span>
        <span style={{ color: 'var(--text-tertiary)' }}>
          {isOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </span>
      </button>

      {isOpen && (
        <div style={{ padding: '0 1.25rem 1.25rem', borderTop: '1px solid var(--border-light, rgba(255, 255, 255, 0.05))' }}>
          {/* Explicit Non-Government Grievance Disclaimer */}
          <div
            style={{
              margin: '1rem 0',
              padding: '0.75rem 1rem',
              borderRadius: '0.65rem',
              background: 'rgba(56, 189, 248, 0.08)',
              border: '1px solid rgba(56, 189, 248, 0.25)',
              display: 'flex',
              gap: '0.65rem',
              alignItems: 'flex-start',
              fontSize: '0.78rem',
              color: 'var(--text-secondary)',
              lineHeight: 1.45,
            }}
          >
            <ShieldCheck size={18} color="var(--accent-main)" style={{ flexShrink: 0, marginTop: '2px' }} />
            <div>
              <strong style={{ color: 'var(--accent-main)' }}>Platform Improvement Only: </strong>
              {PLATFORM_FEEDBACK_DISCLAIMER}
            </div>
          </div>

          {submitted ? (
            <div
              style={{
                padding: '1.5rem',
                textAlign: 'center',
                background: 'rgba(16, 185, 129, 0.1)',
                border: '1px solid #10b981',
                borderRadius: '0.75rem',
                color: '#10b981',
              }}
            >
              <CheckCircle2 size={32} style={{ margin: '0 auto 0.5rem' }} />
              <div style={{ fontWeight: '700', fontSize: '1rem' }}>Thank You for Your Feedback!</div>
              <div style={{ fontSize: '0.825rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                {localDemo ? 'Saved on this device for demonstration only.' : 'Received by the shared moderation queue. Attachments remain private until scanned.'}
              </div>
            </div>
          ) : (
            <form aria-busy={busy} onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {error && (
                <div role="alert"
                  style={{
                    padding: '0.65rem 0.85rem',
                    borderRadius: '0.5rem',
                    background: 'rgba(239, 68, 68, 0.1)',
                    border: '1px solid #ef4444',
                    color: '#ef4444',
                    fontSize: '0.8rem',
                  }}
                >
                  {error}
                </div>
              )}

              {/* Friction Category Selection */}
              <div>
                <label style={{ display: 'block', fontSize: '0.825rem', fontWeight: '600', marginBottom: '0.45rem' }}>
                  What kind of issue or confusion did you experience?
                </label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                  {FEEDBACK_CATEGORIES.map((cat) => {
                    const isSelected = category === cat.id;
                    return (
                      <button
                        type="button"
                        key={cat.id}
                        disabled={busy}
                        aria-pressed={isSelected}
                        onClick={() => setCategory(cat.id)}
                        style={{
                          padding: '0.4rem 0.85rem',
                          borderRadius: '0.5rem',
                          fontSize: '0.8rem',
                          fontWeight: '500',
                          cursor: 'pointer',
                          border: '1px solid',
                          borderColor: isSelected ? 'var(--accent-main)' : 'rgba(255, 255, 255, 0.15)',
                          background: isSelected ? 'rgba(56, 189, 248, 0.2)' : 'rgba(0, 0, 0, 0.2)',
                          color: isSelected ? 'var(--accent-main)' : 'var(--text-secondary)',
                          transition: 'all 0.15s',
                        }}
                      >
                        {cat.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Friction Severity Scale */}
              <div>
                <label htmlFor="bottleneck-friction-level" style={{ display: 'block', fontSize: '0.875rem', fontWeight: '700', marginBottom: '0.5rem' }}>
                  Friction level <span style={{ color: 'var(--accent-main)' }}>{rating} / 5</span>
                  <span style={{ display: 'block', marginTop: '0.2rem', fontSize: '0.78rem', fontWeight: 400, color: 'var(--text-secondary)' }}>Rate how much this step slowed or blocked your progress.</span>
                </label>
                <input
                  id="bottleneck-friction-level"
                  type="range"
                  aria-label="Friction level"
                  aria-valuetext={`${rating} out of 5`}
                  aria-describedby="bottleneck-friction-scale-help"
                  disabled={busy}
                  min="1"
                  max="5"
                  step="1"
                  value={rating}
                  onChange={(e) => setRating(Number(e.target.value))}
                  style={{ width: '100%', cursor: 'pointer' }}
                />
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    gap: '0.35rem 0.75rem',
                    fontSize: '0.72rem',
                    lineHeight: 1.45,
                    color: 'var(--text-tertiary)',
                  }}
                  id="bottleneck-friction-scale-help"
                >
                  <span>1: Minor typo / unclear word</span>
                  <span>3: Confusing requirement</span>
                  <span>5: Broken portal / impossible to proceed</span>
                </div>
              </div>

              {/* Optional Text Notes with PII warning */}
              <div>
                <label htmlFor="bottleneck-feedback-details" style={{ display: 'block', fontSize: '0.875rem', fontWeight: '700', marginBottom: '0.45rem' }}>
                  Optional comment <span style={{ fontWeight: 400, color: 'var(--text-secondary)' }}>— what was missing or unclear?</span>
                </label>
                <textarea
                  id="bottleneck-feedback-details"
                  aria-label="Optional feedback details"
                  aria-describedby="bottleneck-feedback-details-hint"
                  maxLength={1500}
                  disabled={busy}
                  rows={3}
                  value={notes}
                  onChange={handleNotesChange}
                  placeholder="e.g. The document list did not mention whether notary attestation was required on the affidavit..."
                  style={{
                    width: '100%',
                    padding: '0.65rem 0.85rem',
                    borderRadius: '0.5rem',
                    border: '1px solid var(--border-main)',
                    background: 'rgba(0, 0, 0, 0.25)',
                    color: 'var(--text-primary)',
                    fontSize: '0.85rem',
                    resize: 'vertical',
                  }}
                />

                <p id="bottleneck-feedback-details-hint" style={{ margin: '0.35rem 0 0', fontSize: '0.75rem', lineHeight: 1.45, color: 'var(--text-tertiary)' }}>
                  Optional: describe the issue without including personal identifiers. Maximum 1,500 characters.
                </p>
                {piiWarning && (
                  <div
                    style={{
                      marginTop: '0.35rem',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                      color: '#f59e0b',
                      fontSize: '0.75rem',
                    }}
                  >
                    <AlertCircle size={14} />
                    <span>
                      Reminder: Please omit phone numbers, email addresses, or personal application IDs.
                    </span>
                  </div>
                )}
              </div>

              {!localDemo && <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                <label htmlFor="bottleneck-attachment">
                  Optional attachment (PNG, JPEG or PDF, up to 256 KB)
                </label>
                <input id="bottleneck-attachment" ref={fileInput} type="file"
                  accept={FEEDBACK_ATTACHMENT_TYPES.join(',')} disabled={busy}
                  aria-describedby="bottleneck-attachment-help bottleneck-attachment-status"
                  aria-invalid={fileError ? 'true' : undefined}
                  onChange={handleFilePick} />
                <small id="bottleneck-attachment-help">Do not upload personal documents. Files are quarantined; only scanner-approved files can be opened by moderators.</small>
                <div id="bottleneck-attachment-status" aria-live="polite">
                  {fileError && <span role="alert" style={{ color: '#ef4444', fontSize: '0.8rem' }}>{fileError}</span>}
                  {file && (
                    <span style={{ fontSize: '0.8rem' }}>
                      Ready to attach: {file.name} ({Math.ceil(file.size / 1024)} KB){' '}
                      <button type="button" className="btn btn-secondary" onClick={removeFile} disabled={busy}>Remove file</button>
                    </span>
                  )}
                </div>
              </div>}
              {/* Action Buttons */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', alignItems: 'center' }}>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="btn btn-secondary"
                  style={{ padding: '0.45rem 1rem', fontSize: '0.85rem' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="btn btn-primary"
                  style={{
                    padding: '0.45rem 1.25rem',
                    fontSize: '0.85rem',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                  }}
                >
                  <Send size={14} /> {busy ? 'Sending…' : 'Submit Feedback'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
};

export default BottleneckFeedbackPrompt;
