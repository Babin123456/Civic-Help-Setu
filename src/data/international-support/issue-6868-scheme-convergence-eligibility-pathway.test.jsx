import { describe, expect, it } from 'vitest';
import journey, {
  AUTHORITIES_6868,
  CHECKLIST_GROUPS_6868,
  FRESHNESS_STATUSES_6868,
  buildPreparationSummary_6868,
  validateWorkflowValues_6868,
} from './issue-6868-scheme-convergence-eligibility-pathway.js';

describe('Issue #6868 scheme-convergence-eligibility-pathway', () => {
  it('exports complete issue metadata and official https links', () => {
    expect(journey.issue).toBe(6868);
    expect(journey.id).toBe('scheme-convergence-eligibility-pathway');
    expect(journey.tasks.length).toBeGreaterThanOrEqual(5);
    expect(journey.resources.length).toBeGreaterThanOrEqual(2);
    journey.resources.forEach((resource) => expect(resource.url).toMatch(/^https:\/\//));
    expect(typeof journey.tool).toBe('function');
  });

  it('defines authority matrix, checklist groups, and freshness statuses', () => {
    expect(AUTHORITIES_6868.length).toBeGreaterThanOrEqual(4);
    expect(CHECKLIST_GROUPS_6868.length).toBeGreaterThanOrEqual(3);
    expect(FRESHNESS_STATUSES_6868.length).toBeGreaterThan(0);
  });

  it('validates required workflow fields accurately', () => {
    const missing = validateWorkflowValues_6868({});
    expect(missing.length).toBeGreaterThan(0);

    const complete = {};
    journey.workflow.fields.forEach((field) => {
      if (field.required) {
        complete[field.id] = field.options ? field.options[0] : 'Sample Value';
      }
    });
    expect(validateWorkflowValues_6868(complete)).toEqual([]);
  });

  it('generates a structured, privacy-safe preparation summary', () => {
    const sampleValues = {};
    journey.workflow.fields.forEach((field) => {
      sampleValues[field.id] = field.options ? field.options[0] : 'Test entry';
    });
    const firstGroup = CHECKLIST_GROUPS_6868[0];
    const checked = { [firstGroup.heading + ':0']: true };
    const summary = buildPreparationSummary_6868(sampleValues, checked);

    expect(summary).toContain('Issue: #6868');
    expect(summary).toContain('AUTHORITY & ESCALATION PATHWAY');
    expect(summary).toContain('[x] ' + firstGroup.items[0]);
    expect(summary).toContain('DISCLAIMER');
  });
});
