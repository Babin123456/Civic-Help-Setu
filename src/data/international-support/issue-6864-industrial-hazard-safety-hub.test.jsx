import { describe, expect, it } from 'vitest';
import journey, {
  AUTHORITIES_6864,
  CHECKLIST_GROUPS_6864,
  FRESHNESS_STATUSES_6864,
  buildPreparationSummary_6864,
  validateWorkflowValues_6864,
} from './issue-6864-industrial-hazard-safety-hub.js';

describe('Issue #6864 industrial-hazard-safety-hub', () => {
  it('exports complete issue metadata and official https links', () => {
    expect(journey.issue).toBe(6864);
    expect(journey.id).toBe('industrial-hazard-safety-hub');
    expect(journey.tasks.length).toBeGreaterThanOrEqual(5);
    expect(journey.resources.length).toBeGreaterThanOrEqual(2);
    journey.resources.forEach((resource) => expect(resource.url).toMatch(/^https:\/\//));
    expect(typeof journey.tool).toBe('function');
  });

  it('defines authority matrix, checklist groups, and freshness statuses', () => {
    expect(AUTHORITIES_6864.length).toBeGreaterThanOrEqual(4);
    expect(CHECKLIST_GROUPS_6864.length).toBeGreaterThanOrEqual(3);
    expect(FRESHNESS_STATUSES_6864.length).toBeGreaterThan(0);
  });

  it('validates required workflow fields accurately', () => {
    const missing = validateWorkflowValues_6864({});
    expect(missing.length).toBeGreaterThan(0);

    const complete = {};
    journey.workflow.fields.forEach((field) => {
      if (field.required) {
        complete[field.id] = field.options ? field.options[0] : 'Sample Value';
      }
    });
    expect(validateWorkflowValues_6864(complete)).toEqual([]);
  });

  it('generates a structured, privacy-safe preparation summary', () => {
    const sampleValues = {};
    journey.workflow.fields.forEach((field) => {
      sampleValues[field.id] = field.options ? field.options[0] : 'Test entry';
    });
    const firstGroup = CHECKLIST_GROUPS_6864[0];
    const checked = { [firstGroup.heading + ':0']: true };
    const summary = buildPreparationSummary_6864(sampleValues, checked);

    expect(summary).toContain('Issue: #6864');
    expect(summary).toContain('AUTHORITY & ESCALATION PATHWAY');
    expect(summary).toContain('[x] ' + firstGroup.items[0]);
    expect(summary).toContain('DISCLAIMER');
  });
});
