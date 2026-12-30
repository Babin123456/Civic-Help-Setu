import { describe, expect, it } from 'vitest';
import journey, {
  AUTHORITIES_7472,
  CHECKLIST_GROUPS_7472,
  FRESHNESS_STATUSES_7472,
  buildPreparationSummary_7472,
  validateWorkflowValues_7472,
} from './issue-7472-civic-data-anomaly-queue.js';

describe('Issue #7472 civic-data-anomaly-queue', () => {
  it('exports complete issue metadata and official https links', () => {
    expect(journey.issue).toBe(7472);
    expect(journey.id).toBe('civic-data-anomaly-queue');
    expect(journey.tasks.length).toBeGreaterThanOrEqual(5);
    expect(journey.resources.length).toBeGreaterThanOrEqual(2);
    journey.resources.forEach((resource) => expect(resource.url).toMatch(/^https:\/\//));
    expect(typeof journey.tool).toBe('function');
  });

  it('defines authority matrix, checklist groups, and freshness statuses', () => {
    expect(AUTHORITIES_7472.length).toBeGreaterThanOrEqual(4);
    expect(CHECKLIST_GROUPS_7472.length).toBeGreaterThanOrEqual(3);
    expect(FRESHNESS_STATUSES_7472.length).toBeGreaterThan(0);
  });

  it('validates required workflow fields accurately', () => {
    const missing = validateWorkflowValues_7472({});
    expect(missing.length).toBeGreaterThan(0);

    const complete = {};
    journey.workflow.fields.forEach((field) => {
      if (field.required) {
        complete[field.id] = field.options ? field.options[0] : 'Sample Value';
      }
    });
    expect(validateWorkflowValues_7472(complete)).toEqual([]);
  });

  it('generates a structured, privacy-safe preparation summary', () => {
    const sampleValues = {};
    journey.workflow.fields.forEach((field) => {
      sampleValues[field.id] = field.options ? field.options[0] : 'Test entry';
    });
    const firstGroup = CHECKLIST_GROUPS_7472[0];
    const checked = { [firstGroup.heading + ':0']: true };
    const summary = buildPreparationSummary_7472(sampleValues, checked);

    expect(summary).toContain('Issue: #7472');
    expect(summary).toContain('AUTHORITY & ESCALATION PATHWAY');
    expect(summary).toContain('[x] ' + firstGroup.items[0]);
    expect(summary).toContain('DISCLAIMER');
  });
});
