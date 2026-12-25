import { describe, expect, it } from 'vitest';
import journey, {
  AUTHORITIES_3380,
  CHECKLIST_GROUPS_3380,
  FRESHNESS_STATUSES_3380,
  buildPreparationSummary_3380,
  validateWorkflowValues_3380,
} from './issue-3380-government-gazette-citation-explorer.js';

describe('Issue #3380 government-gazette-citation-explorer', () => {
  it('exports complete issue metadata and official https links', () => {
    expect(journey.issue).toBe(3380);
    expect(journey.id).toBe('government-gazette-citation-explorer');
    expect(journey.tasks.length).toBeGreaterThanOrEqual(5);
    expect(journey.resources.length).toBeGreaterThanOrEqual(2);
    journey.resources.forEach((resource) => expect(resource.url).toMatch(/^https:\/\//));
    expect(typeof journey.tool).toBe('function');
  });

  it('defines authority matrix, checklist groups, and freshness statuses', () => {
    expect(AUTHORITIES_3380.length).toBeGreaterThanOrEqual(4);
    expect(CHECKLIST_GROUPS_3380.length).toBeGreaterThanOrEqual(3);
    expect(FRESHNESS_STATUSES_3380.length).toBeGreaterThan(0);
  });

  it('validates required workflow fields accurately', () => {
    const missing = validateWorkflowValues_3380({});
    expect(missing.length).toBeGreaterThan(0);

    const complete = {};
    journey.workflow.fields.forEach((field) => {
      if (field.required) {
        complete[field.id] = field.options ? field.options[0] : 'Sample Value';
      }
    });
    expect(validateWorkflowValues_3380(complete)).toEqual([]);
  });

  it('generates a structured, privacy-safe preparation summary', () => {
    const sampleValues = {};
    journey.workflow.fields.forEach((field) => {
      sampleValues[field.id] = field.options ? field.options[0] : 'Test entry';
    });
    const firstGroup = CHECKLIST_GROUPS_3380[0];
    const checked = { [firstGroup.heading + ':0']: true };
    const summary = buildPreparationSummary_3380(sampleValues, checked);

    expect(summary).toContain('Issue: #3380');
    expect(summary).toContain('AUTHORITY & ESCALATION PATHWAY');
    expect(summary).toContain('[x] ' + firstGroup.items[0]);
    expect(summary).toContain('DISCLAIMER');
  });
});
