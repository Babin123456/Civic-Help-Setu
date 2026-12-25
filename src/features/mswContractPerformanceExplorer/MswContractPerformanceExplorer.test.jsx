// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import routes from '../../learn/routes/msw-contract-performance-explorer.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root;
let container;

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

function clickButtonByText(text) {
  const btn = [...container.querySelectorAll('button')].find((el) =>
    el.textContent.trim().includes(text),
  );
  if (!btn) throw new Error(`Button not found: ${text}`);
  act(() => {
    btn.click();
  });
}

async function mountExplorer() {
  const mod = await routes[0].load();
  const Component = mod.default;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(
      <MemoryRouter>
        <Component />
      </MemoryRouter>,
    );
  });
}

describe('MswContractPerformanceExplorer interactive UI (#5635)', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    if (root) {
      act(() => root.unmount());
      root = null;
    }
    if (container) {
      container.remove();
      container = null;
    }
  });

  it('filters contracts, switches tabs, and validates ingestion payloads', async () => {
    await mountExplorer();

    expect(container.textContent).toContain('Out of scope: No official certification');
    expect(container.textContent).toContain('PMC/SWM/PROC/2024/01');

    setValue(container.querySelector('#msw-state'), 'Karnataka');
    expect(container.textContent).toContain('BBMP/SWM/MRF/2023/02');
    expect(container.textContent).not.toContain('PMC/SWM/PROC/2024/01');

    clickButtonByText('Reset filters');
    clickButtonByText('Comparison Table');
    expect(container.textContent).toContain('Target vs Official Disclosure vs Inspection Comparison Table');
    expect(container.textContent).toContain('TPD');

    clickButtonByText('Source Health & Ingestion');
    expect(container.textContent).toContain('SHA-256 checksum coverage');

    setValue(
      container.querySelector('#ing-json'),
      JSON.stringify({ id: 'bad-1', verdict: 'pass', provenance: 'official' }),
    );
    clickButtonByText('Validate Payload');
    expect(container.textContent).toContain('Result: REJECTED');
  });

  it('keeps community submissions separate with PII redaction, transitions editorial reviews, and clears local state', async () => {
    await mountExplorer();

    clickButtonByText('Community Submissions');
    setValue(container.querySelector('#obs-summary'), 'Dust observed near gate. Call 9876543210.');
    act(() => {
      container.querySelector('#panel-community form').dispatchEvent(
        new Event('submit', { bubbles: true, cancelable: true }),
      );
    });
    expect(container.textContent).toContain('PII redactions applied');
    expect(container.textContent).not.toContain('9876543210');

    clickButtonByText('Editorial Review & Corrections');
    clickButtonByText('Mark: Correction Accepted');
    expect(container.textContent).toContain('Correction Accepted');

    clickButtonByText('Privacy, Security & Retention');
    clickButtonByText('Clear All Local Browser Drafts');
    expect(window.localStorage.getItem('civicbridge_msw_contract_explorer_v1')).toBeNull();
  });
});
