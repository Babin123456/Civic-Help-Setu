import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import HomeCategoryCard from './HomeCategoryCard';
import { HOME_CATEGORY_GUIDANCE, getHomeCategoryById } from '../data/homeCategoryGuidance';

describe('home category guidance', () => {
  it('provides distinct, useful descriptions for the four current categories', () => {
    expect(HOME_CATEGORY_GUIDANCE).toHaveLength(4);
    expect(new Set(HOME_CATEGORY_GUIDANCE.map((item) => item.description)).size).toBe(4);
    expect(HOME_CATEGORY_GUIDANCE.every((item) => item.description.length > 55)).toBe(true);
  });

  it.each([
    ['identity', '/services?cat=Identity'],
    ['finance', '/services?cat=Finance'],
    ['transport', '/services?cat=Transport'],
    ['land', '/services?cat=Land'],
  ])('preserves the existing directory filter for %s', (id, destination) => {
    expect(getHomeCategoryById(id).to).toBe(destination);
  });

  it('renders category names and explanatory copy as a navigable card', () => {
    const category = HOME_CATEGORY_GUIDANCE[0];
    const html = renderToStaticMarkup(<MemoryRouter><HomeCategoryCard category={category} /></MemoryRouter>);
    expect(html).toContain('href="/services?cat=Identity"');
    expect(html).toContain('Identity &amp; Docs');
    expect(html).toContain('proof of identity and address');
    expect(html).toContain('Identity');
    expect(html).toContain('Browse category');
    expect(html).toContain('aria-hidden="true"');
  });

  it('does not render incomplete category records', () => {
    expect(renderToStaticMarkup(<MemoryRouter><HomeCategoryCard category={{ title: 'Missing' }} /></MemoryRouter>)).toBe('');
  });
});
