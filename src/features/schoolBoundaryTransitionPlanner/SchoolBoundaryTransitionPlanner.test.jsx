// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import route from '../../learn/routes/school-boundary-transition-planner.js';
import { STORAGE_KEY } from './storage.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root;
let container;

const find = (selector) => container.querySelector(selector);
const all = (selector) => [...container.querySelectorAll(selector)];

function setValue(el, value) {
  const proto =
    el.tagName === 'TEXTAREA'
      ? HTMLTextAreaElement.prototype
      : el.tagName === 'SELECT'
        ? HTMLSelectElement.prototype
        : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
  act(() => {
    setter.call(el, value);
    el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
  });
}

function clickTab(id) {
  act(() => {
    find(`#tab-${id}`).click();
  });
}

beforeEach(async () => {
  window.localStorage.clear();
  container = document.createElement('div');
  document.body.appendChild(container);
  const { default: Planner } = await route[0].load();
  root = createRoot(container);
  act(() => {
    root.render(
      <MemoryRouter>
        <Planner />
      </MemoryRouter>
    );
  });
});

afterEach(() => {
  if (root) act(() => root.unmount());
  if (container) container.remove();
  root = null;
  container = null;
});

describe('SchoolBoundaryTransitionPlanner UI (#5634)', () => {
  it('renders header, out-of-scope notice, and filters official notices', () => {
    expect(find('h1').textContent).toMatch(/School Boundary Change Notice/i);
    expect(find('[role="note"]').textContent).toMatch(/address-level boundary applicability/i);

    setValue(find('#sbtp-search'), 'Lucknow');
    expect(container.textContent).toContain('BSA-LKO/MLG/2026-205');
    expect(all('article.sbtp-card')).toHaveLength(1);
  });

  it('switches tabs and flags address-level referral in jurisdiction lookup', () => {
    clickTab('lookup');
    setValue(find('#lk-state'), 'MH');
    setValue(find('#lk-district'), 'Pune');
    setValue(find('#lk-block'), 'Haveli');
    setValue(find('#lk-ward'), 'ward-14');
    setValue(find('#lk-address'), 'Opposite temple lane');

    act(() => {
      find('#panel-lookup form').dispatchEvent(
        new Event('submit', { bubbles: true, cancelable: true })
      );
    });

    expect(find('[role="status"]').textContent).toMatch(/Authority Referral Required/i);
  });

  it('scrubs PII in community observations and keeps them isolated locally', () => {
    clickTab('governance');
    setValue(find('#comm-note'), 'Noticeboard contact number 9876543210 posted near main gate.');

    act(() => {
      find('#panel-governance form').dispatchEvent(
        new Event('submit', { bubbles: true, cancelable: true })
      );
    });

    expect(container.textContent).toContain('[REDACTED-PHONE]');
    const saved = window.localStorage.getItem(STORAGE_KEY);
    expect(saved).toContain('[REDACTED-PHONE]');
    expect(saved).not.toContain('9876543210');
  });

  it('renders compare diff, timeline/source health, and clears local data in privacy tab', () => {
    clickTab('compare');
    expect(container.textContent).toContain('Prior vs Revised Order Diff');

    clickTab('timeline');
    expect(container.textContent).toContain('Official Document Version History & Checksums');

    clickTab('privacy');
    expect(container.textContent).toContain('Retention Schedule');
    act(() => {
      find('.sbtp-btn--danger').click();
    });
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
  });
});
