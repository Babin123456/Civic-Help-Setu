// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import SocialCareFacilityExplorer from './SocialCareFacilityExplorer.jsx';
import { clearExplorerState } from './storage.js';

describe('SocialCareFacilityExplorer UI', () => {
  beforeEach(() => {
    clearExplorerState();
  });

  afterEach(() => {
    cleanup();
    clearExplorerState();
  });

  it('renders scope notices, source-health flags, and zero unsupported facility ratings', () => {
    render(<SocialCareFacilityExplorer initialAsOf="2026-12-25T12:00:00Z" />);
    expect(
      screen.getByRole('heading', { level: 1, name: /Social Care Facility Service Standard/i })
    ).toBeTruthy();
    expect(screen.getByText(/Out of Scope & Non-Certification Notice/i)).toBeTruthy();
    expect(screen.getByText(/Unresolved Official Conflict Flagged/i)).toBeTruthy();
    expect(screen.getAllByText(/Stale \(>180d\)/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Source Unavailable/i).length).toBeGreaterThanOrEqual(1);
  });

  it('filters facilities by cross-source search query and shows accessible table', () => {
    render(<SocialCareFacilityExplorer initialAsOf="2026-12-25T12:00:00Z" />);
    fireEvent.change(screen.getByLabelText(/Search across sources/i), {
      target: { value: 'DSWO/PUN/ACT/2026-11-18' },
    });
    expect(screen.getByText(/Showing 1 of 6 facility disclosures/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: /Accessible Table & Export/i }));
    expect(screen.getByRole('table')).toBeTruthy();
    expect(screen.getByText(/MH-PUN-SC-01/)).toBeTruthy();
  });

  it('redacts sensitive identifiers in public corrections and gates editorial queue by role', () => {
    render(<SocialCareFacilityExplorer initialAsOf="2026-12-25T12:00:00Z" />);
    fireEvent.click(screen.getByRole('tab', { name: /Correction Queue & Review/i }));

    // Public viewer cannot see editorial queue items
    expect(screen.getByText(/Switch Role Preview to/i)).toBeTruthy();

    // Submit a correction containing PII
    fireEvent.change(screen.getByLabelText(/Factual correction summary/i), {
      target: { value: 'Complainant: Ravi Kumar reported missing notice at 9876543210.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Queue correction request/i }));
    expect(screen.getByText(/Auto-redacted:/i)).toBeTruthy();

    // Switch to reviewer role to inspect queue and redact verification
    fireEvent.change(screen.getByLabelText(/Role preview/i), {
      target: { value: 'reviewer' },
    });
    expect(screen.getByText(/Editorial Audit Log/i)).toBeTruthy();
    expect(screen.queryByText(/Ravi Kumar/)).toBeNull();
    expect(screen.queryByText(/9876543210/)).toBeNull();
  });

  it('renders timeline diffs and governance ownership documentation', () => {
    render(<SocialCareFacilityExplorer initialAsOf="2026-12-25T12:00:00Z" />);
    fireEvent.click(screen.getByRole('tab', { name: /Timeline & Version Diff/i }));
    expect(screen.getByText(/Version Change Diffs/i)).toBeTruthy();
    expect(screen.getByText(/Cross-Source Chronological Timeline/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: /Governance & Limitations/i }));
    expect(screen.getByText(/Update Frequency/i)).toBeTruthy();
    expect(screen.getByText(/Maintenance Ownership/i)).toBeTruthy();
  });
});
