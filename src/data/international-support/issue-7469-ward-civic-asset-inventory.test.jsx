import { describe, expect, it } from 'vitest';
import journey, {
  AUTHORITIES_7469,
  CHECKLIST_GROUPS_7469,
  FRESHNESS_STATUSES_7469,
  buildPreparationSummary_7469,
  validateWorkflowValues_7469,
} from './issue-7469-ward-civic-asset-inventory.js';

describe('Issue #7469 ward-civic-asset-inventory', () => {
  it('exports complete issue metadata and official https links', () => {
    expect(journey.issue).toBe(7469);
    expect(journey.id).toBe('ward-civic-asset-inventory');
    expect(journey.tasks.length).toBeGreaterThanOrEqual(5);
    expect(journey.resources.length).toBeGreaterThanOrEqual(2);
    journey.resources.forEach((resource) => expect(resource.url).toMatch(/^https:\/\//));
    expect(typeof journey.tool).toBe('function');
  });

  it('defines authority matrix, checklist groups, and freshness statuses', () => {
    expect(AUTHORITIES_7469.length).toBeGreaterThanOrEqual(4);
    expect(CHECKLIST_GROUPS_7469.length).toBeGreaterThanOrEqual(3);
    expect(FRESHNESS_STATUSES_7469.length).toBeGreaterThan(0);
  });

  it('validates required workflow fields accurately', () => {
    const missing = validateWorkflowValues_7469({});
    expect(missing.length).toBeGreaterThan(0);

    const complete = {};
    journey.workflow.fields.forEach((field) => {
      if (field.required) {
        complete[field.id] = field.options ? field.options[0] : 'Sample Value';
      }
    });
    expect(validateWorkflowValues_7469(complete)).toEqual([]);
  });

  it('generates a structured, privacy-safe preparation summary', () => {
    const sampleValues = {};
    journey.workflow.fields.forEach((field) => {
      sampleValues[field.id] = field.options ? field.options[0] : 'Test entry';
    });
    const firstGroup = CHECKLIST_GROUPS_7469[0];
    const checked = { [firstGroup.heading + ':0']: true };
    const summary = buildPreparationSummary_7469(sampleValues, checked);

    expect(summary).toContain('Issue: #7469');
    expect(summary).toContain('AUTHORITY & ESCALATION PATHWAY');
    expect(summary).toContain('[x] ' + firstGroup.items[0]);
    expect(summary).toContain('DISCLAIMER');
  });
});
