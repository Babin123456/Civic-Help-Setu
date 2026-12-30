import { describe, expect, it } from 'vitest';
import journey, {
  AUTHORITIES_7478,
  CHECKLIST_GROUPS_7478,
  FRESHNESS_STATUSES_7478,
  buildPreparationSummary_7478,
  validateWorkflowValues_7478,
} from './issue-7478-health-facility-availability-reporting.js';

describe('Issue #7478 health-facility-availability-reporting', () => {
  it('exports complete issue metadata and official https links', () => {
    expect(journey.issue).toBe(7478);
    expect(journey.id).toBe('health-facility-availability-reporting');
    expect(journey.tasks.length).toBeGreaterThanOrEqual(5);
    expect(journey.resources.length).toBeGreaterThanOrEqual(2);
    journey.resources.forEach((resource) => expect(resource.url).toMatch(/^https:\/\//));
    expect(typeof journey.tool).toBe('function');
  });

  it('defines authority matrix, checklist groups, and freshness statuses', () => {
    expect(AUTHORITIES_7478.length).toBeGreaterThanOrEqual(4);
    expect(CHECKLIST_GROUPS_7478.length).toBeGreaterThanOrEqual(3);
    expect(FRESHNESS_STATUSES_7478.length).toBeGreaterThan(0);
  });

  it('validates required workflow fields accurately', () => {
    const missing = validateWorkflowValues_7478({});
    expect(missing.length).toBeGreaterThan(0);

    const complete = {};
    journey.workflow.fields.forEach((field) => {
      if (field.required) {
        complete[field.id] = field.options ? field.options[0] : 'Sample Value';
      }
    });
    expect(validateWorkflowValues_7478(complete)).toEqual([]);
  });

  it('generates a structured, privacy-safe preparation summary', () => {
    const sampleValues = {};
    journey.workflow.fields.forEach((field) => {
      sampleValues[field.id] = field.options ? field.options[0] : 'Test entry';
    });
    const firstGroup = CHECKLIST_GROUPS_7478[0];
    const checked = { [firstGroup.heading + ':0']: true };
    const summary = buildPreparationSummary_7478(sampleValues, checked);

    expect(summary).toContain('Issue: #7478');
    expect(summary).toContain('AUTHORITY & ESCALATION PATHWAY');
    expect(summary).toContain('[x] ' + firstGroup.items[0]);
    expect(summary).toContain('DISCLAIMER');
  });
});
