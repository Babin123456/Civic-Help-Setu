import { describe, expect, it } from 'vitest';
import journey, {
  AUTHORITIES_6862,
  CHECKLIST_GROUPS_6862,
  FRESHNESS_STATUSES_6862,
  buildPreparationSummary_6862,
  validateWorkflowValues_6862,
} from './issue-6862-water-quality-incident-explainer.js';

describe('Issue #6862 water-quality-incident-explainer', () => {
  it('exports complete issue metadata and official https links', () => {
    expect(journey.issue).toBe(6862);
    expect(journey.id).toBe('water-quality-incident-explainer');
    expect(journey.tasks.length).toBeGreaterThanOrEqual(5);
    expect(journey.resources.length).toBeGreaterThanOrEqual(2);
    journey.resources.forEach((resource) => expect(resource.url).toMatch(/^https:\/\//));
    expect(typeof journey.tool).toBe('function');
  });

  it('defines authority matrix, checklist groups, and freshness statuses', () => {
    expect(AUTHORITIES_6862.length).toBeGreaterThanOrEqual(4);
    expect(CHECKLIST_GROUPS_6862.length).toBeGreaterThanOrEqual(3);
    expect(FRESHNESS_STATUSES_6862.length).toBeGreaterThan(0);
  });

  it('validates required workflow fields accurately', () => {
    const missing = validateWorkflowValues_6862({});
    expect(missing.length).toBeGreaterThan(0);

    const complete = {};
    journey.workflow.fields.forEach((field) => {
      if (field.required) {
        complete[field.id] = field.options ? field.options[0] : 'Sample Value';
      }
    });
    expect(validateWorkflowValues_6862(complete)).toEqual([]);
  });

  it('generates a structured, privacy-safe preparation summary', () => {
    const sampleValues = {};
    journey.workflow.fields.forEach((field) => {
      sampleValues[field.id] = field.options ? field.options[0] : 'Test entry';
    });
    const firstGroup = CHECKLIST_GROUPS_6862[0];
    const checked = { [firstGroup.heading + ':0']: true };
    const summary = buildPreparationSummary_6862(sampleValues, checked);

    expect(summary).toContain('Issue: #6862');
    expect(summary).toContain('AUTHORITY & ESCALATION PATHWAY');
    expect(summary).toContain('[x] ' + firstGroup.items[0]);
    expect(summary).toContain('DISCLAIMER');
  });
});
