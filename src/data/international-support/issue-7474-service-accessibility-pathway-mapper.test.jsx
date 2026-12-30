import { describe, expect, it } from 'vitest';
import journey, {
  AUTHORITIES_7474,
  CHECKLIST_GROUPS_7474,
  FRESHNESS_STATUSES_7474,
  buildPreparationSummary_7474,
  validateWorkflowValues_7474,
} from './issue-7474-service-accessibility-pathway-mapper.js';

describe('Issue #7474 service-accessibility-pathway-mapper', () => {
  it('exports complete issue metadata and official https links', () => {
    expect(journey.issue).toBe(7474);
    expect(journey.id).toBe('service-accessibility-pathway-mapper');
    expect(journey.tasks.length).toBeGreaterThanOrEqual(5);
    expect(journey.resources.length).toBeGreaterThanOrEqual(2);
    journey.resources.forEach((resource) => expect(resource.url).toMatch(/^https:\/\//));
    expect(typeof journey.tool).toBe('function');
  });

  it('defines authority matrix, checklist groups, and freshness statuses', () => {
    expect(AUTHORITIES_7474.length).toBeGreaterThanOrEqual(4);
    expect(CHECKLIST_GROUPS_7474.length).toBeGreaterThanOrEqual(3);
    expect(FRESHNESS_STATUSES_7474.length).toBeGreaterThan(0);
  });

  it('validates required workflow fields accurately', () => {
    const missing = validateWorkflowValues_7474({});
    expect(missing.length).toBeGreaterThan(0);

    const complete = {};
    journey.workflow.fields.forEach((field) => {
      if (field.required) {
        complete[field.id] = field.options ? field.options[0] : 'Sample Value';
      }
    });
    expect(validateWorkflowValues_7474(complete)).toEqual([]);
  });

  it('generates a structured, privacy-safe preparation summary', () => {
    const sampleValues = {};
    journey.workflow.fields.forEach((field) => {
      sampleValues[field.id] = field.options ? field.options[0] : 'Test entry';
    });
    const firstGroup = CHECKLIST_GROUPS_7474[0];
    const checked = { [firstGroup.heading + ':0']: true };
    const summary = buildPreparationSummary_7474(sampleValues, checked);

    expect(summary).toContain('Issue: #7474');
    expect(summary).toContain('AUTHORITY & ESCALATION PATHWAY');
    expect(summary).toContain('[x] ' + firstGroup.items[0]);
    expect(summary).toContain('DISCLAIMER');
  });
});
