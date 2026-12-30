import { describe, expect, it } from 'vitest';
import journey, {
  AUTHORITIES_7458,
  CHECKLIST_GROUPS_7458,
  FRESHNESS_STATUSES_7458,
  buildPreparationSummary_7458,
  validateWorkflowValues_7458,
} from './issue-7458-document-checklist-versioning.js';

describe('Issue #7458 document-checklist-versioning', () => {
  it('exports complete issue metadata and official https links', () => {
    expect(journey.issue).toBe(7458);
    expect(journey.id).toBe('document-checklist-versioning');
    expect(journey.tasks.length).toBeGreaterThanOrEqual(5);
    expect(journey.resources.length).toBeGreaterThanOrEqual(2);
    journey.resources.forEach((resource) => expect(resource.url).toMatch(/^https:\/\//));
    expect(typeof journey.tool).toBe('function');
  });

  it('defines authority matrix, checklist groups, and freshness statuses', () => {
    expect(AUTHORITIES_7458.length).toBeGreaterThanOrEqual(4);
    expect(CHECKLIST_GROUPS_7458.length).toBeGreaterThanOrEqual(3);
    expect(FRESHNESS_STATUSES_7458.length).toBeGreaterThan(0);
  });

  it('validates required workflow fields accurately', () => {
    const missing = validateWorkflowValues_7458({});
    expect(missing.length).toBeGreaterThan(0);

    const complete = {};
    journey.workflow.fields.forEach((field) => {
      if (field.required) {
        complete[field.id] = field.options ? field.options[0] : 'Sample Value';
      }
    });
    expect(validateWorkflowValues_7458(complete)).toEqual([]);
  });

  it('generates a structured, privacy-safe preparation summary', () => {
    const sampleValues = {};
    journey.workflow.fields.forEach((field) => {
      sampleValues[field.id] = field.options ? field.options[0] : 'Test entry';
    });
    const firstGroup = CHECKLIST_GROUPS_7458[0];
    const checked = { [firstGroup.heading + ':0']: true };
    const summary = buildPreparationSummary_7458(sampleValues, checked);

    expect(summary).toContain('Issue: #7458');
    expect(summary).toContain('AUTHORITY & ESCALATION PATHWAY');
    expect(summary).toContain('[x] ' + firstGroup.items[0]);
    expect(summary).toContain('DISCLAIMER');
  });
});
