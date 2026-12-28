import { describe, expect, it } from 'vitest';
import journey, {
  AUTHORITIES_6866,
  CHECKLIST_GROUPS_6866,
  FRESHNESS_STATUSES_6866,
  buildPreparationSummary_6866,
  validateWorkflowValues_6866,
} from './issue-6866-road-work-quality-defect-followup.js';

describe('Issue #6866 road-work-quality-defect-followup', () => {
  it('exports complete issue metadata and official https links', () => {
    expect(journey.issue).toBe(6866);
    expect(journey.id).toBe('road-work-quality-defect-followup');
    expect(journey.tasks.length).toBeGreaterThanOrEqual(5);
    expect(journey.resources.length).toBeGreaterThanOrEqual(2);
    journey.resources.forEach((resource) => expect(resource.url).toMatch(/^https:\/\//));
    expect(typeof journey.tool).toBe('function');
  });

  it('defines authority matrix, checklist groups, and freshness statuses', () => {
    expect(AUTHORITIES_6866.length).toBeGreaterThanOrEqual(4);
    expect(CHECKLIST_GROUPS_6866.length).toBeGreaterThanOrEqual(3);
    expect(FRESHNESS_STATUSES_6866.length).toBeGreaterThan(0);
  });

  it('validates required workflow fields accurately', () => {
    const missing = validateWorkflowValues_6866({});
    expect(missing.length).toBeGreaterThan(0);

    const complete = {};
    journey.workflow.fields.forEach((field) => {
      if (field.required) {
        complete[field.id] = field.options ? field.options[0] : 'Sample Value';
      }
    });
    expect(validateWorkflowValues_6866(complete)).toEqual([]);
  });

  it('generates a structured, privacy-safe preparation summary', () => {
    const sampleValues = {};
    journey.workflow.fields.forEach((field) => {
      sampleValues[field.id] = field.options ? field.options[0] : 'Test entry';
    });
    const firstGroup = CHECKLIST_GROUPS_6866[0];
    const checked = { [firstGroup.heading + ':0']: true };
    const summary = buildPreparationSummary_6866(sampleValues, checked);

    expect(summary).toContain('Issue: #6866');
    expect(summary).toContain('AUTHORITY & ESCALATION PATHWAY');
    expect(summary).toContain('[x] ' + firstGroup.items[0]);
    expect(summary).toContain('DISCLAIMER');
  });
});
