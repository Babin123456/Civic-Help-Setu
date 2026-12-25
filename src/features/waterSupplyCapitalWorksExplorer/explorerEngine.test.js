import { describe, expect, it } from 'vitest';
import { DEFAULT_AS_OF, INITIAL_RECORDS } from './catalog.js';
import { buildProjectGraph, buildProjectTimeline, filterProjectNodes } from './explorerEngine.js';

describe('waterSupplyCapitalWorksExplorer engine', () => {
  it('builds a project graph keeping completion and household availability distinct', () => {
    const graph = buildProjectGraph(INITIAL_RECORDS, DEFAULT_AS_OF);
    expect(graph.nodes.length).toBe(6);
    expect(graph.kpis.completionCertificatesIssued).toBeGreaterThanOrEqual(3);
    expect(graph.kpis.completionWithoutAvailability).toBeGreaterThanOrEqual(1);
    expect(graph.kpis.conflictingProjects).toBe(1);
    expect(graph.traceability.untraceableCount).toBe(0);

    const eastCorridor = graph.nodes.find((n) => n.project.id === 'proj-wsc-002');
    expect(eastCorridor.project.completionStage).toBe('completion_certificate_issued');
    expect(eastCorridor.project.connectionStage).toBe('not_opened');
    expect(eastCorridor.project.wardServiceStage).toBe('unavailable');
    expect(eastCorridor.hasCompletionWithoutHouseholdNotice).toBe(true);
    expect(eastCorridor.allGeoClaimsCited).toBe(true);
  });

  it('filters across source text, district, health state, and distinct stages', () => {
    const graph = buildProjectGraph(INITIAL_RECORDS, DEFAULT_AS_OF);
    expect(filterProjectNodes(graph.nodes, { district: 'Jaipur' })).toHaveLength(1);
    expect(filterProjectNodes(graph.nodes, { healthStatus: 'conflicting' })).toHaveLength(1);
    expect(filterProjectNodes(graph.nodes, { connectionStage: 'not_opened' }).length).toBeGreaterThanOrEqual(2);
    expect(filterProjectNodes(graph.nodes, { query: 'PMC/WS/CC-2026/014' })).toHaveLength(1);
  });

  it('produces chronological timelines including archived project revisions', () => {
    const graph = buildProjectGraph(INITIAL_RECORDS, DEFAULT_AS_OF);
    const ward14 = graph.nodes.find((n) => n.project.id === 'proj-wsc-001');
    const timeline = buildProjectTimeline(ward14);
    expect(timeline.some((e) => e.kind === 'archived_revision')).toBe(true);
    expect(timeline.some((e) => e.category === 'connection_programme')).toBe(true);
    expect(timeline.some((e) => e.category === 'ward_service_update')).toBe(true);
  });
});
