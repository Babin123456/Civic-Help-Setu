import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import routes from '../../learn/routes/msw-contract-performance-explorer.js';
import MswContractPerformanceExplorer from './MswContractPerformanceExplorer.jsx';

describe('MswContractPerformanceExplorer SSR & route registry (#5635)', () => {
  it('registers a unique Learn route without a leading slash', () => {
    expect(routes).toHaveLength(1);
    expect(routes[0].path).toBe('msw-contract-performance-explorer');
    expect(routes[0].path.startsWith('/')).toBe(false);
    expect(routes[0].title).toBeTruthy();
    expect(typeof routes[0].load).toBe('function');
  });

  it('renders cleanly on SSR with non-verdict notice, provenance legend, checksums, and official portals', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <MswContractPerformanceExplorer />
      </MemoryRouter>,
    );

    expect(html).toContain('Public State Municipal Solid Waste Processing Contract Performance Disclosure Explorer');
    expect(html).toContain('No official certification, legal entitlement decision, or automatic compliance verdict');
    expect(html).toContain('Official Record');
    expect(html).toContain('Derived Comparison');
    expect(html).toContain('Community-Submitted');
    expect(html).toContain('SHA-256:');
    expect(html).toContain('https://www.pmc.gov.in/');
    expect(html).toContain('https://mpcb.gov.in/');
    expect(html).toContain('https://cpcb.nic.in/');
    expect(html).toContain('Last verified:');
  });
});
