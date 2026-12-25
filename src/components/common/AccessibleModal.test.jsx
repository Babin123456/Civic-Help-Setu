import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import AccessibleModal from './AccessibleModal';

describe('AccessibleModal layout', () => {
  it('renders a labelled dialog with a readable title and close target', () => {
    const html = renderToStaticMarkup(
      <AccessibleModal isOpen title="Review application evidence" subtitle="Check the uploaded documents before continuing." onClose={() => {}}>
        <p>Modal content</p>
      </AccessibleModal>
    );

    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('aria-labelledby=');
    expect(html).toContain('Review application evidence');
    expect(html).toContain('Close modal dialog');
    expect(html).toContain('overflow-wrap:anywhere');
    expect(html).toContain('Modal content');
  });

  it('renders an optional aligned footer without changing the content slot', () => {
    const html = renderToStaticMarkup(
      <AccessibleModal
        isOpen
        title="Confirm changes"
        onClose={vi.fn()}
        footer={<><button type="button">Cancel</button><button type="button">Save changes</button></>}
      >
        <p>Review the information before saving.</p>
      </AccessibleModal>
    );

    expect(html).toContain('data-modal-footer');
    expect(html).toContain('Cancel');
    expect(html).toContain('Save changes');
    expect(html).toContain('Review the information before saving.');
  });

  it('supports an aria-label when no visible title is supplied', () => {
    const html = renderToStaticMarkup(
      <AccessibleModal isOpen ariaLabel="Service details dialog" onClose={() => {}}>
        <p>Details</p>
      </AccessibleModal>
    );

    expect(html).toContain('aria-label="Service details dialog"');
    expect(html).not.toContain('aria-labelledby=');
  });

  it('renders nothing when closed', () => {
    expect(renderToStaticMarkup(
      <AccessibleModal isOpen={false} title="Hidden dialog" onClose={() => {}}>Hidden</AccessibleModal>
    )).toBe('');
  });
});
