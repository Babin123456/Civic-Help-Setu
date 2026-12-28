import { describe, expect, it } from 'vitest';
import journey, {
  AUTHORITIES_6848,
  CHECKLIST_GROUPS_6848,
  FRESHNESS_STATUSES_6848,
  buildPreparationSummary_6848,
  validateWorkflowValues_6848,
} from './issue-6848-integrated-scheme-convergence-planner.js';

describe('Issue #6848 integrated-scheme-convergence-planner', () => {
  it('exports complete issue metadata and official https links', () => {
    expect(journey.issue).toBe(6848);
    expect(journey.id).toBe('integrated-scheme-convergence-planner');
    expect(journey.tasks.length).toBeGreaterThanOrEqual(5);
    expect(journey.resources.length).toBeGreaterThanOrEqual(2);
    journey.resources.forEach((resource) => expect(resource.url).toMatch(/^https:\/\//));
    expect(typeof journey.tool).toBe('function');
  });

  it('defines authority matrix, checklist groups, and freshness statuses', () => {
    expect(AUTHORITIES_6848.length).toBeGreaterThanOrEqual(4);
    expect(CHECKLIST_GROUPS_6848.length).toBeGreaterThanOrEqual(3);
    expect(FRESHNESS_STATUSES_6848.length).toBeGreaterThan(0);
  });

  it('validates required workflow fields accurately', () => {
    const missing = validateWorkflowValues_6848({});
    expect(missing.length).toBeGreaterThan(0);

    const complete = {};
    journey.workflow.fields.forEach((field) => {
      if (field.required) {
        complete[field.id] = field.options ? field.options[0] : 'Sample Value';
      }
    });
    expect(validateWorkflowValues_6848(complete)).toEqual([]);
  });

  it('generates a structured, privacy-safe preparation summary', () => {
    const sampleValues = {};
    journey.workflow.fields.forEach((field) => {
      sampleValues[field.id] = field.options ? field.options[0] : 'Test entry';
    });
    const firstGroup = CHECKLIST_GROUPS_6848[0];
    const checked = { [firstGroup.heading + ':0']: true };
    const summary = buildPreparationSummary_6848(sampleValues, checked);

    expect(summary).toContain('Issue: #6848');
    expect(summary).toContain('AUTHORITY & ESCALATION PATHWAY');
    expect(summary).toContain('[x] ' + firstGroup.items[0]);
    expect(summary).toContain('DISCLAIMER');
  });
});
