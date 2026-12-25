import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import MobileBottomNavigation from './MobileBottomNavigation';

describe('MobileBottomNavigation (#5925)', () => {
  it('renders the five primary destinations with aligned icon and text labels', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/services']}>
        <MobileBottomNavigation />
      </MemoryRouter>
    );
    expect(html).toContain('aria-label="Mobile bottom navigation"');
    expect(html).toContain('Go to Home');
    expect(html).toContain('Go to Services');
    expect(html).toContain('Go to Eligibility');
    expect(html).toContain('Go to Nearby');
    expect(html).toContain('Go to Track');
    expect(html).toContain('aria-current="page"');
    expect(html).toContain('mobile-bottom-navigation__icon');
    expect(html).toContain('mobile-bottom-navigation__label');
  });

  it('does not render on authentication routes', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/login']}>
        <MobileBottomNavigation />
      </MemoryRouter>
    );
    expect(html).not.toContain('Mobile bottom navigation');
  });
});
