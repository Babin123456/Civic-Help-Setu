// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import ShelterPreparednessTracker from './ShelterPreparednessTracker.jsx';
import { clearTrackerState } from './storage.js';

describe('ShelterPreparednessTracker UI', () => {
  beforeEach(() => {
    clearTrackerState();
  });

  afterEach(() => {
    cleanup();
    clearTrackerState();
  });

  it('displays non-certification banner, layer badges, and side-by-side conflicts', () => {
    render(<ShelterPreparednessTracker initialAsOf="2026-12-25T12:00:00Z" />);
    expect(
      screen.getByText(/Out of Scope & Non-Certification Notice/i)
    ).toBeTruthy();
    expect(screen.getAllByText(/Conflicting Official Disclosures/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Analia Multipurpose Cyclone Shelter/i)).toBeTruthy();
  });

  it('filters facilities by search query and conflict toggle', () => {
    render(<ShelterPreparednessTracker initialAsOf="2026-12-25T12:00:00Z" />);
    const search = screen.getByLabelText(/Search facility, action, or document/i);
    fireEvent.change(search, { target: { value: 'Aluva' } });
    expect(screen.getByText(/Aluva Town Community Relief Hall/i)).toBeTruthy();
    expect(screen.queryByText(/Analia Multipurpose Cyclone Shelter/i)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Reset filters/i }));
    fireEvent.click(screen.getByLabelText(/Conflicting disclosures only/i));
    expect(screen.getByText(/Vedaranyam Coastal Cyclone Shelter/i)).toBeTruthy();
    expect(screen.queryByText(/Aluva Town Community Relief Hall/i)).toBeNull();
  });

  it('navigates across timelines, comparison, sources, editorial review, and exports', () => {
    render(<ShelterPreparednessTracker initialAsOf="2026-12-25T12:00:00Z" />);

    fireEvent.click(screen.getByRole('tab', { name: /Timelines/i }));
    expect(screen.getByText(/Inspection-to-Verification Timeline/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: /Comparison Table/i }));
    expect(screen.getByText(/Factual Counts Only/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: /Sources & Health/i }));
    expect(screen.getByText(/Archived Version History Diffs/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: /Editorial Review & Corrections/i }));
    expect(screen.getByText(/Active Contradictions Editorial Review/i)).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Preview Role/i), {
      target: { value: 'reviewer' },
    });
    expect(screen.getByText(/Editorial Audit Log/i)).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Summary \(no personal data\)/i), {
      target: { value: 'Evacuee: Mr. Ravi Sen phone 9876543210 reported issue' },
    });
    expect(screen.getByText(/Sensitive content detected/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Submit to Editorial Queue/i }));
    expect(screen.getByText(/automatically placed in redacted_hold/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: /Accessible Exports/i }));
    expect(screen.getByText(/Accessible Text Summary Preview/i)).toBeTruthy();
  });
});
