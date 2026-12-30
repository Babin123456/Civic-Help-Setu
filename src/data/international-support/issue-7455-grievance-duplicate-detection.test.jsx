import { describe, expect, it } from 'vitest';
import journey, {
  AUTHORITIES_7455,
  CHECKLIST_GROUPS_7455,
  FRESHNESS_STATUSES_7455,
  buildPreparationSummary_7455,
  validateWorkflowValues_7455,
} from './issue-7455-grievance-duplicate-detection.js';

describe('Issue #7455 grievance-duplicate-detection', () => {
  it('exports complete issue metadata and official https links', () => {
    expect(journey.issue).toBe(7455);
    expect(journey.id).toBe('grievance-duplicate-detection');
    expect(journey.tasks.length).toBeGreaterThanOrEqual(5);
    expect(journey.resources.length).toBeGreaterThanOrEqual(2);
    journey.resources.forEach((resource) => expect(resource.url).toMatch(/^https:\/\//));
    expect(typeof journey.tool).toBe('function');
  });

  it('defines authority matrix, checklist groups, and freshness statuses', () => {
    expect(AUTHORITIES_7455.length).toBeGreaterThanOrEqual(4);
    expect(CHECKLIST_GROUPS_7455.length).toBeGreaterThanOrEqual(3);
    expect(FRESHNESS_STATUSES_7455.length).toBeGreaterThan(0);
  });

  it('validates required workflow fields accurately', () => {
    const missing = validateWorkflowValues_7455({});
    expect(missing.length).toBeGreaterThan(0);

    const complete = {};
    journey.workflow.fields.forEach((field) => {
      if (field.required) {
        complete[field.id] = field.options ? field.options[0] : 'Sample Value';
      }
    });
    expect(validateWorkflowValues_7455(complete)).toEqual([]);
  });

  it('generates a structured, privacy-safe preparation summary', () => {
    const sampleValues = {};
    journey.workflow.fields.forEach((field) => {
      sampleValues[field.id] = field.options ? field.options[0] : 'Test entry';
    });
    const firstGroup = CHECKLIST_GROUPS_7455[0];
    const checked = { [firstGroup.heading + ':0']: true };
    const summary = buildPreparationSummary_7455(sampleValues, checked);

    expect(summary).toContain('Issue: #7455');
    expect(summary).toContain('AUTHORITY & ESCALATION PATHWAY');
    expect(summary).toContain('[x] ' + firstGroup.items[0]);
    expect(summary).toContain('DISCLAIMER');
  });
});
