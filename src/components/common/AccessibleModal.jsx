import { useId } from 'react';
import { X } from 'lucide-react';
import { useModalKeyboard } from '../../hooks/useModalKeyboard';

const AccessibleModal = ({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  footer,
  maxWidth = '560px',
  ariaLabel,
}) => {
  const modalRef = useModalKeyboard(isOpen, onClose);
  const titleId = useId();

  if (!isOpen) return null;

  return (
    <div
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.65)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 9998,
        padding: 'max(0.75rem, env(safe-area-inset-top)) 0.75rem max(0.75rem, env(safe-area-inset-bottom))',
        boxSizing: 'border-box',
        animation: 'fadeIn 0.2s ease-out',
      }}
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-label={!title ? ariaLabel : undefined}
        tabIndex={-1}
        style={{
          width: '100%',
          minWidth: 0,
          maxWidth,
          maxHeight: 'min(90vh, 48rem)',
          backgroundColor: 'var(--bg-surface)',
          borderRadius: '1.25rem',
          border: '1px solid var(--border-main)',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35)',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          boxSizing: 'border-box',
          outline: 'none',
        }}
      >
        <div
          style={{
            padding: 'clamp(1rem, 3vw, 1.5rem)',
            borderBottom: '1px solid var(--border-light)',
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: '0.85rem',
            minWidth: 0,
          }}
        >
          <div style={{ minWidth: 0, flex: 1 }}>
            {title && (
              <h3
                id={titleId}
                style={{
                  margin: 0,
                  fontSize: 'clamp(1.05rem, 2.5vw, 1.25rem)',
                  fontWeight: 800,
                  color: 'var(--text-primary)',
                  fontFamily: 'var(--font-heading)',
                  lineHeight: 1.3,
                  overflowWrap: 'anywhere',
                }}
              >
                {title}
              </h3>
            )}
            {subtitle && (
              <p
                style={{
                  margin: '0.35rem 0 0',
                  fontSize: '0.85rem',
                  color: 'var(--text-muted)',
                  lineHeight: 1.5,
                  overflowWrap: 'anywhere',
                }}
              >
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal dialog"
            style={{
              flex: '0 0 2.75rem',
              width: '2.75rem',
              height: '2.75rem',
              background: 'var(--glass-bg)',
              border: '1px solid var(--border-light)',
              padding: '0.55rem',
              cursor: 'pointer',
              color: 'var(--text-primary)',
              borderRadius: '0.65rem',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              transition: 'background-color 0.2s, border-color 0.2s',
            }}
          >
            <X size={20} aria-hidden="true" focusable="false" />
          </button>
        </div>

        <div
          style={{
            padding: 'clamp(1rem, 3vw, 1.5rem)',
            overflowY: 'auto',
            overflowX: 'hidden',
            flex: '1 1 auto',
            minHeight: 0,
            boxSizing: 'border-box',
          }}
        >
          {children}
        </div>

        {footer && (
          <div
            data-modal-footer
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              flexWrap: 'wrap',
              gap: '0.65rem',
              padding: '1rem clamp(1rem, 3vw, 1.5rem)',
              borderTop: '1px solid var(--border-light)',
              background: 'var(--bg-surface)',
            }}
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};

export default AccessibleModal;
