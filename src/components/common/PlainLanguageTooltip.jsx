import { useId, useState } from 'react';
import { Info } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

const PlainLanguageTooltip = ({
  term,
  definition,
  definitionHi,
  definitionBn,
  definitionTa,
  children,
}) => {
  const { language, isPlainLanguage } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);
  const tooltipId = useId();

  let activeDef = definition;
  if (language === 'hi' && definitionHi) activeDef = definitionHi;
  else if (language === 'bn' && definitionBn) activeDef = definitionBn;
  else if (language === 'ta' && definitionTa) activeDef = definitionTa;

  const label = children || term;

  return (
    <span
      style={{
        position: 'relative',
        display: 'inline-flex',
        alignItems: 'baseline',
        maxWidth: '100%',
      }}
      onMouseEnter={() => setIsOpen(true)}
      onMouseLeave={() => setIsOpen(false)}
      onFocus={() => setIsOpen(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setIsOpen(false);
        }
      }}
    >
      <button
        type="button"
        aria-expanded={isOpen}
        aria-describedby={isOpen ? tooltipId : undefined}
        onClick={() => setIsOpen((previous) => !previous)}
        style={{
          appearance: 'none',
          border: 0,
          borderBottom: isPlainLanguage
            ? '2px dashed var(--accent-main)'
            : '1px dotted var(--text-tertiary)',
          borderRadius: 0,
          padding: 0,
          background: 'transparent',
          color: isPlainLanguage ? 'var(--accent-main)' : 'inherit',
          font: 'inherit',
          fontWeight: isPlainLanguage ? 600 : 'inherit',
          lineHeight: 'inherit',
          textAlign: 'left',
          cursor: 'help',
        }}
      >
        {label}
      </button>

      {isOpen && (
        <span
          id={tooltipId}
          role="tooltip"
          className="animate-fade-in"
          style={{
            position: 'absolute',
            bottom: 'calc(100% + 8px)',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 1050,
            width: 'min(18rem, calc(100vw - 2rem))',
            maxWidth: 'calc(100vw - 2rem)',
            maxHeight: 'min(16rem, 55vh)',
            overflowY: 'auto',
            overflowWrap: 'anywhere',
            boxSizing: 'border-box',
            padding: '0.75rem 0.875rem',
            borderRadius: '0.65rem',
            background: 'var(--bg-card, #131b2e)',
            border: '1px solid var(--accent-main)',
            boxShadow: '0 10px 25px -5px rgba(0,0,0,0.35)',
            fontSize: '0.82rem',
            lineHeight: 1.5,
            color: 'var(--text-primary)',
            pointerEvents: 'none',
          }}
        >
          <span
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              fontWeight: 700,
              color: 'var(--accent-main)',
              marginBottom: '0.35rem',
              fontSize: '0.72rem',
              letterSpacing: '0.02em',
            }}
          >
            <Info size={13} aria-hidden="true" />
            Plain-language explanation
          </span>
          <span style={{ display: 'block', color: 'var(--text-secondary)' }}>
            {activeDef || definition}
          </span>
        </span>
      )}
    </span>
  );
};

export default PlainLanguageTooltip;
