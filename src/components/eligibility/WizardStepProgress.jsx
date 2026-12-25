import { Check } from 'lucide-react';

const DEFAULT_LABELS = ['Your profile', 'Your details', 'Your results'];

const WizardStepProgress = ({ currentStep = 1, totalSteps = 3, labels = DEFAULT_LABELS }) => {
  const parsedTotal = Number(totalSteps);
  const parsedCurrent = Number(currentStep);
  const safeTotal = Number.isFinite(parsedTotal)
    ? Math.min(12, Math.max(1, Math.floor(parsedTotal) || 1))
    : 1;
  const safeCurrent = Number.isFinite(parsedCurrent)
    ? Math.min(safeTotal, Math.max(1, Math.floor(parsedCurrent) || 1))
    : 1;
  const steps = Array.from({ length: safeTotal }, (_, index) => index + 1);
  const percent = Math.round((safeCurrent / safeTotal) * 100);

  return (
    <div className="wizard-step-progress" style={{ minWidth: 0, width: '100%' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.75rem',
          flexWrap: 'wrap',
          marginBottom: '0.85rem',
          fontSize: '0.78rem',
          color: 'var(--text-secondary)',
        }}
      >
        <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
          Step {safeCurrent} of {safeTotal}
        </span>
        <span>{percent}% complete</span>
      </div>

      <ol
        aria-label="Form progress"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 5.25rem), 1fr))',
          gap: '0.85rem 0.65rem',
          listStyle: 'none',
          padding: 0,
          margin: 0,
        }}
      >
        {steps.map((number) => {
          const status = number < safeCurrent
            ? 'completed'
            : number === safeCurrent
              ? 'current'
              : 'upcoming';
          const label = labels[number - 1] || `Step ${number}`;
          const isCurrent = status === 'current';
          const isCompleted = status === 'completed';

          return (
            <li
              key={number}
              aria-current={isCurrent ? 'step' : undefined}
              aria-label={`${label}: ${status}`}
              data-step-status={status}
              style={{
                display: 'grid',
                justifyItems: 'center',
                alignContent: 'start',
                gap: '0.4rem',
                minWidth: 0,
                textAlign: 'center',
              }}
            >
              <span
                aria-hidden="true"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: '2rem',
                  height: '2rem',
                  borderRadius: '50%',
                  boxSizing: 'border-box',
                  background: isCompleted
                    ? 'var(--success, #16a34a)'
                    : isCurrent
                      ? 'var(--accent-main)'
                      : 'var(--bg-surface, transparent)',
                  border: isCompleted
                    ? '1px solid var(--success, #16a34a)'
                    : isCurrent
                      ? '2px solid var(--accent-main)'
                      : '1px solid var(--border-main)',
                  color: isCompleted || isCurrent
                    ? 'var(--on-accent, #ffffff)'
                    : 'var(--text-secondary)',
                  boxShadow: isCurrent
                    ? '0 0 0 3px color-mix(in srgb, var(--accent-main) 18%, transparent)'
                    : 'none',
                  fontSize: '0.78rem',
                  fontWeight: 800,
                  flexShrink: 0,
                }}
              >
                {isCompleted ? <Check size={15} strokeWidth={3} /> : number}
              </span>
              <span
                style={{
                  maxWidth: '100%',
                  fontSize: '0.72rem',
                  lineHeight: 1.35,
                  fontWeight: isCurrent ? 700 : 500,
                  color: isCurrent ? 'var(--text-primary)' : 'var(--text-secondary)',
                  overflowWrap: 'anywhere',
                }}
              >
                {label}
              </span>
              <span
                style={{
                  fontSize: '0.62rem',
                  lineHeight: 1.2,
                  color: isCurrent ? 'var(--accent-main)' : 'var(--text-tertiary)',
                  fontWeight: isCurrent || isCompleted ? 700 : 500,
                  textTransform: 'capitalize',
                }}
              >
                {status}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
};

export default WizardStepProgress;
