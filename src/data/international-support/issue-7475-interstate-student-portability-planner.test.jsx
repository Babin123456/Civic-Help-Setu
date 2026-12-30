import { describe, expect, it } from 'vitest';
import journey, {
  AUTHORITIES_7475,
  CHECKLIST_GROUPS_7475,
  FRESHNESS_STATUSES_7475,
  buildPreparationSummary_7475,
  validateWorkflowValues_7475,
} from './issue-7475-interstate-student-portability-planner.js';

describe('Issue #7475 interstate-student-portability-planner', () => {
  it('exports complete issue metadata and official https links', () => {
    expect(journey.issue).toBe(7475);
    expect(journey.id).toBe('interstate-student-portability-planner');
    expect(journey.tasks.length).toBeGreaterThanOrEqual(5);
    expect(journey.resources.length).toBeGreaterThanOrEqual(2);
    journey.resources.forEach((resource) => expect(resource.url).toMatch(/^https:\/\//));
    expect(typeof journey.tool).toBe('function');
  });

  it('defines authority matrix, checklist groups, and freshness statuses', () => {
    expect(AUTHORITIES_7475.length).toBeGreaterThanOrEqual(4);
    expect(CHECKLIST_GROUPS_7475.length).toBeGreaterThanOrEqual(3);
    expect(FRESHNESS_STATUSES_7475.length).toBeGreaterThan(0);
  });

  it('validates required workflow fields accurately', () => {
    const missing = validateWorkflowValues_7475({});
    expect(missing.length).toBeGreaterThan(0);

    const complete = {};
    journey.workflow.fields.forEach((field) => {
      if (field.required) {
        complete[field.id] = field.options ? field.options[0] : 'Sample Value';
      }
    });
    expect(validateWorkflowValues_7475(complete)).toEqual([]);
  });

  it('generates a structured, privacy-safe preparation summary', () => {
    const sampleValues = {};
    journey.workflow.fields.forEach((field) => {
      sampleValues[field.id] = field.options ? field.options[0] : 'Test entry';
    });
    const firstGroup = CHECKLIST_GROUPS_7475[0];
    const checked = { [firstGroup.heading + ':0']: true };
    const summary = buildPreparationSummary_7475(sampleValues, checked);

    expect(summary).toContain('Issue: #7475');
    expect(summary).toContain('AUTHORITY & ESCALATION PATHWAY');
    expect(summary).toContain('[x] ' + firstGroup.items[0]);
    expect(summary).toContain('DISCLAIMER');
  });
});
