import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import TransportDepotMaintenanceTracker from './TransportDepotMaintenanceTracker.jsx';

describe('TransportDepotMaintenanceTracker SSR', () => {
  it('renders static markup without browser globals or crashing', () => {
    const html = renderToStaticMarkup(<TransportDepotMaintenanceTracker />);
    expect(html).toContain(
      'Public District Public Transport Depot Asset Maintenance',
    );
    expect(html).toContain('No Live Status or Official Certification');
    expect(html).toContain('Depot Directory');
    expect(html).toContain('Governance &amp; Docs');
  });
});
