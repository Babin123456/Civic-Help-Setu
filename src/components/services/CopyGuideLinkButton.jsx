import { useState } from 'react';
import { Check, Copy } from 'lucide-react';

/** Copies only the current guide URL, with a keyboard-selectable fallback. */
export default function CopyGuideLinkButton({ serviceName = 'this guide' }) {
  const [message, setMessage] = useState('');
  const [fallbackUrl, setFallbackUrl] = useState('');

  const copyLink = async () => {
    const url = window.location.href;
    setFallbackUrl('');
    try {
      if (navigator.clipboard?.writeText && window.isSecureContext) {
        await navigator.clipboard.writeText(url);
        setMessage('Link copied. Share the guide URL, not private form answers.');
        return;
      }
      throw new Error('Clipboard API unavailable');
    } catch {
      setFallbackUrl(url);
      setMessage('Copy was blocked. Select the URL below and copy it manually.');
    }
  };

  return (
    <div className="copy-guide-link-control" style={{ display: 'inline-flex', flexDirection: 'column', gap: '0.35rem' }}>
      <button
        type="button"
        className="btn btn-secondary copy-guide-link-control__button"
        onClick={copyLink}
        aria-label={`Copy link to ${serviceName}`}
        style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', minHeight: '2.75rem', minWidth: '9rem' }}
      >
        {message.startsWith('Link copied') ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
        <span>{message.startsWith('Link copied') ? 'Link copied' : 'Copy guide link'}</span>
      </button>
      <span role="status" aria-live="polite" aria-atomic="true" style={{ minHeight: '1.2em', fontSize: '0.78rem', lineHeight: 1.45, color: 'var(--text-secondary)' }}>{message}</span>
      {fallbackUrl && (
        <label style={{ display: 'block', maxWidth: 'min(32rem, 90vw)', fontSize: '0.78rem' }}>
          Select this guide URL
          <input
            type="text"
            readOnly
            value={fallbackUrl}
            onFocus={(event) => event.target.select()}
            aria-label="Guide URL to copy manually"
            style={{ display: 'block', width: '100%', marginTop: '0.25rem' }}
          />
        </label>
      )}
    </div>
  );
}
