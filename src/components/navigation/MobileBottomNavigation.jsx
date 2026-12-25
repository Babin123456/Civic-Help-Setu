import { NavLink, useLocation } from 'react-router-dom';
import { Home, BookOpen, CheckCircle2, MapPin, ClipboardList } from 'lucide-react';
import './MobileBottomNavigation.css';

const ITEMS = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/services', label: 'Services', icon: BookOpen },
  { to: '/eligibility', label: 'Eligibility', icon: CheckCircle2 },
  { to: '/nearby', label: 'Nearby', icon: MapPin },
  { to: '/track', label: 'Track', icon: ClipboardList },
];

export default function MobileBottomNavigation() {
  const { pathname } = useLocation();
  if (/^\/(login|signup|sso-callback|verify-email)(\/|$)/.test(pathname)) return null;

  return (
    <nav className="mobile-bottom-navigation" aria-label="Mobile bottom navigation">
      {ITEMS.map(({ to, label, icon: Icon, end = false }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          className={({ isActive }) => `mobile-bottom-navigation__item${isActive ? ' is-active' : ''}`}
          aria-label={`Go to ${label}`}
        >
          <Icon className="mobile-bottom-navigation__icon" size={20} strokeWidth={2} aria-hidden="true" />
          <span className="mobile-bottom-navigation__label">{label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
