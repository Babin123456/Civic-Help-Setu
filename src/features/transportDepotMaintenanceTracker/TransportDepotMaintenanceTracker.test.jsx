// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import TransportDepotMaintenanceTracker from './TransportDepotMaintenanceTracker.jsx';
import { clearTrackerState } from './storage.js';

describe('TransportDepotMaintenanceTracker UI', () => {
  beforeEach(() => {
    clearTrackerState();
  });

  afterEach(() => {
    cleanup();
    clearTrackerState();
  });

  it('renders disclosures, distinct planned vs active badges, and conflict/stale/unavailable states', () => {
    render(<TransportDepotMaintenanceTracker />);

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: /Public District Public Transport Depot Asset Maintenance/i,
      }),
    ).toBeTruthy();
    expect(screen.getByText(/No Live Status or Official Certification/i)).toBeTruthy();
    expect(screen.getAllByText(/Conflicting sources/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Stale/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Unavailable/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Planned work/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Active work/i).length).toBeGreaterThan(0);
  });

  it('filters directory records and inspects conflicting side-by-side notices', async () => {
    const user = userEvent.setup();
    render(<TransportDepotMaintenanceTracker />);

    await user.selectOptions(screen.getByLabelText(/Source Health/i), 'conflicting');
    expect(screen.getByText(/Koyambedu Feeder Depot Shelter Row B/i)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /View Details/i }));
    expect(screen.getByText(/Conflicting Official Notices Detected/i)).toBeTruthy();
  });

  it('enforces client-side role boundaries on queue, triage, and ingestion tabs', async () => {
    const user = userEvent.setup();
    render(<TransportDepotMaintenanceTracker />);

    // Public viewer cannot see editorial correction queue or run ingestion
    await user.click(screen.getByRole('tab', { name: /Public Corrections/i }));
    expect(screen.getByText(/Switch Preview Role to/i)).toBeTruthy();

    await user.click(screen.getByRole('tab', { name: /Ingestion & Versions/i }));
    expect(screen.getByText(/cannot run ingestion batches/i)).toBeTruthy();

    // Switch to editor role -> ingestion unlocked and executes valid supersession
    await user.selectOptions(screen.getByLabelText(/Preview Role/i), 'editor');
    await user.click(screen.getByRole('button', { name: /Validate & Run Ingestion Batch/i }));
    expect(screen.getByText(/Ingestion Batch Report/i)).toBeTruthy();
    expect(screen.getByText(/Superseded: 1/i)).toBeTruthy();
  });

  it('queues a public correction with automatic PII redaction without modifying official records', async () => {
    const user = userEvent.setup();
    render(<TransportDepotMaintenanceTracker />);

    await user.click(screen.getByRole('tab', { name: /Public Corrections/i }));
    await user.type(
      screen.getByLabelText(/Short Summary/i),
      'Outdated poster displayed at Gate 2',
    );
    await user.type(
      screen.getByLabelText(/Details/i),
      'Passenger: Kiran Nair shared contact 9876543210 regarding old bay board.',
    );
    await user.click(screen.getByRole('button', { name: /Queue Correction Request/i }));
    expect(screen.getByText(/automatically redacted/i)).toBeTruthy();

    await user.selectOptions(screen.getByLabelText(/Preview Role/i), 'reviewer');
    expect(screen.getByText(/Outdated poster displayed at Gate 2/i)).toBeTruthy();
    expect(screen.queryByText(/9876543210/)).toBeNull();
    expect(screen.queryByText(/Kiran Nair/)).toBeNull();
  });
});
