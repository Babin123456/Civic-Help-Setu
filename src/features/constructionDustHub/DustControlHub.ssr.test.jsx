import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import routes from '../../learn/routes/construction-dust-control-hub.js';
import DustControlHub from './DustControlHub.jsx';
import { addTimelineEvent, createCoordinationReport } from './engine.js';

describe('DustControlHub SSR & route contract', () => {
  it('exposes a valid auto-discovered learn route entry', () => {
    expect(routes).toHaveLength(1);
    expect(routes[0].path).toBe('construction-dust-control-hub');
    expect(routes[0].path.startsWith('/')).toBe(false);
    expect(routes[0].title).toBeTruthy();
    expect(typeof routes[0].load).toBe('function');
  });

  it('renders safely on the server with empty state, provenance, and stale advisory warnings', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <DustControlHub referenceDate="2026-12-25" initialReports={[]} />
      </MemoryRouter>,
    );

    expect(html).toContain('Municipal Construction Dust Control');
    expect(html).toContain('Low-bandwidth mode');
    expect(html).toContain('Which authority may handle this complaint?');
    expect(html).toContain('Official dust-control advisories');
    expect(html).toContain('data-testid="stale-advisory-banner"');
    expect(html).toContain('data-testid="multi-agency-notice"');
    expect(html).toContain('Skip to reporting form');
    expect(html).not.toContain('id="dust-party"');
    expect(html).toContain('User-cited official notice reference');
    expect(html).toContain('Environment (Construction and Demolition) Waste Management Rules, 2025');
  });

  it('renders repeat-site badges, separate metrics, and anonymized provenance for seeded reports', () => {
    const created = createCoordinationReport(
      {
        jurisdiction: 'DL',
        ward: 'Ward 7',
        landmark: 'Ring Road Service Lane',
        observationDate: '2026-12-10',
        categoryId: 'unscreened_excavation',
        description: 'Visible dust plume observed from public footpath during excavation.',
      },
      [],
      { today: '2026-12-25' },
    );
    const updated = addTimelineEvent(
      created.report,
      {
        date: '2026-12-20',
        event: 'Repeat observation',
        note: 'Uncovered soil still visible from the same public corridor.',
      },
      '2026-12-25',
    );

    const html = renderToStaticMarkup(
      <MemoryRouter>
        <DustControlHub referenceDate="2026-12-25" initialReports={[updated.report]} />
      </MemoryRouter>,
    );

    expect(html).toContain('Repeat site (2 days)');
    expect(html).toContain('Party not identified');
    expect(html).toContain('Anonymous');
    expect(html).toContain('data-testid="metric-observations">1<');
    expect(html).toContain('data-testid="metric-readings">0<');
    expect(html).toContain('data-testid="metric-notices">0<');
    expect(html).toContain('data-testid="metric-repeat-sites">1<');
  });
});
