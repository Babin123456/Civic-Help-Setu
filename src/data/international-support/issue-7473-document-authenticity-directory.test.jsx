import { describe, expect, it } from 'vitest';
import journey, {
  AUTHORITIES_7473,
  CHECKLIST_GROUPS_7473,
  FRESHNESS_STATUSES_7473,
  buildPreparationSummary_7473,
  validateWorkflowValues_7473,
} from './issue-7473-document-authenticity-directory.js';

describe('Issue #7473 document-authenticity-directory', () => {
  it('exports complete issue metadata and official https links', () => {
    expect(journey.issue).toBe(7473);
    expect(journey.id).toBe('document-authenticity-directory');
    expect(journey.tasks.length).toBeGreaterThanOrEqual(5);
    expect(journey.resources.length).toBeGreaterThanOrEqual(2);
    journey.resources.forEach((resource) => expect(resource.url).toMatch(/^https:\/\//));
    expect(typeof journey.tool).toBe('function');
  });

  it('defines authority matrix, checklist groups, and freshness statuses', () => {
    expect(AUTHORITIES_7473.length).toBeGreaterThanOrEqual(4);
    expect(CHECKLIST_GROUPS_7473.length).toBeGreaterThanOrEqual(3);
    expect(FRESHNESS_STATUSES_7473.length).toBeGreaterThan(0);
  });

  it('validates required workflow fields accurately', () => {
    const missing = validateWorkflowValues_7473({});
    expect(missing.length).toBeGreaterThan(0);

    const complete = {};
    journey.workflow.fields.forEach((field) => {
      if (field.required) {
        complete[field.id] = field.options ? field.options[0] : 'Sample Value';
      }
    });
    expect(validateWorkflowValues_7473(complete)).toEqual([]);
  });

  it('generates a structured, privacy-safe preparation summary', () => {
    const sampleValues = {};
    journey.workflow.fields.forEach((field) => {
      sampleValues[field.id] = field.options ? field.options[0] : 'Test entry';
    });
    const firstGroup = CHECKLIST_GROUPS_7473[0];
    const checked = { [firstGroup.heading + ':0']: true };
    const summary = buildPreparationSummary_7473(sampleValues, checked);

    expect(summary).toContain('Issue: #7473');
    expect(summary).toContain('AUTHORITY & ESCALATION PATHWAY');
    expect(summary).toContain('[x] ' + firstGroup.items[0]);
    expect(summary).toContain('DISCLAIMER');
  });
});
