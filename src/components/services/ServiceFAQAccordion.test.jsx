import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import ServiceFAQAccordion from './ServiceFAQAccordion';

vi.mock('../../services/faqService', () => ({
  getFaqsForService: () => [{
    id: 'faq-access',
    question: 'How do I check the application status?',
    answer: 'Use the official department tracking page.',
    category: 'Applications',
  }, {
    id: 'faq-documents',
    question: 'Which documents should I prepare?',
    answer: 'Check the official checklist before applying.',
    category: 'Documents',
  }],
  voteFaqHelpful: () => ({}),
  getUserFaqVotes: () => ({}),
}));

describe('ServiceFAQAccordion accessibility', () => {
  it('exposes each question as a keyboard-operable disclosure control', () => {
    const html = renderToStaticMarkup(
      <ServiceFAQAccordion service={{ name: 'Test service' }} />
    );

    expect(html).toContain('role="button"');
    expect(html).toContain('tabindex="0"');
    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain('aria-controls="faq-answer-faq-access"');
    expect(html).toContain('aria-label="Collapse answer: How do I check the application status?"');
    expect(html).toContain('View answer');
    expect(html).toContain('Hide answer');
  });

  it('associates the expanded answer region with its question', () => {
    const html = renderToStaticMarkup(
      <ServiceFAQAccordion service={{ name: 'Test service' }} />
    );

    expect(html).toContain('id="faq-answer-faq-access"');
    expect(html).toContain('role="region"');
    expect(html).toContain('Answer: How do I check the application status?');
    expect(html).toContain('Use the official department tracking page.');
  });
});
