import { Link } from 'react-router-dom';
import { Shield } from 'lucide-react';
import FooterFeedbackLink from './FooterFeedbackLink';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { can } from '../services/accessControl';
import PrivacyInfoLink from './PrivacyInfoLink';
import './Footer.responsive.css';

const focusRingStyle = {
  outline: '2px solid var(--text-primary)',
  outlineOffset: '2px',
  borderRadius: '4px',
};

const linkBaseStyle = {
  transition: 'color 0.2s',
  color: 'inherit',
  textDecoration: 'none',
};

const groupHeadingStyle = {
  fontWeight: '700',
  fontSize: '0.85rem',
  textTransform: 'uppercase',
  letterSpacing: '0.05em',
  color: 'var(--text-primary)',
  marginBottom: '0.5rem',
};

const Footer = () => {
  const { t } = useLanguage();
  const { user } = useAuth();

  return (
    <footer
      id="site-footer"
      aria-label="Site Footer"
      tabIndex="-1"
      style={{
        borderTop: '1px solid var(--border-main)',
        padding: '3rem 0 2rem',
        marginTop: 'auto',
        backgroundColor: 'var(--bg-main)',
      }}
    >
      <div
        className="container"
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '2rem',
          alignItems: 'center',
        }}
      >
        {/* ── Brand row ── */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.75rem',
            flexWrap: 'wrap',
            justifyContent: 'center',
          }}
        >
          <div
            style={{
              width: '2.5rem',
              height: '2.5rem',
              borderRadius: '0.75rem',
              background: 'var(--text-primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Shield size={20} fill="var(--bg-main)" color="var(--bg-main)" />
          </div>
          <span
            style={{
              fontWeight: '800',
              fontSize: '1.25rem',
              color: 'var(--text-primary)',
              fontFamily: 'var(--font-heading)',
            }}
          >
            {t('nav.brand', 'Civic Help Setu')}
          </span>
        </div>

        {/* ── Disclaimer ── */}
        <p
          style={{
            maxWidth: '640px',
            fontSize: '0.85rem',
            color: 'var(--text-muted)',
            lineHeight: '1.6',
            margin: 0,
            textAlign: 'center',
          }}
        >
          {t(
            'footer.disclaimer',
            'Civic Help Setu is an independent, non-governmental civic-tech platform. It is not affiliated with or endorsed by any government body.',
          )}
        </p>

        {/* ── Grouped link columns ── */}
        <nav
          aria-label="Footer navigation"
          className="site-footer__navigation"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))',
            alignItems: 'start',
            gap: '2rem 2.5rem',
            width: '100%',
            maxWidth: '960px',
            textAlign: 'left',
          }}
        >
          {/* Services group */}
          <div style={{ minWidth: 0 }}>
            <p style={groupHeadingStyle}>
              {t('footer.servicesHeading', 'Services')}
            </p>
            <ul
              style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '0.5rem', fontSize: '0.9rem', color: 'var(--text-secondary)', overflowWrap: 'anywhere' }}
            >
              <li>
                <Link
                  to="/services"
                  style={linkBaseStyle}
                  onFocus={(e) => Object.assign(e.currentTarget.style, focusRingStyle)}
                  onBlur={(e) => { e.currentTarget.style.outline = ''; e.currentTarget.style.outlineOffset = ''; }}
                >
                  {t('nav.services', 'Services')}
                </Link>
              </li>
              <li>
                <Link
                  to="/grievance-preparation"
                  style={linkBaseStyle}
                  onFocus={(e) => Object.assign(e.currentTarget.style, focusRingStyle)}
                  onBlur={(e) => {
                    e.currentTarget.style.outline = '';
                    e.currentTarget.style.outlineOffset = '';
                  }}
                >
                  Grievance Preparation Worksheet
                </Link>
              </li>
              <li>
                <Link
                  to="/translation-workspace"
                  style={linkBaseStyle}
                  onFocus={(e) => Object.assign(e.currentTarget.style, focusRingStyle)}
                  onBlur={(e) => {
                    e.currentTarget.style.outline = '';
                    e.currentTarget.style.outlineOffset = '';
                  }}
                >
                  Community Translation Review
                </Link>
              </li>
              <li>
                <Link
                  to="/civic-works"
                  style={linkBaseStyle}
                  onFocus={(e) => Object.assign(e.currentTarget.style, focusRingStyle)}
                  onBlur={(e) => { e.currentTarget.style.outline = ''; e.currentTarget.style.outlineOffset = ''; }}
                >
                  {t('nav.civicWorks', 'Ward Works Board')}
                </Link>
              </li>
              <li>
                <Link
                  to="/senior-citizen-tribunal"
                  style={linkBaseStyle}
                  onFocus={(e) => Object.assign(e.currentTarget.style, focusRingStyle)}
                  onBlur={(e) => { e.currentTarget.style.outline = ''; e.currentTarget.style.outlineOffset = ''; }}
                >
                  Senior Citizen Tribunal
                </Link>
              </li>
              <li>
                <Link
                  to="/rera-dispute-workspace"
                  style={linkBaseStyle}
                  onFocus={(e) => Object.assign(e.currentTarget.style, focusRingStyle)}
                  onBlur={(e) => { e.currentTarget.style.outline = ''; e.currentTarget.style.outlineOffset = ''; }}
                >
                  RERA Homebuyer Rights
                </Link>
              </li>
              <li>
                <Link
                  to="/stray-animal-workspace"
                  style={linkBaseStyle}
                  onFocus={(e) => Object.assign(e.currentTarget.style, focusRingStyle)}
                  onBlur={(e) => { e.currentTarget.style.outline = ''; e.currentTarget.style.outlineOffset = ''; }}
                >
                  Stray Animals &amp; Rabies PEP
                </Link>
              </li>
              <li>
                <Link
                  to="/noise-pollution-workspace"
                  style={linkBaseStyle}
                  onFocus={(e) => Object.assign(e.currentTarget.style, focusRingStyle)}
                  onBlur={(e) => { e.currentTarget.style.outline = ''; e.currentTarget.style.outlineOffset = ''; }}
                >
                  Noise Pollution &amp; Curfew
                </Link>
              </li>
              <li>
                <Link
                  to="/solid-waste-workspace"
                  style={linkBaseStyle}
                  onFocus={(e) => Object.assign(e.currentTarget.style, focusRingStyle)}
                  onBlur={(e) => { e.currentTarget.style.outline = ''; e.currentTarget.style.outlineOffset = ''; }}
                >
                  Solid Waste &amp; NGT
                </Link>
              </li>
              <li>
                <Link
                  to="/clinical-establishment-workspace"
                  style={linkBaseStyle}
                  onFocus={(e) => Object.assign(e.currentTarget.style, focusRingStyle)}
                  onBlur={(e) => { e.currentTarget.style.outline = ''; e.currentTarget.style.outlineOffset = ''; }}
                >
                  Clinical Establishment &amp; Patient Rights
                </Link>
              </li>
              <li>
                <Link
                  to="/electricity-consumer-workspace"
                  style={linkBaseStyle}
                  onFocus={(e) => Object.assign(e.currentTarget.style, focusRingStyle)}
                  onBlur={(e) => { e.currentTarget.style.outline = ''; e.currentTarget.style.outlineOffset = ''; }}
                >
                  Electricity Rights &amp; CGRF
                </Link>
              </li>
