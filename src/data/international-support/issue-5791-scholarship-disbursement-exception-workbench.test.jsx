import { describe, expect, it } from 'vitest';
import journey, {
  AUTHORITIES_5791,
  CHECKLIST_GROUPS_5791,
  FRESHNESS_STATUSES_5791,
  buildPreparationSummary_5791,
  validateWorkflowValues_5791,
} from './issue-5791-scholarship-disbursement-exception-workbench.js';

describe('Issue #5791 scholarship-disbursement-exception-workbench', () => {
  it('exports complete issue metadata and official https links', () => {
    expect(journey.issue).toBe(5791);
    expect(journey.id).toBe('scholarship-disbursement-exception-workbench');
    expect(journey.tasks.length).toBeGreaterThanOrEqual(5);
    expect(journey.resources.length).toBeGreaterThanOrEqual(2);
    journey.resources.forEach((resource) => expect(resource.url).toMatch(/^https:\/\//));
    expect(typeof journey.tool).toBe('function');
  });

  it('defines authority matrix, checklist groups, and freshness statuses', () => {
    expect(AUTHORITIES_5791.length).toBeGreaterThanOrEqual(4);
    expect(CHECKLIST_GROUPS_5791.length).toBeGreaterThanOrEqual(3);
    expect(FRESHNESS_STATUSES_5791.length).toBeGreaterThan(0);
  });

  it('validates required workflow fields accurately', () => {
    const missing = validateWorkflowValues_5791({});
    expect(missing.length).toBeGreaterThan(0);

    const complete = {};
    journey.workflow.fields.forEach((field) => {
      if (field.required) {
        complete[field.id] = field.options ? field.options[0] : 'Sample Value';
      }
    });
    expect(validateWorkflowValues_5791(complete)).toEqual([]);
  });

  it('generates a structured, privacy-safe preparation summary', () => {
    const sampleValues = {};
    journey.workflow.fields.forEach((field) => {
      sampleValues[field.id] = field.options ? field.options[0] : 'Test entry';
    });
    const firstGroup = CHECKLIST_GROUPS_5791[0];
    const checked = { [firstGroup.heading + ':0']: true };
    const summary = buildPreparationSummary_5791(sampleValues, checked);

    expect(summary).toContain('Issue: #5791');
    expect(summary).toContain('AUTHORITY & ESCALATION PATHWAY');
    expect(summary).toContain('[x] ' + firstGroup.items[0]);
    expect(summary).toContain('DISCLAIMER');
  });
});
