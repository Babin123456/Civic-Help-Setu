import { describe, expect, it } from 'vitest';
import journey, {
  AUTHORITIES_6852,
  CHECKLIST_GROUPS_6852,
  FRESHNESS_STATUSES_6852,
  buildPreparationSummary_6852,
  validateWorkflowValues_6852,
} from './issue-6852-pension-disbursement-reconciliation.js';

describe('Issue #6852 pension-disbursement-reconciliation', () => {
  it('exports complete issue metadata and official https links', () => {
    expect(journey.issue).toBe(6852);
    expect(journey.id).toBe('pension-disbursement-reconciliation');
    expect(journey.tasks.length).toBeGreaterThanOrEqual(5);
    expect(journey.resources.length).toBeGreaterThanOrEqual(2);
    journey.resources.forEach((resource) => expect(resource.url).toMatch(/^https:\/\//));
    expect(typeof journey.tool).toBe('function');
  });

  it('defines authority matrix, checklist groups, and freshness statuses', () => {
    expect(AUTHORITIES_6852.length).toBeGreaterThanOrEqual(4);
    expect(CHECKLIST_GROUPS_6852.length).toBeGreaterThanOrEqual(3);
    expect(FRESHNESS_STATUSES_6852.length).toBeGreaterThan(0);
  });

  it('validates required workflow fields accurately', () => {
    const missing = validateWorkflowValues_6852({});
    expect(missing.length).toBeGreaterThan(0);

    const complete = {};
    journey.workflow.fields.forEach((field) => {
      if (field.required) {
        complete[field.id] = field.options ? field.options[0] : 'Sample Value';
      }
    });
    expect(validateWorkflowValues_6852(complete)).toEqual([]);
  });

  it('generates a structured, privacy-safe preparation summary', () => {
    const sampleValues = {};
    journey.workflow.fields.forEach((field) => {
      sampleValues[field.id] = field.options ? field.options[0] : 'Test entry';
    });
    const firstGroup = CHECKLIST_GROUPS_6852[0];
    const checked = { [firstGroup.heading + ':0']: true };
    const summary = buildPreparationSummary_6852(sampleValues, checked);

    expect(summary).toContain('Issue: #6852');
    expect(summary).toContain('AUTHORITY & ESCALATION PATHWAY');
    expect(summary).toContain('[x] ' + firstGroup.items[0]);
    expect(summary).toContain('DISCLAIMER');
  });
});
