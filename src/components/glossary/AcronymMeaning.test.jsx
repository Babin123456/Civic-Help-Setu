import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import AcronymMeaning from './AcronymMeaning';

describe('AcronymMeaning', () => {
  it('separates a plain-language meaning from the expanded form', () => {
    const html = renderToStaticMarkup(<AcronymMeaning entry={{
      acronym: 'NOC',
      expandedForm: 'No Objection Certificate',
      plainLanguageExplanation: 'A letter confirming that an authority has no objection.',
    }} />);
    expect(html).toContain('In everyday language:');
    expect(html).toContain('A letter confirming that an authority has no objection.');
  });

  it('renders optional examples and related terms only when supplied', () => {
    const html = renderToStaticMarkup(<AcronymMeaning entry={{
      plainLanguageExplanation: 'A short explanation.',
      examples: ['A bank letter'],
      relatedTerms: ['NOC'],
    }} />);
    expect(html).toContain('Example');
    expect(html).toContain('A bank letter');
    expect(html).toContain('Related terms:');
    expect(html).toContain('aria-label="Plain-language definition"');
    expect(html).toContain('aria-label="Examples"');
    expect(html).toContain('border-inline-start:3px solid var(--accent-main)');
  });

  it('does not invent missing examples or meanings', () => {
    expect(renderToStaticMarkup(<AcronymMeaning entry={{ acronym: 'XYZ' }} />)).toBe('');
    const html = renderToStaticMarkup(<AcronymMeaning entry={{ plainLanguageExplanation: 'Only supplied meaning.' }} />);
    expect(html).not.toContain('Example');
    expect(html).not.toContain('Related terms');
  });

  it('filters empty optional entries and preserves the curated explanation', () => {
    const html = renderToStaticMarkup(<AcronymMeaning entry={{
      plainLanguageExplanation: 'An authority-issued record used in an application.',
      examples: ['', '  ', 'A signed letter'],
      relatedTerms: [null, 'Proof of identity'],
    }} />);
    expect(html).toContain('An authority-issued record used in an application.');
    expect(html).toContain('A signed letter');
    expect(html).toContain('Proof of identity');
    expect(html).not.toContain('<li></li>');
  });

  it('keeps a long supplied definition readable without truncating it', () => {
    const explanation = 'A carefully reviewed civic definition. '.repeat(12);
    const html = renderToStaticMarkup(<AcronymMeaning entry={{ plainLanguageExplanation: explanation }} />);
    expect(html).toContain(explanation);
    expect(html).toContain('max-width:72ch');
  });

});