import { describe, expect, it } from 'vitest';
import journey, {
  AUTHORITIES_7461,
  CHECKLIST_GROUPS_7461,
  FRESHNESS_STATUSES_7461,
  buildPreparationSummary_7461,
  validateWorkflowValues_7461,
} from './issue-7461-service-outage-alt-channel.js';

describe('Issue #7461 service-outage-alt-channel', () => {
  it('exports complete issue metadata and official https links', () => {
    expect(journey.issue).toBe(7461);
    expect(journey.id).toBe('service-outage-alt-channel');
    expect(journey.tasks.length).toBeGreaterThanOrEqual(5);
    expect(journey.resources.length).toBeGreaterThanOrEqual(2);
    journey.resources.forEach((resource) => expect(resource.url).toMatch(/^https:\/\//));
    expect(typeof journey.tool).toBe('function');
  });

  it('defines authority matrix, checklist groups, and freshness statuses', () => {
    expect(AUTHORITIES_7461.length).toBeGreaterThanOrEqual(4);
    expect(CHECKLIST_GROUPS_7461.length).toBeGreaterThanOrEqual(3);
    expect(FRESHNESS_STATUSES_7461.length).toBeGreaterThan(0);
  });

  it('validates required workflow fields accurately', () => {
    const missing = validateWorkflowValues_7461({});
    expect(missing.length).toBeGreaterThan(0);

    const complete = {};
    journey.workflow.fields.forEach((field) => {
      if (field.required) {
        complete[field.id] = field.options ? field.options[0] : 'Sample Value';
      }
    });
    expect(validateWorkflowValues_7461(complete)).toEqual([]);
  });

  it('generates a structured, privacy-safe preparation summary', () => {
    const sampleValues = {};
    journey.workflow.fields.forEach((field) => {
      sampleValues[field.id] = field.options ? field.options[0] : 'Test entry';
    });
    const firstGroup = CHECKLIST_GROUPS_7461[0];
    const checked = { [firstGroup.heading + ':0']: true };
    const summary = buildPreparationSummary_7461(sampleValues, checked);

    expect(summary).toContain('Issue: #7461');
    expect(summary).toContain('AUTHORITY & ESCALATION PATHWAY');
    expect(summary).toContain('[x] ' + firstGroup.items[0]);
    expect(summary).toContain('DISCLAIMER');
  });
});
