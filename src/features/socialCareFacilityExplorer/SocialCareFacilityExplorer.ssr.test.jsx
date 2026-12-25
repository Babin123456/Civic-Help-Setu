import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import SocialCareFacilityExplorer from './SocialCareFacilityExplorer.jsx';

describe('SocialCareFacilityExplorer SSR safety', () => {
  it('renders cleanly to static markup without browser globals', () => {
    const html = renderToStaticMarkup(
      <SocialCareFacilityExplorer initialAsOf="2026-12-25T12:00:00Z" />
    );
    expect(html).toContain('Social Care Facility Service Standard');
    expect(html).toContain('Out of Scope &amp; Non-Certification Notice');
    expect(html).toContain('No Facility Ratings Issued');
    expect((html.match(/<h1/g) || []).length).toBe(1);
  });
});
