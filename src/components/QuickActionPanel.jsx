import { Link } from 'react-router-dom';
import { Search, ClipboardCheck, MapPin, Activity, Bookmark, FolderLock, ArrowRight, Bot } from 'lucide-react';
import { QUICK_ACTIONS } from '../utils/quickActions';

const ICONS = {
  'find-service': Search,
  'check-eligibility': ClipboardCheck,
  'locate-office': MapPin,
  'track-application': Activity,
  'continue-saved': Bookmark,
  'keep-documents': FolderLock,
  'civic-assistant': Bot,
};

const QuickActionPanel = ({ actions = QUICK_ACTIONS, title = 'What would you like to do?' }) => (
  <section className="section quick-actions" aria-labelledby="quick-actions-title">
    <div className="container">
      <h2 id="quick-actions-title" className="quick-actions__title">{title}</h2>
      <ul className="quick-actions__list">
        {actions.map((action) => {
          const Icon = ICONS[action.id] || ArrowRight;
          return (
            <li key={action.id}>
              <Link to={action.to} className="quick-action" aria-label={action.label + ': ' + action.hint} style={{ display: 'flex', alignItems: 'center', gap: '1rem', minWidth: 0, minHeight: '6.25rem', padding: '1rem 1.1rem', borderRadius: '0.85rem', textDecoration: 'none' }}>
                <span className="quick-action__icon" aria-hidden="true"><Icon size={22} /></span>
                <span className="quick-action__text" style={{ display: 'flex', flexDirection: 'column', flex: '1 1 auto', minWidth: 0, gap: '0.3rem' }}>
                  <span className="quick-action__label" style={{ fontWeight: 750, lineHeight: 1.3, overflowWrap: 'anywhere' }}>{action.label}</span>
                  <span className="quick-action__hint" style={{ lineHeight: 1.5, overflowWrap: 'anywhere' }}>{action.hint}</span>
                </span>
                <ArrowRight size={18} className="quick-action__arrow" aria-hidden="true" style={{ flex: '0 0 auto', marginLeft: 'auto' }} />
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  </section>
);

export default QuickActionPanel;
