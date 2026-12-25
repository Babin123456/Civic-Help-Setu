import { describe, expect, it } from 'vitest';
import journey, {
  AUTHORITIES_5792,
  CHECKLIST_GROUPS_5792,
  FRESHNESS_STATUSES_5792,
  buildPreparationSummary_5792,
  validateWorkflowValues_5792,
} from './issue-5792-land-record-mutation-timeline-explorer.js';

describe('Issue #5792 land-record-mutation-timeline-explorer', () => {
  it('exports complete issue metadata and official https links', () => {
    expect(journey.issue).toBe(5792);
    expect(journey.id).toBe('land-record-mutation-timeline-explorer');
    expect(journey.tasks.length).toBeGreaterThanOrEqual(5);
    expect(journey.resources.length).toBeGreaterThanOrEqual(2);
    journey.resources.forEach((resource) => expect(resource.url).toMatch(/^https:\/\//));
    expect(typeof journey.tool).toBe('function');
  });

  it('defines authority matrix, checklist groups, and freshness statuses', () => {
    expect(AUTHORITIES_5792.length).toBeGreaterThanOrEqual(4);
    expect(CHECKLIST_GROUPS_5792.length).toBeGreaterThanOrEqual(3);
    expect(FRESHNESS_STATUSES_5792.length).toBeGreaterThan(0);
  });

  it('validates required workflow fields accurately', () => {
    const missing = validateWorkflowValues_5792({});
    expect(missing.length).toBeGreaterThan(0);

    const complete = {};
    journey.workflow.fields.forEach((field) => {
      if (field.required) {
        complete[field.id] = field.options ? field.options[0] : 'Sample Value';
      }
    });
    expect(validateWorkflowValues_5792(complete)).toEqual([]);
  });

  it('generates a structured, privacy-safe preparation summary', () => {
    const sampleValues = {};
    journey.workflow.fields.forEach((field) => {
      sampleValues[field.id] = field.options ? field.options[0] : 'Test entry';
    });
    const firstGroup = CHECKLIST_GROUPS_5792[0];
    const checked = { [firstGroup.heading + ':0']: true };
    const summary = buildPreparationSummary_5792(sampleValues, checked);

    expect(summary).toContain('Issue: #5792');
    expect(summary).toContain('AUTHORITY & ESCALATION PATHWAY');
    expect(summary).toContain('[x] ' + firstGroup.items[0]);
    expect(summary).toContain('DISCLAIMER');
  });
});
