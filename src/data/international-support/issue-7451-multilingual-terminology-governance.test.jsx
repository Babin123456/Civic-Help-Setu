import { describe, expect, it } from 'vitest';
import journey, {
  AUTHORITIES_7451,
  CHECKLIST_GROUPS_7451,
  FRESHNESS_STATUSES_7451,
  buildPreparationSummary_7451,
  validateWorkflowValues_7451,
} from './issue-7451-multilingual-terminology-governance.js';

describe('Issue #7451 multilingual-terminology-governance', () => {
  it('exports complete issue metadata and official https links', () => {
    expect(journey.issue).toBe(7451);
    expect(journey.id).toBe('multilingual-terminology-governance');
    expect(journey.tasks.length).toBeGreaterThanOrEqual(5);
    expect(journey.resources.length).toBeGreaterThanOrEqual(2);
    journey.resources.forEach((resource) => expect(resource.url).toMatch(/^https:\/\//));
    expect(typeof journey.tool).toBe('function');
  });

  it('defines authority matrix, checklist groups, and freshness statuses', () => {
    expect(AUTHORITIES_7451.length).toBeGreaterThanOrEqual(4);
    expect(CHECKLIST_GROUPS_7451.length).toBeGreaterThanOrEqual(3);
    expect(FRESHNESS_STATUSES_7451.length).toBeGreaterThan(0);
  });

  it('validates required workflow fields accurately', () => {
    const missing = validateWorkflowValues_7451({});
    expect(missing.length).toBeGreaterThan(0);

    const complete = {};
    journey.workflow.fields.forEach((field) => {
      if (field.required) {
        complete[field.id] = field.options ? field.options[0] : 'Sample Value';
      }
    });
    expect(validateWorkflowValues_7451(complete)).toEqual([]);
  });

  it('generates a structured, privacy-safe preparation summary', () => {
    const sampleValues = {};
    journey.workflow.fields.forEach((field) => {
      sampleValues[field.id] = field.options ? field.options[0] : 'Test entry';
    });
    const firstGroup = CHECKLIST_GROUPS_7451[0];
    const checked = { [firstGroup.heading + ':0']: true };
    const summary = buildPreparationSummary_7451(sampleValues, checked);

    expect(summary).toContain('Issue: #7451');
    expect(summary).toContain('AUTHORITY & ESCALATION PATHWAY');
    expect(summary).toContain('[x] ' + firstGroup.items[0]);
    expect(summary).toContain('DISCLAIMER');
  });
});
