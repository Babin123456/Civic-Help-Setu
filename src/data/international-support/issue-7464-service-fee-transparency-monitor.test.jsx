import { describe, expect, it } from 'vitest';
import journey, {
  AUTHORITIES_7464,
  CHECKLIST_GROUPS_7464,
  FRESHNESS_STATUSES_7464,
  buildPreparationSummary_7464,
  validateWorkflowValues_7464,
} from './issue-7464-service-fee-transparency-monitor.js';

describe('Issue #7464 service-fee-transparency-monitor', () => {
  it('exports complete issue metadata and official https links', () => {
    expect(journey.issue).toBe(7464);
    expect(journey.id).toBe('service-fee-transparency-monitor');
    expect(journey.tasks.length).toBeGreaterThanOrEqual(5);
    expect(journey.resources.length).toBeGreaterThanOrEqual(2);
    journey.resources.forEach((resource) => expect(resource.url).toMatch(/^https:\/\//));
    expect(typeof journey.tool).toBe('function');
  });

  it('defines authority matrix, checklist groups, and freshness statuses', () => {
    expect(AUTHORITIES_7464.length).toBeGreaterThanOrEqual(4);
    expect(CHECKLIST_GROUPS_7464.length).toBeGreaterThanOrEqual(3);
    expect(FRESHNESS_STATUSES_7464.length).toBeGreaterThan(0);
  });

  it('validates required workflow fields accurately', () => {
    const missing = validateWorkflowValues_7464({});
    expect(missing.length).toBeGreaterThan(0);

    const complete = {};
    journey.workflow.fields.forEach((field) => {
      if (field.required) {
        complete[field.id] = field.options ? field.options[0] : 'Sample Value';
      }
    });
    expect(validateWorkflowValues_7464(complete)).toEqual([]);
  });

  it('generates a structured, privacy-safe preparation summary', () => {
    const sampleValues = {};
    journey.workflow.fields.forEach((field) => {
      sampleValues[field.id] = field.options ? field.options[0] : 'Test entry';
    });
    const firstGroup = CHECKLIST_GROUPS_7464[0];
    const checked = { [firstGroup.heading + ':0']: true };
    const summary = buildPreparationSummary_7464(sampleValues, checked);

    expect(summary).toContain('Issue: #7464');
    expect(summary).toContain('AUTHORITY & ESCALATION PATHWAY');
    expect(summary).toContain('[x] ' + firstGroup.items[0]);
    expect(summary).toContain('DISCLAIMER');
  });
});
