// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import UniversityAffiliationExplorer from './UniversityAffiliationExplorer.jsx';
import { clearPersistedState } from './storage.js';

describe('UniversityAffiliationExplorer UI', () => {
  beforeEach(() => {
    clearPersistedState();
  });

  afterEach(() => {
    cleanup();
    clearPersistedState();
  });

  it('renders non-accreditation notice, accessible table, and visibly distinguishes health states', () => {
    render(<UniversityAffiliationExplorer />);

    expect(
      screen.getByRole('heading', {
        name: /State Public University Affiliation Renewal & Course Approval History Explorer/i,
      })
    ).toBeTruthy();
    expect(screen.getByRole('note').textContent).toContain('accredit');
    expect(screen.getByText(/Non-accreditation notice/i)).toBeTruthy();

    const table = screen.getByRole('table', {
      name: /Institution–course affiliation and regulator approval records/i,
    });
    expect(table).toBeTruthy();
    expect(within(table).getByText('HEALTHY')).toBeTruthy();
    expect(within(table).getByText('CONFLICTING')).toBeTruthy();
    expect(within(table).getByText('STALE')).toBeTruthy();
    expect(within(table).getByText('UNAVAILABLE')).toBeTruthy();
  });

  it('filters records by order number and displays side-by-side conflict alert', () => {
    render(<UniversityAffiliationExplorer />);

    const search = screen.getByLabelText(/Search college, course, order/i);
    fireEvent.change(search, { target: { value: 'CORR-77' } });

    const rows = screen.getAllByRole('row');
    expect(rows.some((r) => r.textContent.includes('Malnad Government Engineering Institute'))).toBe(true);
    expect(screen.getByRole('alert').textContent).toContain('Active Official Source Conflict');
  });

  it('enforces role boundaries on correction queue and ingestion actions', () => {
    render(<UniversityAffiliationExplorer />);

    // Public viewer cannot see editorial queue
    fireEvent.click(screen.getByRole('tab', { name: /Corrections & Review Queue/i }));
    expect(screen.getByText(/Queue visibility requires/i)).toBeTruthy();

    // Switch role to Editor
    fireEvent.change(screen.getByLabelText(/Editorial Permission Preview Role/i), {
      target: { value: 'editor' },
    });
    expect(screen.getAllByText(/cor-seed-001/).length).toBeGreaterThanOrEqual(1);

    // Submit a sanitized correction containing PII
    fireEvent.change(screen.getByLabelText(/Issue Summary/i), {
      target: { value: 'Missing 2026 renewal circular; email learner@example.com for PDF note.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Queue Correction Request/i }));
    expect(screen.getByText(/Official records were NOT modified/i)).toBeTruthy();
    expect(screen.getByText(/REDACTED_EMAIL/i)).toBeTruthy();

    // Run ingestion batch as Editor
    fireEvent.click(screen.getByRole('tab', { name: /Ingestion & Exports/i }));
    const ingestBtn = screen.getByRole('button', { name: /Run Sample Ingestion Batch/i });
    expect(ingestBtn.disabled).toBe(false);
    fireEvent.click(ingestBtn);
    expect(screen.getByText(/Batch summary:/i)).toBeTruthy();
  });
});
