import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import UniversityAffiliationExplorer from './UniversityAffiliationExplorer.jsx';

describe('UniversityAffiliationExplorer SSR', () => {
  it('renders cleanly to static markup without browser globals', () => {
    const html = renderToStaticMarkup(<UniversityAffiliationExplorer />);
    expect(html).toContain('State Public University Affiliation Renewal');
    expect(html).toContain('Non-accreditation notice');
    expect(html).toContain('CONFLICTING');
    expect(html).toContain('STALE');
    expect(html).toContain('UNAVAILABLE');
  });
});
