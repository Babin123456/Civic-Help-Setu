import { describe, expect, it } from 'vitest';
import journey, {
  AUTHORITIES_6869,
  CHECKLIST_GROUPS_6869,
  FRESHNESS_STATUSES_6869,
  buildPreparationSummary_6869,
  validateWorkflowValues_6869,
} from './issue-6869-grievance-escalation-appeal-tracker.js';

describe('Issue #6869 grievance-escalation-appeal-tracker', () => {
  it('exports complete issue metadata and official https links', () => {
    expect(journey.issue).toBe(6869);
    expect(journey.id).toBe('grievance-escalation-appeal-tracker');
    expect(journey.tasks.length).toBeGreaterThanOrEqual(5);
    expect(journey.resources.length).toBeGreaterThanOrEqual(2);
    journey.resources.forEach((resource) => expect(resource.url).toMatch(/^https:\/\//));
    expect(typeof journey.tool).toBe('function');
  });

  it('defines authority matrix, checklist groups, and freshness statuses', () => {
    expect(AUTHORITIES_6869.length).toBeGreaterThanOrEqual(4);
    expect(CHECKLIST_GROUPS_6869.length).toBeGreaterThanOrEqual(3);
    expect(FRESHNESS_STATUSES_6869.length).toBeGreaterThan(0);
  });

  it('validates required workflow fields accurately', () => {
    const missing = validateWorkflowValues_6869({});
    expect(missing.length).toBeGreaterThan(0);

    const complete = {};
    journey.workflow.fields.forEach((field) => {
      if (field.required) {
        complete[field.id] = field.options ? field.options[0] : 'Sample Value';
      }
    });
    expect(validateWorkflowValues_6869(complete)).toEqual([]);
  });

  it('generates a structured, privacy-safe preparation summary', () => {
    const sampleValues = {};
    journey.workflow.fields.forEach((field) => {
      sampleValues[field.id] = field.options ? field.options[0] : 'Test entry';
    });
    const firstGroup = CHECKLIST_GROUPS_6869[0];
    const checked = { [firstGroup.heading + ':0']: true };
    const summary = buildPreparationSummary_6869(sampleValues, checked);

    expect(summary).toContain('Issue: #6869');
    expect(summary).toContain('AUTHORITY & ESCALATION PATHWAY');
    expect(summary).toContain('[x] ' + firstGroup.items[0]);
    expect(summary).toContain('DISCLAIMER');
  });
});
