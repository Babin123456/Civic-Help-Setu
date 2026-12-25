const NavCurrentState = () => (
  <span className="nav-current-state" style={{
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
    gap: '0.4rem', flexShrink: 0, minHeight: '1.65rem', padding: '0.2rem 0.55rem',
    border: '1px solid var(--accent-main)', borderRadius: '999px',
    background: 'color-mix(in srgb, var(--accent-main) 12%, transparent)',
  }}>
    <span className="nav-current-state__label" style={{
      fontSize: '0.66rem', fontWeight: 800, color: 'var(--accent-main)', letterSpacing: '0.02em',
    }}>
      Current workspace
    </span>
    <span className="nav-drawer-indicator" aria-hidden="true" />
  </span>
);

export default NavCurrentState;
