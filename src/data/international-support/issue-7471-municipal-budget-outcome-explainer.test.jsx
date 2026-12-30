import { describe, expect, it } from 'vitest';
import journey, {
  AUTHORITIES_7471,
  CHECKLIST_GROUPS_7471,
  FRESHNESS_STATUSES_7471,
  buildPreparationSummary_7471,
  validateWorkflowValues_7471,
} from './issue-7471-municipal-budget-outcome-explainer.js';

describe('Issue #7471 municipal-budget-outcome-explainer', () => {
  it('exports complete issue metadata and official https links', () => {
    expect(journey.issue).toBe(7471);
    expect(journey.id).toBe('municipal-budget-outcome-explainer');
    expect(journey.tasks.length).toBeGreaterThanOrEqual(5);
    expect(journey.resources.length).toBeGreaterThanOrEqual(2);
    journey.resources.forEach((resource) => expect(resource.url).toMatch(/^https:\/\//));
    expect(typeof journey.tool).toBe('function');
  });

  it('defines authority matrix, checklist groups, and freshness statuses', () => {
    expect(AUTHORITIES_7471.length).toBeGreaterThanOrEqual(4);
    expect(CHECKLIST_GROUPS_7471.length).toBeGreaterThanOrEqual(3);
    expect(FRESHNESS_STATUSES_7471.length).toBeGreaterThan(0);
  });

  it('validates required workflow fields accurately', () => {
    const missing = validateWorkflowValues_7471({});
    expect(missing.length).toBeGreaterThan(0);

    const complete = {};
    journey.workflow.fields.forEach((field) => {
      if (field.required) {
        complete[field.id] = field.options ? field.options[0] : 'Sample Value';
      }
    });
    expect(validateWorkflowValues_7471(complete)).toEqual([]);
  });

  it('generates a structured, privacy-safe preparation summary', () => {
    const sampleValues = {};
    journey.workflow.fields.forEach((field) => {
      sampleValues[field.id] = field.options ? field.options[0] : 'Test entry';
    });
    const firstGroup = CHECKLIST_GROUPS_7471[0];
    const checked = { [firstGroup.heading + ':0']: true };
    const summary = buildPreparationSummary_7471(sampleValues, checked);

    expect(summary).toContain('Issue: #7471');
    expect(summary).toContain('AUTHORITY & ESCALATION PATHWAY');
    expect(summary).toContain('[x] ' + firstGroup.items[0]);
    expect(summary).toContain('DISCLAIMER');
  });
});
