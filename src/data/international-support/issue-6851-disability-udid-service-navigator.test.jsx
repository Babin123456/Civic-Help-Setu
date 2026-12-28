import { describe, expect, it } from 'vitest';
import journey, {
  AUTHORITIES_6851,
  CHECKLIST_GROUPS_6851,
  FRESHNESS_STATUSES_6851,
  buildPreparationSummary_6851,
  validateWorkflowValues_6851,
} from './issue-6851-disability-udid-service-navigator.js';

describe('Issue #6851 disability-udid-service-navigator', () => {
  it('exports complete issue metadata and official https links', () => {
    expect(journey.issue).toBe(6851);
    expect(journey.id).toBe('disability-udid-service-navigator');
    expect(journey.tasks.length).toBeGreaterThanOrEqual(5);
    expect(journey.resources.length).toBeGreaterThanOrEqual(2);
    journey.resources.forEach((resource) => expect(resource.url).toMatch(/^https:\/\//));
    expect(typeof journey.tool).toBe('function');
  });

  it('defines authority matrix, checklist groups, and freshness statuses', () => {
    expect(AUTHORITIES_6851.length).toBeGreaterThanOrEqual(4);
    expect(CHECKLIST_GROUPS_6851.length).toBeGreaterThanOrEqual(3);
    expect(FRESHNESS_STATUSES_6851.length).toBeGreaterThan(0);
  });

  it('validates required workflow fields accurately', () => {
    const missing = validateWorkflowValues_6851({});
    expect(missing.length).toBeGreaterThan(0);

    const complete = {};
    journey.workflow.fields.forEach((field) => {
      if (field.required) {
        complete[field.id] = field.options ? field.options[0] : 'Sample Value';
      }
    });
    expect(validateWorkflowValues_6851(complete)).toEqual([]);
  });

  it('generates a structured, privacy-safe preparation summary', () => {
    const sampleValues = {};
    journey.workflow.fields.forEach((field) => {
      sampleValues[field.id] = field.options ? field.options[0] : 'Test entry';
    });
    const firstGroup = CHECKLIST_GROUPS_6851[0];
    const checked = { [firstGroup.heading + ':0']: true };
    const summary = buildPreparationSummary_6851(sampleValues, checked);

    expect(summary).toContain('Issue: #6851');
    expect(summary).toContain('AUTHORITY & ESCALATION PATHWAY');
    expect(summary).toContain('[x] ' + firstGroup.items[0]);
    expect(summary).toContain('DISCLAIMER');
  });
});
