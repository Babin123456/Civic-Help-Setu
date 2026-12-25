import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import WaterSupplyCapitalWorksExplorer from './WaterSupplyCapitalWorksExplorer.jsx';

describe('WaterSupplyCapitalWorksExplorer SSR safety', () => {
  it('renders cleanly to static markup without browser globals', () => {
    const html = renderToStaticMarkup(
      <WaterSupplyCapitalWorksExplorer initialAsOf="2026-12-25T12:00:00Z" />
    );
    expect(html).toContain('Public District Water Supply Capital Works');
    expect(html).toContain('Out of Scope &amp; Non-Certification Notice');
    expect(html).toContain('completion ≠ commissioning ≠ household connection availability');
    expect((html.match(/<h1/g) || []).length).toBe(1);
  });
});
