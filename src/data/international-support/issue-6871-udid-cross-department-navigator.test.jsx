import { describe, expect, it } from 'vitest';
import journey, {
  AUTHORITIES_6871,
  CHECKLIST_GROUPS_6871,
  FRESHNESS_STATUSES_6871,
  buildPreparationSummary_6871,
  validateWorkflowValues_6871,
} from './issue-6871-udid-cross-department-navigator.js';

describe('Issue #6871 udid-cross-department-navigator', () => {
  it('exports complete issue metadata and official https links', () => {
    expect(journey.issue).toBe(6871);
    expect(journey.id).toBe('udid-cross-department-navigator');
    expect(journey.tasks.length).toBeGreaterThanOrEqual(5);
    expect(journey.resources.length).toBeGreaterThanOrEqual(2);
    journey.resources.forEach((resource) => expect(resource.url).toMatch(/^https:\/\//));
    expect(typeof journey.tool).toBe('function');
  });

  it('defines authority matrix, checklist groups, and freshness statuses', () => {
    expect(AUTHORITIES_6871.length).toBeGreaterThanOrEqual(4);
    expect(CHECKLIST_GROUPS_6871.length).toBeGreaterThanOrEqual(3);
    expect(FRESHNESS_STATUSES_6871.length).toBeGreaterThan(0);
  });

  it('validates required workflow fields accurately', () => {
    const missing = validateWorkflowValues_6871({});
    expect(missing.length).toBeGreaterThan(0);

    const complete = {};
    journey.workflow.fields.forEach((field) => {
      if (field.required) {
        complete[field.id] = field.options ? field.options[0] : 'Sample Value';
      }
    });
    expect(validateWorkflowValues_6871(complete)).toEqual([]);
  });

  it('generates a structured, privacy-safe preparation summary', () => {
    const sampleValues = {};
    journey.workflow.fields.forEach((field) => {
      sampleValues[field.id] = field.options ? field.options[0] : 'Test entry';
    });
    const firstGroup = CHECKLIST_GROUPS_6871[0];
    const checked = { [firstGroup.heading + ':0']: true };
    const summary = buildPreparationSummary_6871(sampleValues, checked);

    expect(summary).toContain('Issue: #6871');
    expect(summary).toContain('AUTHORITY & ESCALATION PATHWAY');
    expect(summary).toContain('[x] ' + firstGroup.items[0]);
    expect(summary).toContain('DISCLAIMER');
  });
});
