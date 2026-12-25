import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import DepartmentFilterSelect from './DepartmentFilterSelect';

describe('DepartmentFilterSelect', () => {
  it('renders a labelled, width-constrained select with a clear default option', () => {
    const html = renderToStaticMarkup(
      <DepartmentFilterSelect departments={['Revenue Department']} selectedDepartment="All" onDepartmentChange={vi.fn()} />
    );

    expect(html).toContain('aria-label="Filter by department or ministry"');
    expect(html).toContain('All Ministries &amp; Departments');
    expect(html).toContain('width:100%');
    expect(html).toContain('min-width:0');
  });

  it('preserves long department names and exposes the full label as an option title', () => {
    const longName = 'Department of Social Welfare and Empowerment of Persons with Disabilities';
    const html = renderToStaticMarkup(
      <DepartmentFilterSelect departments={[longName]} selectedDepartment={longName} />
    );

    expect(html).toContain(`title="${longName}"`);
    expect(html).toContain(longName);
    expect(html).toContain('overflow-wrap:anywhere');
  });
});
