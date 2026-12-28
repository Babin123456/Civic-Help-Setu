import { describe, expect, it } from 'vitest';
import journey, {
  AUTHORITIES_6850,
  CHECKLIST_GROUPS_6850,
  FRESHNESS_STATUSES_6850,
  buildPreparationSummary_6850,
  validateWorkflowValues_6850,
} from './issue-6850-disaster-relief-benefit-coordination.js';

describe('Issue #6850 disaster-relief-benefit-coordination', () => {
  it('exports complete issue metadata and official https links', () => {
    expect(journey.issue).toBe(6850);
    expect(journey.id).toBe('disaster-relief-benefit-coordination');
    expect(journey.tasks.length).toBeGreaterThanOrEqual(5);
    expect(journey.resources.length).toBeGreaterThanOrEqual(2);
    journey.resources.forEach((resource) => expect(resource.url).toMatch(/^https:\/\//));
    expect(typeof journey.tool).toBe('function');
  });

  it('defines authority matrix, checklist groups, and freshness statuses', () => {
    expect(AUTHORITIES_6850.length).toBeGreaterThanOrEqual(4);
    expect(CHECKLIST_GROUPS_6850.length).toBeGreaterThanOrEqual(3);
    expect(FRESHNESS_STATUSES_6850.length).toBeGreaterThan(0);
  });

  it('validates required workflow fields accurately', () => {
    const missing = validateWorkflowValues_6850({});
    expect(missing.length).toBeGreaterThan(0);

    const complete = {};
    journey.workflow.fields.forEach((field) => {
      if (field.required) {
        complete[field.id] = field.options ? field.options[0] : 'Sample Value';
      }
    });
    expect(validateWorkflowValues_6850(complete)).toEqual([]);
  });

  it('generates a structured, privacy-safe preparation summary', () => {
    const sampleValues = {};
    journey.workflow.fields.forEach((field) => {
      sampleValues[field.id] = field.options ? field.options[0] : 'Test entry';
    });
    const firstGroup = CHECKLIST_GROUPS_6850[0];
    const checked = { [firstGroup.heading + ':0']: true };
    const summary = buildPreparationSummary_6850(sampleValues, checked);

    expect(summary).toContain('Issue: #6850');
    expect(summary).toContain('AUTHORITY & ESCALATION PATHWAY');
    expect(summary).toContain('[x] ' + firstGroup.items[0]);
    expect(summary).toContain('DISCLAIMER');
  });
});
