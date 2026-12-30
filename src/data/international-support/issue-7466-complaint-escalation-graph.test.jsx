import { describe, expect, it } from 'vitest';
import journey, {
  AUTHORITIES_7466,
  CHECKLIST_GROUPS_7466,
  FRESHNESS_STATUSES_7466,
  buildPreparationSummary_7466,
  validateWorkflowValues_7466,
} from './issue-7466-complaint-escalation-graph.js';

describe('Issue #7466 complaint-escalation-graph', () => {
  it('exports complete issue metadata and official https links', () => {
    expect(journey.issue).toBe(7466);
    expect(journey.id).toBe('complaint-escalation-graph');
    expect(journey.tasks.length).toBeGreaterThanOrEqual(5);
    expect(journey.resources.length).toBeGreaterThanOrEqual(2);
    journey.resources.forEach((resource) => expect(resource.url).toMatch(/^https:\/\//));
    expect(typeof journey.tool).toBe('function');
  });

  it('defines authority matrix, checklist groups, and freshness statuses', () => {
    expect(AUTHORITIES_7466.length).toBeGreaterThanOrEqual(4);
    expect(CHECKLIST_GROUPS_7466.length).toBeGreaterThanOrEqual(3);
    expect(FRESHNESS_STATUSES_7466.length).toBeGreaterThan(0);
  });

  it('validates required workflow fields accurately', () => {
    const missing = validateWorkflowValues_7466({});
    expect(missing.length).toBeGreaterThan(0);

    const complete = {};
    journey.workflow.fields.forEach((field) => {
      if (field.required) {
        complete[field.id] = field.options ? field.options[0] : 'Sample Value';
      }
    });
    expect(validateWorkflowValues_7466(complete)).toEqual([]);
  });

  it('generates a structured, privacy-safe preparation summary', () => {
    const sampleValues = {};
    journey.workflow.fields.forEach((field) => {
      sampleValues[field.id] = field.options ? field.options[0] : 'Test entry';
    });
    const firstGroup = CHECKLIST_GROUPS_7466[0];
    const checked = { [firstGroup.heading + ':0']: true };
    const summary = buildPreparationSummary_7466(sampleValues, checked);

    expect(summary).toContain('Issue: #7466');
    expect(summary).toContain('AUTHORITY & ESCALATION PATHWAY');
    expect(summary).toContain('[x] ' + firstGroup.items[0]);
    expect(summary).toContain('DISCLAIMER');
  });
});