<li><Link to="/accessibility-audit-workspace" style={linkBaseStyle}>Universal Accessibility Audit</Link></li>
<li><Link to="/accessibility-tracker" style={linkBaseStyle}>Accessibility Complaint Tracker</Link></li>
<li><Link to="/dark-patterns-workspace" style={linkBaseStyle}>Dark Patterns &amp; Consumer Redressal</Link></li>
<li>
  <Link
    to="/street-vendor-workspace"
    style={linkBaseStyle}
    onFocus={(e) => Object.assign(e.currentTarget.style, focusRingStyle)}
    onBlur={(e) => { e.currentTarget.style.outline = ''; e.currentTarget.style.outlineOffset = ''; }}
  >
    Street Vendor Rights &amp; TVC
  </Link>
</li>
<li>
  <Link
    to="/nfsa-ration-workspace"
    style={linkBaseStyle}
    onFocus={(e) => Object.assign(e.currentTarget.style, focusRingStyle)}
    onBlur={(e) => { e.currentTarget.style.outline = ''; e.currentTarget.style.outlineOffset = ''; }}
  >
    NFSA Ration Rights &amp; Food Commission
  </Link>
</li>
<li>
  <Link
    to="/electricity-consumer-workspace"
    style={linkBaseStyle}
    onFocus={(e) => Object.assign(e.currentTarget.style, focusRingStyle)}
    onBlur={(e) => { e.currentTarget.style.outline = ''; e.currentTarget.style.outlineOffset = ''; }}
  >
    Electricity Rights &amp; CGRF
  </Link>
