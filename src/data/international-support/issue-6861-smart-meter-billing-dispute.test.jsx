import { describe, expect, it } from 'vitest';
import journey, {
  AUTHORITIES_6861,
  CHECKLIST_GROUPS_6861,
  FRESHNESS_STATUSES_6861,
  buildPreparationSummary_6861,
  validateWorkflowValues_6861,
} from './issue-6861-smart-meter-billing-dispute.js';

describe('Issue #6861 smart-meter-billing-dispute', () => {
  it('exports complete issue metadata and official https links', () => {
    expect(journey.issue).toBe(6861);
    expect(journey.id).toBe('smart-meter-billing-dispute');
    expect(journey.tasks.length).toBeGreaterThanOrEqual(5);
    expect(journey.resources.length).toBeGreaterThanOrEqual(2);
    journey.resources.forEach((resource) => expect(resource.url).toMatch(/^https:\/\//));
    expect(typeof journey.tool).toBe('function');
  });

  it('defines authority matrix, checklist groups, and freshness statuses', () => {
    expect(AUTHORITIES_6861.length).toBeGreaterThanOrEqual(4);
    expect(CHECKLIST_GROUPS_6861.length).toBeGreaterThanOrEqual(3);
    expect(FRESHNESS_STATUSES_6861.length).toBeGreaterThan(0);
  });

  it('validates required workflow fields accurately', () => {
    const missing = validateWorkflowValues_6861({});
    expect(missing.length).toBeGreaterThan(0);

    const complete = {};
    journey.workflow.fields.forEach((field) => {
      if (field.required) {
        complete[field.id] = field.options ? field.options[0] : 'Sample Value';
      }
    });
    expect(validateWorkflowValues_6861(complete)).toEqual([]);
  });

  it('generates a structured, privacy-safe preparation summary', () => {
    const sampleValues = {};
    journey.workflow.fields.forEach((field) => {
      sampleValues[field.id] = field.options ? field.options[0] : 'Test entry';
    });
    const firstGroup = CHECKLIST_GROUPS_6861[0];
    const checked = { [firstGroup.heading + ':0']: true };
    const summary = buildPreparationSummary_6861(sampleValues, checked);

    expect(summary).toContain('Issue: #6861');
    expect(summary).toContain('AUTHORITY & ESCALATION PATHWAY');
    expect(summary).toContain('[x] ' + firstGroup.items[0]);
    expect(summary).toContain('DISCLAIMER');
  });
});
