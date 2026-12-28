import { describe, expect, it } from 'vitest';
import journey, {
  AUTHORITIES_6867,
  CHECKLIST_GROUPS_6867,
  FRESHNESS_STATUSES_6867,
  buildPreparationSummary_6867,
  validateWorkflowValues_6867,
} from './issue-6867-municipal-building-safety-referral.js';

describe('Issue #6867 municipal-building-safety-referral', () => {
  it('exports complete issue metadata and official https links', () => {
    expect(journey.issue).toBe(6867);
    expect(journey.id).toBe('municipal-building-safety-referral');
    expect(journey.tasks.length).toBeGreaterThanOrEqual(5);
    expect(journey.resources.length).toBeGreaterThanOrEqual(2);
    journey.resources.forEach((resource) => expect(resource.url).toMatch(/^https:\/\//));
    expect(typeof journey.tool).toBe('function');
  });

  it('defines authority matrix, checklist groups, and freshness statuses', () => {
    expect(AUTHORITIES_6867.length).toBeGreaterThanOrEqual(4);
    expect(CHECKLIST_GROUPS_6867.length).toBeGreaterThanOrEqual(3);
    expect(FRESHNESS_STATUSES_6867.length).toBeGreaterThan(0);
  });

  it('validates required workflow fields accurately', () => {
    const missing = validateWorkflowValues_6867({});
    expect(missing.length).toBeGreaterThan(0);

    const complete = {};
    journey.workflow.fields.forEach((field) => {
      if (field.required) {
        complete[field.id] = field.options ? field.options[0] : 'Sample Value';
      }
    });
    expect(validateWorkflowValues_6867(complete)).toEqual([]);
  });

  it('generates a structured, privacy-safe preparation summary', () => {
    const sampleValues = {};
    journey.workflow.fields.forEach((field) => {
      sampleValues[field.id] = field.options ? field.options[0] : 'Test entry';
    });
    const firstGroup = CHECKLIST_GROUPS_6867[0];
    const checked = { [firstGroup.heading + ':0']: true };
    const summary = buildPreparationSummary_6867(sampleValues, checked);

    expect(summary).toContain('Issue: #6867');
    expect(summary).toContain('AUTHORITY & ESCALATION PATHWAY');
    expect(summary).toContain('[x] ' + firstGroup.items[0]);
    expect(summary).toContain('DISCLAIMER');
  });
});
