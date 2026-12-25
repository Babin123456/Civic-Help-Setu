import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import FilterToolbar, { highlightSuggestionMatch } from './FilterToolbar';

describe('FilterToolbar grouping and header (#566)', () => {
  const defaultProps = {
    searchQuery: '',
    onSearchChange: vi.fn(),
    searchSuggestions: [],
    selectedMode: 'All',
    onModeChange: vi.fn(),
    selectedDifficulty: 'All',
    onDifficultyChange: vi.fn(),
    departments: ['Revenue', 'Transport', 'UIDAI'],
    selectedDepartment: 'All',
    onDepartmentChange: vi.fn(),
    selectedState: 'All',
    selectedDistrict: 'All',
    beneficiaryOptions: ['Students', 'Senior citizens'],
    selectedBeneficiary: 'All',
    onBeneficiaryChange: vi.fn(),
    selectedScope: 'All',
    onScopeChange: vi.fn(),
    districtOptions: [],
    onStateChange: vi.fn(),
    onDistrictChange: vi.fn(),
    feeType: 'All',
    onFeeTypeChange: vi.fn(),
    speedFilter: 'All',
    onSpeedFilterChange: vi.fn(),
    sortBy: 'relevance',
    onSortChange: vi.fn(),
    totalResults: 42,
    onResetFilters: vi.fn(),
    hasActiveFilters: false,
  };

  it('renders search input with correct aria labels and total count', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <FilterToolbar {...defaultProps} />
      </MemoryRouter>
    );

    expect(html).toContain('aria-label="Search public services"');
    expect(html).toContain('Showing');
    expect(html).toContain('42');
    expect(html).toContain('service guides');
    expect(html).toContain('Authority &amp; Department');
    expect(html).toContain('State / District Scope');
    expect(html).toContain('Fee Structure &amp; Speed');
    expect(html).toContain('Beneficiary group');
    expect(html).toContain('Government scope');
    expect(html).toContain('Students');
    expect(html).toContain('Central');
  });

  it('renders active filter badge and reset all button when active filters exist', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <FilterToolbar
          {...defaultProps}
          searchQuery="driving"
          selectedMode="Online"
          hasActiveFilters={true}
        />
      </MemoryRouter>
    );

    expect(html).toContain('active filters');
    expect(html).toContain('2 active');
    expect(html).toContain('Clear all');
  });

  it('renders a removable chip for every active filter and a clear-all action', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <FilterToolbar
          {...defaultProps}
          searchQuery="driving"
          selectedDepartment="Transport"
          selectedState="Delhi"
          selectedBeneficiary="Students"
          selectedScope="State"
          selectedMode="Online"
          selectedDifficulty="Easy"
          hasActiveFilters
        />
      </MemoryRouter>
    );

    expect(html).toContain('aria-label="Active service filters"');
    expect(html).toContain('Search: driving');
    expect(html).toContain('Department: Transport');
    expect(html).toContain('State: Delhi');
    expect(html).toContain('Beneficiary: Students');
    expect(html).toContain('Scope: State');
    expect(html).toContain('Mode: Online');
    expect(html).toContain('Difficulty: Easy');
    expect(html).toContain('aria-label="Remove Search: driving filter"');
    expect(html).toContain('aria-label="Remove Department: Transport filter"');
    expect(html).toContain('Clear all');
  });

  it('does not render the active filter chip region when all filters are at their defaults', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter><FilterToolbar {...defaultProps} /></MemoryRouter>
    );

    expect(html).not.toContain('aria-label="Active service filters"');
    expect(html).not.toContain('active-filter-chip');
  });

  it('renders mode and difficulty filter facet buttons with correct aria-pressed states', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <FilterToolbar
          {...defaultProps}
          selectedMode="Online"
          selectedDifficulty="Easy"
        />
      </MemoryRouter>
    );

    expect(html).toContain('Mode:');
    expect(html).toContain('Online');
    expect(html).toContain('Offline');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('Difficulty:');
    expect(html).toContain('Easy');
    expect(html).toContain('Hard');
  });


  it('reflects the selected beneficiary and scope values in the controls', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <FilterToolbar
          {...defaultProps}
          selectedBeneficiary="Students"
          selectedScope="Central"
        />
      </MemoryRouter>
    );
    expect(html).toContain('id="service-beneficiary-filter"');
    expect(html).toContain('value="Students" selected');
    expect(html).toContain('id="service-scope-filter"');
    expect(html).toContain('value="Central" selected');
  });

  it('counts beneficiary and scope as active facets', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <FilterToolbar
          {...defaultProps}
          selectedBeneficiary="Senior citizens"
          selectedScope="State"
          hasActiveFilters
        />
      </MemoryRouter>
    );
    expect(html).toContain('2 active');
    expect(html).toContain('Reset all');
  });

  it('keeps the default all-groups and all-scopes choices available', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter><FilterToolbar {...defaultProps} /></MemoryRouter>
    );
    expect(html).toContain('All beneficiary groups');
    expect(html).toContain('Central and state');
    expect(html).toContain('State / district');
    expect(html).toContain('Local body');
  });

  it('renders sort selector dropdown with available options', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <FilterToolbar {...defaultProps} />
      </MemoryRouter>
    );

    expect(html).toContain('aria-label="Sort service guides"');
    expect(html).toContain('Most Relevant');
    expect(html).toContain('Fastest Processing');
    expect(html).toContain('Name (A – Z)');
  });
  it('announces when service search results are being recalculated', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <FilterToolbar {...defaultProps} isSearchPending />
      </MemoryRouter>
    );

    expect(html).toContain('role="status"');
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('Updating results…');
  });


  it('provides a labelled, keyboard-operable mobile filter drawer control', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <FilterToolbar {...defaultProps} selectedDepartment="Revenue" />
      </MemoryRouter>
    );

    expect(html).toContain('class="service-filter-drawer');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('aria-controls="service-filter-drawer-content"');
    expect(html).toContain('Filter services');
    expect(html).toContain('1 active');
    expect(html).toContain('id="service-filter-drawer-content"');
  });
});

describe('search suggestion highlighting', () => {
  it('highlights the first case-insensitive query match without changing the label text', () => {
    const html = renderToStaticMarkup(
      <span>{highlightSuggestionMatch('Driving Licence Services', 'driv')}</span>
    );

    expect(html).toContain('<mark');
    expect(html).toContain('>Driv</mark>');
    expect(html).toContain('ing Licence Services');
  });

  it('leaves labels unchanged when the query is empty or does not match', () => {
    expect(renderToStaticMarkup(<span>{highlightSuggestionMatch('PAN Card', '')}</span>)).toBe('<span>PAN Card</span>');
    expect(renderToStaticMarkup(<span>{highlightSuggestionMatch('PAN Card', 'passport')}</span>)).toBe('<span>PAN Card</span>');
  });
});
