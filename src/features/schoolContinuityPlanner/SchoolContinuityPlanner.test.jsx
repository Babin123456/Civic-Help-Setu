// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { LanguageProvider } from '../../context/LanguageContext.jsx';
import SchoolContinuityPlanner from './SchoolContinuityPlanner.jsx';
import { SCHOOL_CONTINUITY_STORAGE_KEY } from './storage.js';

function renderPlanner() {
  return render(
    <MemoryRouter>
      <LanguageProvider>
        <SchoolContinuityPlanner />
      </LanguageProvider>
    </MemoryRouter>
  );
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('SchoolContinuityPlanner UI (#5478)', () => {
  it('renders non-guarantee notice, privacy banner, rule-layer distinctions, and accessible labels', () => {
    const { container } = renderPlanner();

    expect(
      screen.getByRole('heading', { name: /School Transfer Certificate & Record Continuity Planner/i })
    ).toBeTruthy();
    expect(container.textContent).toContain('never guarantees school admission');
    expect(container.textContent).toContain('Board Rule');
    expect(container.textContent).toContain('State Rule');
    expect(container.textContent).toContain('School Policy');
    expect(container.textContent).toContain('Official primary document linked');
    expect(container.textContent).toContain('Official portal only · exact notice not linked');
    const schoolPolicySource = container.querySelector(
      '[data-testid="rule-source-req_school_subject_availability"]',
    );
    expect(schoolPolicySource.textContent).toContain(
      'No public school policy linked · confirm directly',
    );
    expect(schoolPolicySource.querySelector('a')).toBeNull();

    for (const control of container.querySelectorAll('input, select, textarea')) {
      expect(container.querySelector(`label[for="${control.id}"]`), control.id).toBeTruthy();
    }
    for (const anchor of container.querySelectorAll('a[target="_blank"]')) {
      expect(anchor.rel).toContain('noopener');
      expect(anchor.rel).toContain('noreferrer');
    }
  });

  it('keeps multiple child profiles strictly isolated', () => {
    renderPlanner();

    // Tick first checklist item on Child A
    const checkboxesBefore = screen.getAllByRole('checkbox');
    const firstCheck = checkboxesBefore[0];
    fireEvent.click(firstCheck);
    expect(firstCheck.checked).toBe(true);
    expect(
      screen
        .getAllByRole('progressbar', { name: 'Checklist completion' })
        .map((bar) => bar.getAttribute('aria-valuenow')),
    ).toContain('10');

    // Add Child B via copy route settings
    fireEvent.click(screen.getByRole('button', { name: /Copy route settings to new child/i }));
    expect(
      screen
        .getAllByRole('progressbar', { name: 'Checklist completion' })[0]
        .getAttribute('aria-valuenow'),
    ).toBe('0');

    // Switch back to Child A and confirm progress stayed intact
    fireEvent.click(screen.getByRole('button', { name: /Child A — Class 7/i }));
    expect(
      screen
        .getAllByRole('progressbar', { name: 'Checklist completion' })
        .map((bar) => bar.getAttribute('aria-valuenow')),
    ).toContain('10');
  });

  it('blocks local saving when sensitive data is entered and honors consent-gated purge', () => {
    renderPlanner();

    const saveBtn = screen.getByRole('button', { name: /Save draft locally/i });
    expect(saveBtn.disabled).toBe(true);

    const consentBox = screen.getByLabelText(/Save drafts on this device only/i);
    fireEvent.click(consentBox);
    expect(saveBtn.disabled).toBe(false);

    const notesInput = screen.getByLabelText(/Private Local Notes/i);
    fireEvent.change(notesInput, { target: { value: 'Aadhaar 1234 5678 9012' } });
    expect(screen.getByText(/Sensitive data detected/i)).toBeTruthy();
    expect(saveBtn.disabled).toBe(true);

    fireEvent.change(notesInput, { target: { value: 'Ask principal for syllabus sheet' } });
    expect(saveBtn.disabled).toBe(false);

    fireEvent.click(saveBtn);
    expect(localStorage.getItem(SCHOOL_CONTINUITY_STORAGE_KEY)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Revoke consent & delete all local drafts/i }));
    expect(localStorage.getItem(SCHOOL_CONTINUITY_STORAGE_KEY)).toBeNull();
  });

  it('surfaces name variation flags, subject mapping issues, calendar warnings, and active-child print preview', () => {
    renderPlanner();

    fireEvent.change(screen.getByLabelText(/Reference Format/i), { target: { value: 'A. Sharma' } });
    fireEvent.change(screen.getByLabelText(/TC Format/i), { target: { value: 'Ananya Sharma' } });
    expect(screen.getAllByText(/Initial appears abbreviated/i).length).toBeGreaterThan(0);

    fireEvent.change(screen.getByLabelText(/Origin Subject/i), { target: { value: 'Sanskrit' } });
    fireEvent.change(screen.getByLabelText(/Mapping Status/i), { target: { value: 'unavailable_at_destination' } });
    fireEvent.click(screen.getByRole('button', { name: /Add subject/i }));
    expect(screen.getAllByText(/unavailable at destination/i).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: /Show print preview/i }));
    expect(screen.getByText(/PUBLIC SCHOOL TRANSFER CERTIFICATE & RECORD CONTINUITY CHECKLIST/i)).toBeTruthy();
    expect(screen.getByText(/only the active child profile/i)).toBeTruthy();
  });

  it('filters requirement cards by Board Rule, State Rule, and School Policy', () => {
    const { container } = renderPlanner();

    fireEvent.click(screen.getByRole('button', { name: /^School Policy$/i }));
    const rulesSection = container.querySelector('[aria-labelledby="scp-rules-heading"]');
    expect(rulesSection.textContent).toContain('Individual school admission window');
    expect(rulesSection.textContent).not.toContain('UDISE+ student record release');
  });

  it('shows multilingual guidance and explicit English fallback notice in Hindi', () => {
    localStorage.setItem('civicbridge_lang', 'hi');
    renderPlanner();

    expect(
      screen.getByRole('heading', { name: /स्कूल ट्रांसफर सर्टिफिकेट और शैक्षणिक रिकॉर्ड निरंतरता योजनाकार/i })
    ).toBeTruthy();
    expect(screen.getByText(/सत्यापित अनुवाद उपलब्ध न होने/i)).toBeTruthy();
  });
});