</li>
<li>
  <Link
    to="/rte-quota-workspace"
    style={linkBaseStyle}
    onFocus={(e) => Object.assign(e.currentTarget.style, focusRingStyle)}
    onBlur={(e) => { e.currentTarget.style.outline = ''; e.currentTarget.style.outlineOffset = ''; }}
  >
    RTE Quota &amp; Child Rights
  </Link>
</li>
<li>
  <Link
    to="/evidence-dossier"
    style={linkBaseStyle}
    onFocus={(e) => Object.assign(e.currentTarget.style, focusRingStyle)}
    onBlur={(e) => { e.currentTarget.style.outline = ''; e.currentTarget.style.outlineOffset = ''; }}
  >
    Evidence Dossier &amp; Integrity
  </Link>
</li>
<li>
  <Link
    to="/rbi-banking-workspace"
    style={linkBaseStyle}
    onFocus={(e) => Object.assign(e.currentTarget.style, focusRingStyle)}
    onBlur={(e) => { e.currentTarget.style.outline = ''; e.currentTarget.style.outlineOffset = ''; }}
  >
    RBI Banking Ombudsman Redressal
  </Link>
</li>
<li>
  <Link
    to="/traffic-echallan-workspace"
    style={linkBaseStyle}
    onFocus={(e) => Object.assign(e.currentTarget.style, focusRingStyle)}
    onBlur={(e) => { e.currentTarget.style.outline = ''; e.currentTarget.style.outlineOffset = ''; }}
  >
    Traffic E-Challan Dispute (Rule 167A)
  </Link>
</li>
<li>
  <Link
    to="/food-safety-workspace"
    style={linkBaseStyle}
    onFocus={(e) => Object.assign(e.currentTarget.style, focusRingStyle)}
    onBlur={(e) => { e.currentTarget.style.outline = ''; e.currentTarget.style.outlineOffset = ''; }}
  >
    Food Safety (FSSAI) Redressal
  </Link>
