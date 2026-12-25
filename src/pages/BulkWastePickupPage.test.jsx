// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import process from 'node:process';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import BulkWastePickupPage from './BulkWastePickupPage.jsx';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    clear: () => map.clear(),
  };
}

let root;
let host;

function mountPage(props = {}) {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => {
    root.render(
      <MemoryRouter>
        <BulkWastePickupPage todayIso="2026-12-18" {...props} />
      </MemoryRouter>
    );
  });
}

function setFieldValue(el, value) {
  act(() => {
    const proto =
      el.tagName === 'SELECT'
        ? HTMLSelectElement.prototype
        : el.tagName === 'TEXTAREA'
          ? HTMLTextAreaElement.prototype
          : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
    el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
  });
}

function clickButton(label) {
  const btn = [...host.querySelectorAll('button')].find((b) => b.textContent.includes(label));
  expect(btn, `Expected button containing "${label}"`).toBeTruthy();
  act(() => {
    btn.click();
  });
  return btn;
}

describe('BulkWastePickupPage (#3595)', () => {
  let storage;

  beforeEach(() => {
    storage = createMemoryStorage();
  });

  afterEach(() => {
    if (root) act(() => root.unmount());
    if (host) host.remove();
    root = null;
    host = null;
  });

  it('renders safety warning, unconfirmed service indicator, and accessible landmarks/labels', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <BulkWastePickupPage todayIso="2026-12-18" storage={storage} />
      </MemoryRouter>
    );

    expect((html.match(/<h1/g) || []).length).toBe(1);
    expect(html).toContain('Do Not Leave Items on Footpaths or Emergency Access Routes');
    expect(html).toContain('Unconfirmed — Verify Locally');
    expect(html).toContain('Charges Unconfirmed');
    expect(html).toContain('for="bw-locality-select"');
    expect(html).toContain('for="bw-booking-ref"');
    expect(html).toContain('for="bw-scheduled-date"');
    expect((html.match(/aria-live="polite"/g) || []).length).toBeGreaterThanOrEqual(2);
  });

  it('allows configuring a verified locality and clearly marks blank charges as unconfirmed', () => {
    mountPage({ storage });

    clickButton('Configure Verified Locality Rules');
    setFieldValue(host.querySelector('#cfg-locality-name'), 'Indore IMC — Zone 3');
    setFieldValue(host.querySelector('#cfg-authority-name'), 'Indore Municipal Corporation');
    setFieldValue(host.querySelector('#cfg-service-status'), 'available');
    setFieldValue(host.querySelector('#cfg-source-url'), 'https://indore.nic.in/bulk-waste');
    setFieldValue(host.querySelector('#cfg-booking-channel'), 'IMC 311 Official Portal');

    clickButton('Save Locality Configuration');
    expect(host.textContent).toContain('Indore IMC — Zone 3');
    expect(host.textContent).toContain('Verified Local Rules');
    expect(host.textContent).toContain('Charges unconfirmed');
  });

  it('supports saving checklist, printing checklist, and copying text summary', () => {
    const onPrint = vi.fn();
    mountPage({ storage, onPrint });

    const firstCheckbox = host.querySelector('.bw-checklist input[type="checkbox"]');
    act(() => {
      firstCheckbox.click();
    });

    clickButton('Save Checklist');
    expect(host.textContent).toContain('saved locally in this browser');

    clickButton('Print Checklist');
    expect(onPrint).toHaveBeenCalledTimes(1);
    expect(host.querySelector('#bw-printable-summary').value).toContain(
      'NEVER leave items on footpaths, drains, or emergency access routes'
    );
  });

  it('enforces validation & PII guards, records booking reference, and tracks missed-pickup follow-up', () => {
    mountPage({ storage });

    // Submit empty form -> shows alert errors
    clickButton('Record Booking Reference');
    expect(host.querySelectorAll('.bw-error-list[role="alert"] li').length).toBeGreaterThanOrEqual(3);

    // Fill valid booking details
    setFieldValue(host.querySelector('#bw-booking-ref'), 'BBMP-BW-2026-15');
    setFieldValue(host.querySelector('#bw-scheduled-date'), '2026-12-20');
    const firstCatCheckbox = host.querySelector('.bw-checkbox-group input[type="checkbox"]');
    act(() => {
      firstCatCheckbox.click();
    });
    expect(firstCatCheckbox.checked).toBe(true);
    expect(firstCatCheckbox.parentElement.classList.contains('is-selected')).toBe(true);
    expect(firstCatCheckbox.getAttribute('aria-label')).toContain('Include');
    act(() => {
      firstCatCheckbox.click();
    });
    expect(firstCatCheckbox.checked).toBe(false);
    expect(firstCatCheckbox.parentElement.classList.contains('is-selected')).toBe(false);
    act(() => {
      firstCatCheckbox.click();
    });
    const safetyBox = [...host.querySelectorAll('input[type="checkbox"]')].find((el) =>
      el.parentElement.textContent.includes('I confirm items will NOT be left on footpaths')
    );
    act(() => {
      safetyBox.click();
    });

    clickButton('Record Booking Reference');
    expect(host.textContent).toContain('Ref: BBMP-BW-2026-15');

    // Transition to missed pickup and log follow-up
    const missedInput = host.querySelector('input[id^="miss-"]');
    setFieldValue(missedInput, 'Pickup vehicle did not arrive during scheduled slot.');
    clickButton('Report Missed Pickup');
    expect(host.textContent).toContain('Missed Pickup');

    const followUpInput = host.querySelector('input[id^="fup-"]');
    setFieldValue(followUpInput, 'GRV-2026-440');
    clickButton('Log Follow-Up Ticket');
    expect(host.textContent).toContain('Follow-Up Filed');
    expect(host.textContent).toContain('GRV-2026-440');

    const noticeText = host.querySelector('textarea[id^="notice-"]').value;
    expect(noticeText).toContain('BBMP-BW-2026-15');
    expect(noticeText).toContain('GRV-2026-440');
  });

  it('rejects sensitive PII in booking notes with an alert', () => {
    mountPage({ storage });

    setFieldValue(host.querySelector('#bw-booking-ref'), 'BW-2026-0099');
    setFieldValue(host.querySelector('#bw-scheduled-date'), '2026-12-20');
    setFieldValue(host.querySelector('#bw-booking-notes'), 'Call me on 9876543210');
    const firstCatCheckbox = host.querySelector('.bw-checkbox-group input[type="checkbox"]');
    act(() => {
      firstCatCheckbox.click();
    });
    const safetyBox = [...host.querySelectorAll('input[type="checkbox"]')].find((el) =>
      el.parentElement.textContent.includes('I confirm items will NOT be left on footpaths')
    );
    act(() => {
      safetyBox.click();
    });

    clickButton('Record Booking Reference');
    const alerts = host.querySelectorAll('.bw-error-list[role="alert"] li');
    expect(alerts.length).toBeGreaterThanOrEqual(1);
    expect(host.textContent).toContain('Do not store personal phone numbers');
  });

  it('includes responsive mobile layout and print stylesheet rules', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/pages/BulkWastePickupPage.css'), 'utf8');
    expect(css).toContain('@media (max-width: 640px)');
    expect(css).toContain('@media print');
    expect(css).toContain('.no-print');
    expect(css).toContain('focus-visible');
  });
});
