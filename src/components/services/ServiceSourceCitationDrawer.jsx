import { useMemo } from 'react';
import { BookOpen, ExternalLink, ShieldAlert } from 'lucide-react';
import { buildServiceSourceCitationModel } from '../../services/serviceSourceCitationModel';

export default function ServiceSourceCitationDrawer({ service }) {
  const model = useMemo(() => buildServiceSourceCitationModel(service), [service]);
  if (!service) return null;

  return (
    <section className="service-source-drawer" aria-labelledby="service-source-heading"
      style={{ margin: '1rem 0', border: '1px solid var(--border-main)', borderRadius: '0.85rem', background: 'var(--bg-surface)', overflow: 'hidden', boxShadow: '0 4px 16px rgba(15, 23, 42, 0.05)' }}>
      <details>
        <summary style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.6rem', padding: '1rem 1.1rem', fontWeight: 750, minHeight: '3.25rem' }}>
          <BookOpen size={18} aria-hidden="true" />
          <span id="service-source-heading">Sources and section references</span>
          <span style={{ marginLeft: 'auto', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{model.sourceCount} usable link(s)</span>
        </summary>
        <div style={{ padding: '0 1.1rem 1.1rem', display: 'grid', gap: '1rem' }}>
          <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.85rem' }}>{model.notice}</p>
          {model.sections.map((section) => (
            <div key={section.id} style={{ borderTop: '1px solid var(--border-main)', paddingTop: '0.85rem', minWidth: 0 }}>
              <h4 style={{ margin: '0 0 0.35rem', fontSize: '0.9rem' }}>{section.label}</h4>
              {!section.populated ? (
                <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-secondary)' }}>No {section.label.toLowerCase()} information is recorded for this service.</p>
              ) : section.sources.length ? (
                <ul style={{ margin: 0, paddingLeft: '1.25rem', display: 'grid', gap: '0.65rem' }}>
                  {section.sources.map((source) => (
                    <li key={source.id} style={{ marginBottom: '0.3rem' }}>
                      <a
                        href={source.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open ${source.name} in a new tab`}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', maxWidth: '100%', color: 'var(--accent-main)', fontWeight: 650, textDecoration: 'underline', textUnderlineOffset: '0.18em', overflowWrap: 'anywhere' }}
                      >
                        <span>{source.name}</span>
                        <ExternalLink size={13} aria-hidden="true" />
                      </a>
                      <span style={{ display: 'block', marginTop: '0.25rem', color: 'var(--text-secondary)', fontSize: '0.78rem', lineHeight: 1.5 }}>
                        {source.verified ? 'Marked verified in catalogue' : 'Verification status not confirmed'}
                        {source.lastVerified ? ` · Last checked ${source.lastVerified}` : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-secondary)' }}>No valid public source link is recorded for this section.</p>
              )}
            </div>
          ))}
          {model.missingCount > 0 && (
            <p role="note" style={{ margin: 0, display: 'flex', gap: '0.4rem', alignItems: 'flex-start', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
              <ShieldAlert size={15} aria-hidden="true" /> {model.missingCount} source record(s) have no usable HTTP(S) destination and are not linked.
            </p>
          )}
        </div>
      </details>
    </section>
  );
}
