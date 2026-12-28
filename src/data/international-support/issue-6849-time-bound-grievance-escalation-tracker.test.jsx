import { describe, expect, it } from 'vitest';
import journey, {
  AUTHORITIES_6849,
  CHECKLIST_GROUPS_6849,
  FRESHNESS_STATUSES_6849,
  buildPreparationSummary_6849,
  validateWorkflowValues_6849,
} from './issue-6849-time-bound-grievance-escalation-tracker.js';

describe('Issue #6849 time-bound-grievance-escalation-tracker', () => {
  it('exports complete issue metadata and official https links', () => {
    expect(journey.issue).toBe(6849);
    expect(journey.id).toBe('time-bound-grievance-escalation-tracker');
    expect(journey.tasks.length).toBeGreaterThanOrEqual(5);
    expect(journey.resources.length).toBeGreaterThanOrEqual(2);
    journey.resources.forEach((resource) => expect(resource.url).toMatch(/^https:\/\//));
    expect(typeof journey.tool).toBe('function');
  });

  it('defines authority matrix, checklist groups, and freshness statuses', () => {
    expect(AUTHORITIES_6849.length).toBeGreaterThanOrEqual(4);
    expect(CHECKLIST_GROUPS_6849.length).toBeGreaterThanOrEqual(3);
    expect(FRESHNESS_STATUSES_6849.length).toBeGreaterThan(0);
  });

  it('validates required workflow fields accurately', () => {
    const missing = validateWorkflowValues_6849({});
    expect(missing.length).toBeGreaterThan(0);

    const complete = {};
    journey.workflow.fields.forEach((field) => {
      if (field.required) {
        complete[field.id] = field.options ? field.options[0] : 'Sample Value';
      }
    });
    expect(validateWorkflowValues_6849(complete)).toEqual([]);
  });

  it('generates a structured, privacy-safe preparation summary', () => {
    const sampleValues = {};
    journey.workflow.fields.forEach((field) => {
      sampleValues[field.id] = field.options ? field.options[0] : 'Test entry';
    });
    const firstGroup = CHECKLIST_GROUPS_6849[0];
    const checked = { [firstGroup.heading + ':0']: true };
    const summary = buildPreparationSummary_6849(sampleValues, checked);

    expect(summary).toContain('Issue: #6849');
    expect(summary).toContain('AUTHORITY & ESCALATION PATHWAY');
    expect(summary).toContain('[x] ' + firstGroup.items[0]);
    expect(summary).toContain('DISCLAIMER');
  });
});
