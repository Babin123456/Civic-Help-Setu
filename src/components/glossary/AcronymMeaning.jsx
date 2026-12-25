const AcronymMeaning = ({ entry }) => {
  if (!entry || !entry.plainLanguageExplanation) return null;

  const examples = Array.isArray(entry.examples)
    ? entry.examples.filter((example) => typeof example === 'string' && example.trim())
    : [];
  const relatedTerms = Array.isArray(entry.relatedTerms)
    ? entry.relatedTerms.filter((term) => typeof term === 'string' && term.trim())
    : [];

  return (
    <div
      className="acronym-meaning"
      style={{
        display: 'grid',
        gap: '0.75rem',
        maxWidth: '72ch',
        minWidth: 0,
        padding: '1rem',
        border: '1px solid var(--border-light)',
        borderRadius: '0.85rem',
        background: 'var(--glass-bg)',
        boxSizing: 'border-box',
      }}
    >
      <section
        aria-label="Plain-language definition"
        style={{
          padding: '0.85rem 1rem',
          borderInlineStart: '3px solid var(--accent-main)',
          borderRadius: '0.45rem',
          background: 'var(--bg-surface, var(--glass-bg-subtle))',
        }}
      >
        <h4
          style={{
            margin: '0 0 0.35rem',
            color: 'var(--text-primary)',
            fontSize: '0.78rem',
            fontWeight: 800,
            letterSpacing: '0.035em',
            textTransform: 'uppercase',
          }}
        >
          In everyday language:
        </h4>
        <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.92rem', lineHeight: 1.7, overflowWrap: 'anywhere' }}>
          {entry.plainLanguageExplanation}
        </p>
      </section>

      {examples.length > 0 && (
        <section aria-label="Examples" style={{ minWidth: 0 }}>
          <h4 style={{ margin: '0 0 0.4rem', fontSize: '0.82rem', color: 'var(--text-primary)', fontWeight: 750 }}>
            Example
          </h4>
          <ul style={{ display: 'grid', gap: '0.35rem', margin: 0, paddingLeft: '1.25rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
            {examples.map((example) => (
              <li key={example} style={{ paddingLeft: '0.15rem', overflowWrap: 'anywhere' }}>
                {example}
              </li>
            ))}
          </ul>
        </section>
      )}

      {relatedTerms.length > 0 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            flexWrap: 'wrap',
            gap: '0.4rem',
            paddingTop: '0.65rem',
            borderTop: '1px solid var(--border-light)',
            fontSize: '0.78rem',
            color: 'var(--text-secondary)',
          }}
        >
          <strong style={{ color: 'var(--text-primary)' }}>Related terms:</strong>
          <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{relatedTerms.join(', ')}</span>
        </div>
      )}
    </div>
  );
};

export default AcronymMeaning;
