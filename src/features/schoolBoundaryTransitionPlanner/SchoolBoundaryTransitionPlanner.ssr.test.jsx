import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import SchoolBoundaryTransitionPlanner from './SchoolBoundaryTransitionPlanner.jsx';

describe('SchoolBoundaryTransitionPlanner SSR safety', () => {
  it('renders static markup without window/localStorage errors', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <SchoolBoundaryTransitionPlanner />
      </MemoryRouter>
    );
    expect(html).toContain('Public District Government School Boundary Change Notice');
    expect(html).toContain('Informational Only');
    expect(html).toContain('ZP-PUNE/EDU/CATCH/2026-118-CORR1');
  });
});
