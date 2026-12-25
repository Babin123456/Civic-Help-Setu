// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import WaterSupplyCapitalWorksExplorer from './WaterSupplyCapitalWorksExplorer.jsx';
import { clearExplorerState } from './storage.js';

describe('WaterSupplyCapitalWorksExplorer UI', () => {
  beforeEach(() => {
    clearExplorerState();
  });

  afterEach(() => {
    cleanup();
    clearExplorerState();
  });

  it('renders out-of-scope notice, distinct stage table, and conflict view', () => {
    render(<WaterSupplyCapitalWorksExplorer initialAsOf="2026-12-25T12:00:00Z" />);

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: /Public District Water Supply Capital Works/i,
      })
    ).toBeTruthy();
    expect(screen.getByText(/Out of Scope & Non-Certification Notice/i)).toBeTruthy();
    expect(screen.getByText(/Physical Completion/i)).toBeTruthy();
    expect(screen.getByText(/Household Connection Phase/i)).toBeTruthy();
    expect(screen.getByText(/Conflicting Sources/i)).toBeTruthy();

    // Select conflicting project (Ward 28) and verify side-by-side claims render
    const viewButtons = screen.getAllByRole('button', { name: /View Graph/i });
    expect(viewButtons.length).toBeGreaterThan(0);

    fireEvent.change(screen.getByLabelText(/Source Health/i), {
      target: { value: 'conflicting' },
    });
    expect(screen.getByText(/Ward 28 Secondary Distribution Loop/i)).toBeTruthy();
    expect(screen.getByText(/1420/)).toBeTruthy();
    expect(screen.getByText(/980/)).toBeTruthy();
  });

  it('enforces role boundaries on correction queue and ingestion controls', () => {
    render(<WaterSupplyCapitalWorksExplorer initialAsOf="2026-12-25T12:00:00Z" />);

    // Public viewer cannot run ingestion
    fireEvent.click(screen.getByRole('tab', { name: /Source Health & Traceability/i }));
    const ingestBtn = screen.getByRole('button', { name: /Run Validated Sample Ingestion Batch/i });
    expect(ingestBtn.disabled).toBe(true);

    // Public viewer cannot inspect full correction queue
    fireEvent.click(screen.getByRole('tab', { name: /Public Corrections/i }));
    expect(screen.getByText(/cannot inspect the full review queue/i)).toBeTruthy();

    // Submit a correction containing sensitive info and verify redaction message
    fireEvent.change(screen.getByLabelText(/Short Summary/i), {
      target: { value: 'Missing notice for Consumer No: CA-998877 in Ward 14' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Queue Correction Request/i }));
    expect(screen.getByRole('status').textContent).toMatch(/automatically redacted/i);

    // Switch to Reviewer role preview and verify triage controls appear
    fireEvent.change(screen.getByLabelText(/Editorial Role Preview/i), {
      target: { value: 'reviewer' },
    });
    expect(screen.getAllByRole('button', { name: /Verify Draft/i }).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Editorial Audit Log/i)).toBeTruthy();
  });
});
