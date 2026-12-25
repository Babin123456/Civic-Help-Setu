// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import routes from '../../learn/routes/construction-dust-control-hub.js';
import DustControlHub from './DustControlHub.jsx';
import { createCoordinationReport } from './engine.js';

const REF_DATE = '2026-12-25';
let root;
let host;

afterEach(() => {
  if (root) act(() => root.unmount());
  if (host) host.remove();
  root = null;
  host = null;
  vi.unstubAllGlobals();
});

async function mountHub(props = {}) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root.render(
      <MemoryRouter>
        <DustControlHub referenceDate={REF_DATE} initialReports={[]} {...props} />
      </MemoryRouter>,
    );
  });
  return host;
}

function setInputValue(node, value) {
  const proto =
    node.tagName === 'TEXTAREA'
      ? HTMLTextAreaElement.prototype
      : node.tagName === 'SELECT'
        ? HTMLSelectElement.prototype
        : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  act(() => {
    if (setter) setter.call(node, value);
    else node.value = value;
    node.dispatchEvent(new Event('input', { bubbles: true }));
    node.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

function clickButton(container, labelPattern) {
  const btn = [...container.querySelectorAll('button')].find((b) =>
    labelPattern.test(b.textContent || ''),
  );
  if (!btn) throw new Error(`Button matching ${labelPattern} not found`);
  act(() => {
    btn.click();
  });
  return btn;
}

describe('DustControlHub UI', () => {
  it('registers a valid lazy route at construction-dust-control-hub', async () => {
    expect(routes).toHaveLength(1);
    expect(routes[0].path).toBe('construction-dust-control-hub');
    const mod = await routes[0].load();
    expect(typeof mod.default).toBe('function');
  });

  it('displays multi-agency provenance, stale advisory warning, and disables party naming for observations', async () => {
    const el = await mountHub();

    expect(el.querySelector('h1').textContent).toContain('Municipal Construction Dust Control');
    expect(el.querySelector('[data-testid="multi-agency-notice"]')).not.toBeNull();
    expect(el.querySelectorAll('[data-testid="authority-card"]').length).toBeGreaterThanOrEqual(2);
    expect(el.querySelector('[data-testid="stale-advisory-banner"]')).not.toBeNull();

    expect(el.querySelector('#dust-party')).toBeNull();
    expect(el.textContent).toContain('Responsible-party names are not collected');
  });

  it('supports low-bandwidth mode by hiding the file picker and enforcing text-only evidence', async () => {
    const el = await mountHub();

    expect(el.querySelector('#dust-file-meta')).not.toBeNull();
    act(() => {
      el.querySelector('#dust-low-bw').click();
    });
    expect(el.querySelector('#dust-file-meta')).toBeNull();
    expect(el.querySelector('[data-testid="low-bw-note"]')).not.toBeNull();
    expect(el.querySelector('#dust-evidence-type').value).toBe('Text-only note (low bandwidth)');
  });

  it('saves an anonymized report, flags duplicates on re-entry, and tracks repeat observation follow-up', async () => {
    const el = await mountHub();

    setInputValue(el.querySelector('#dust-landmark'), 'Near Central Park North Gate');
    setInputValue(el.querySelector('#dust-ward'), 'Ward 5');
    setInputValue(el.querySelector('#dust-date'), '2026-12-20');
    setInputValue(
      el.querySelector('#dust-description'),
      'Loose soil pile observed uncovered near the pedestrian footpath.',
    );

    clickButton(el, /Save anonymized report locally/i);

    expect(el.querySelector('[data-testid="metric-observations"]').textContent).toBe('1');
    expect(el.querySelector('[data-testid="metric-readings"]').textContent).toBe('0');
    expect(el.querySelector('[data-testid="metric-notices"]').textContent).toBe('0');
    expect(el.querySelector('[data-testid="report-card"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="summary-preview"]').textContent).toContain('ANONYMIZED');

    // Re-enter same landmark, ward, date, and category -> duplicate alert must appear
    setInputValue(el.querySelector('#dust-landmark'), 'Near Central Park North Gate');
    setInputValue(el.querySelector('#dust-ward'), 'Ward 5');
    setInputValue(el.querySelector('#dust-date'), '2026-12-20');
    setInputValue(
      el.querySelector('#dust-description'),
      'Loose soil pile observed uncovered near the pedestrian footpath.',
    );
    expect(el.querySelector('[data-testid="duplicate-warning"]')).not.toBeNull();

    // Add a repeat observation on a later date in the timeline
    const card = el.querySelector('[data-testid="report-card"]');
    setInputValue(card.querySelector('input[type="date"]'), '2026-12-24');
    setInputValue(card.querySelector('select'), 'Repeat observation');
    setInputValue(card.querySelector('input[type="text"]'), 'Soil pile remains uncovered after rain.');
    clickButton(card, /Add timeline update/i);

    expect(el.querySelector('[data-testid="metric-repeat-sites"]').textContent).toBe('1');
    expect(card.textContent).toContain('Repeat site (2 days)');
  });

  it('rejects home address leakage directly in the form with an accessible alert', async () => {
    const existing = createCoordinationReport(
      {
        jurisdiction: 'DL',
        ward: 'Ward 2',
        landmark: 'Main Bazaar Corner',
        observationDate: '2026-12-19',
        categoryId: 'debris_spill',
        description: 'Rubble observed along the public drain grate outside market.',
      },
      [],
      { today: REF_DATE },
    ).report;

    const el = await mountHub({ initialReports: [existing] });

    setInputValue(el.querySelector('#dust-landmark'), 'My home Flat No 9');
    setInputValue(el.querySelector('#dust-description'), 'Dust observed from balcony near the corner.');
    clickButton(el, /Save anonymized report locally/i);

    expect(el.querySelector('[data-testid="form-errors"]').textContent).toMatch(/home address/i);
  });
});