</li>
              {can('users.read', user) && (
                <li>
                  <Link
                    to="/admin"
                    style={linkBaseStyle}
                    onFocus={(e) => Object.assign(e.currentTarget.style, focusRingStyle)}
                    onBlur={(e) => { e.currentTarget.style.outline = ''; e.currentTarget.style.outlineOffset = ''; }}
                  >
                    {t('nav.admin', 'Admin Portal')}
                  </Link>
                </li>
              )}
            </ul>
          </div>

          {/* Open Source / Contributors group */}
          <div style={{ minWidth: 0 }}>
            <p style={groupHeadingStyle}>
              {t('footer.communityHeading', 'Community')}
            </p>
            <ul
              style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '0.5rem', fontSize: '0.9rem', color: 'var(--text-secondary)' }}
            >
              <li>
                <Link
                  to="/open-source"
                  style={linkBaseStyle}
                  onFocus={(e) => Object.assign(e.currentTarget.style, focusRingStyle)}
                  onBlur={(e) => { e.currentTarget.style.outline = ''; e.currentTarget.style.outlineOffset = ''; }}
                >
                  {t('footer.openSourceLink', 'Open Source')}
                </Link>
              </li>
              <li><FooterFeedbackLink /></li>
              <li>
                <Link
                  to="/structured-feedback"
                  aria-label="Send feedback about a civic guide"
                  style={{ ...linkBaseStyle, fontWeight: 600 }}
                  onFocus={(event) => Object.assign(event.currentTarget.style, focusRingStyle)}
                  onBlur={(event) => {
                    event.currentTarget.style.outline = '';
                    event.currentTarget.style.outlineOffset = '';
                  }}
                >
                  Feedback about a civic guide
                </Link>
              </li>
              <li>
                <Link
                  to="/open-source#contributors"
                  style={linkBaseStyle}
                  onFocus={(e) => Object.assign(e.currentTarget.style, focusRingStyle)}
                  onBlur={(e) => { e.currentTarget.style.outline = ''; e.currentTarget.style.outlineOffset = ''; }}
                >
                  {t('footer.contributors', 'Contributors')}
                </Link>
              </li>
            </ul>
          </div>

          {/* Privacy group */}
          <div style={{ minWidth: 0 }}>
            <p style={groupHeadingStyle}>
              {t('footer.legalHeading', 'Legal')}
            </p>
            <ul
              style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '0.5rem', fontSize: '0.9rem', color: 'var(--text-secondary)' }}
            >
              <li><PrivacyInfoLink /></li>
            </ul>
          </div>
        </nav>

        <section
          className="w-full rounded-lg border border-slate-200 px-4 py-3"
          style={{ maxWidth: '960px', background: 'var(--bg-surface, var(--bg-main))' }}
          aria-label="Civic guide feedback"
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
            <div>
              <p style={{ margin: 0, color: 'var(--text-primary)', fontWeight: 700, fontSize: '0.9rem' }}>
                Help improve this civic guide
              </p>
              <p style={{ margin: '0.2rem 0 0', color: 'var(--text-secondary)', fontSize: '0.8rem', lineHeight: 1.5 }}>
                Report unclear steps, outdated links or accessibility issues.
                Do not include identity documents or sensitive personal details.
              </p>
          <p style={{ margin: '0.35rem 0 0', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
            Please do not include Aadhaar, PAN, bank account details, passwords or one-time codes.
          </p>
          <p style={{ margin: '0.25rem 0 0', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
            Feedback is for improving this guide and is not a substitute for an official grievance filing.
          </p>
            </div>
            <Link
              to="/structured-feedback"
              className="btn btn-secondary"
              aria-label="Open civic guide feedback form"
              style={{ whiteSpace: 'nowrap' }}
            >
              Share guide feedback
            </Link>
          </div>
        </section>

        <div
          className="w-full"
          style={{ maxWidth: '960px', color: 'var(--text-secondary)', fontSize: '0.78rem', lineHeight: 1.6 }}
          aria-label="Feedback privacy guidance"
        >
          <p style={{ margin: 0, fontWeight: 700, color: 'var(--text-primary)' }}>
            What makes useful guide feedback?
          </p>
          <ul style={{ margin: '0.35rem 0 0', paddingLeft: '1.25rem', display: 'grid', gap: '0.2rem' }}>
            <li>Mention the guide heading or the step that needs clarification.</li>
            <li>Include the name of an official source only when it is publicly available.</li>
            <li>Describe the accessibility issue and the device or browser where it occurred.</li>
            <li>Do not attach identity documents, bank statements, passwords or one-time codes.</li>
          </ul>
          <p style={{ margin: '0.5rem 0 0' }}>
            Feedback helps maintainers review content quality; it does not create a government grievance or service application.
          </p>
        </div>

        {/* ── Copyright bar ── */}
        <div
          style={{
            borderTop: '1px solid var(--border-main)',
            paddingTop: '1.25rem',
            width: '100%',
            textAlign: 'center',
            fontSize: '0.8rem',
            color: 'var(--text-muted)',
          }}
        >
          &copy; {new Date().getFullYear()} Civic Help Setu &mdash;{' '}
          {t('footer.openSource', 'Open Source Project')}.
        </div>
      </div>
    </footer>
  );
};

export default Footer;
