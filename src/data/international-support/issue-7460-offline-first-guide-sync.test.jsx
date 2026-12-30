import { describe, expect, it } from 'vitest';
import journey, {
  AUTHORITIES_7460,
  CHECKLIST_GROUPS_7460,
  FRESHNESS_STATUSES_7460,
  buildPreparationSummary_7460,
  validateWorkflowValues_7460,
} from './issue-7460-offline-first-guide-sync.js';

describe('Issue #7460 offline-first-guide-sync', () => {
  it('exports complete issue metadata and official https links', () => {
    expect(journey.issue).toBe(7460);
    expect(journey.id).toBe('offline-first-guide-sync');
    expect(journey.tasks.length).toBeGreaterThanOrEqual(5);
    expect(journey.resources.length).toBeGreaterThanOrEqual(2);
    journey.resources.forEach((resource) => expect(resource.url).toMatch(/^https:\/\//));
    expect(typeof journey.tool).toBe('function');
  });

  it('defines authority matrix, checklist groups, and freshness statuses', () => {
    expect(AUTHORITIES_7460.length).toBeGreaterThanOrEqual(4);
    expect(CHECKLIST_GROUPS_7460.length).toBeGreaterThanOrEqual(3);
    expect(FRESHNESS_STATUSES_7460.length).toBeGreaterThan(0);
  });

  it('validates required workflow fields accurately', () => {
    const missing = validateWorkflowValues_7460({});
    expect(missing.length).toBeGreaterThan(0);

    const complete = {};
    journey.workflow.fields.forEach((field) => {
      if (field.required) {
        complete[field.id] = field.options ? field.options[0] : 'Sample Value';
      }
    });
    expect(validateWorkflowValues_7460(complete)).toEqual([]);
  });

  it('generates a structured, privacy-safe preparation summary', () => {
    const sampleValues = {};
    journey.workflow.fields.forEach((field) => {
      sampleValues[field.id] = field.options ? field.options[0] : 'Test entry';
    });
    const firstGroup = CHECKLIST_GROUPS_7460[0];
    const checked = { [firstGroup.heading + ':0']: true };
    const summary = buildPreparationSummary_7460(sampleValues, checked);

    expect(summary).toContain('Issue: #7460');
    expect(summary).toContain('AUTHORITY & ESCALATION PATHWAY');
    expect(summary).toContain('[x] ' + firstGroup.items[0]);
    expect(summary).toContain('DISCLAIMER');
  });
});
