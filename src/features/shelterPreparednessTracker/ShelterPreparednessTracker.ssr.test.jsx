import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import ShelterPreparednessTracker from './ShelterPreparednessTracker.jsx';

describe('ShelterPreparednessTracker SSR safety', () => {
  it('renders cleanly to static markup without browser globals', () => {
    const html = renderToStaticMarkup(
      <ShelterPreparednessTracker initialAsOf="2026-12-25T12:00:00Z" />
    );
    expect((html.match(/<h1/g) || []).length).toBe(1);
    expect(html).toContain('Shelter Facility Disaster Preparedness');
    expect(html).toContain('Out of Scope &amp; Non-Certification Notice');
    expect(html).toContain('Recommendations ≠ Agency Self-Reports ≠ Verified Closure.');
  });
});
