import { useState, useMemo } from 'react';
import { MAX_SEARCH_LENGTH, MAX_ELIGIBILITY_LENGTH } from '../../utils/searchParams';
import { Search, X, ArrowUpDown, RotateCcw, Loader2 } from 'lucide-react';
import DepartmentFilterSelect from './DepartmentFilterSelect';
import FeeAndSpeedFilter from './FeeAndSpeedFilter';
import JurisdictionFilterSelect from './JurisdictionFilterSelect';
import { useVoiceSearch } from '../../hooks/useVoiceSearch';
import VoiceSearchPanel, { VoiceMicButton } from '../common/VoiceSearchPanel';
import './FilterToolbar.responsive.css';

export const highlightSuggestionMatch = (label, query) => {
  const text = String(label ?? '');
  const term = String(query ?? '').trim();
  const matchIndex = term ? text.toLowerCase().indexOf(term.toLowerCase()) : -1;
  if (matchIndex < 0) return text;

  return (
    <>
      {text.slice(0, matchIndex)}
      <mark
        style={{
          padding: '0.05rem 0.15rem',
          borderRadius: '0.2rem',
          background: 'var(--accent-light, rgba(59, 130, 246, 0.2))',
          color: 'var(--text-primary)',
          fontWeight: 800,
        }}
      >
        {text.slice(matchIndex, matchIndex + term.length)}
      </mark>
      {text.slice(matchIndex + term.length)}
    </>
  );
};
const FilterToolbar = ({
  searchQuery,
  onSearchChange,
  searchSuggestions = [],
  selectedMode,
  onModeChange,
  eligibility = '',
  onEligibilityChange = () => {},
  selectedDifficulty,
  onDifficultyChange,
  departments = [],
  selectedDepartment = 'All',
  onDepartmentChange = () => {},
  selectedState = 'All',
  selectedDistrict = 'All',
  districtOptions = [],
  beneficiaryOptions = [],
  selectedBeneficiary = 'All',
  onBeneficiaryChange = () => {},
  selectedScope = 'All',
  onScopeChange = () => {},
  onStateChange = () => {},
  onDistrictChange = () => {},
  feeType = 'All',
  onFeeTypeChange = () => {},
  speedFilter = 'All',
  onSpeedFilterChange = () => {},
  sortBy,
  onSortChange,
  totalResults,
  isSearchPending = false,
  onResetFilters,
  hasActiveFilters,
}) => {
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [activeSuggestion, setActiveSuggestion] = useState(-1);
  const [voicePanelOpen, setVoicePanelOpen] = useState(false);

  const suggestionListId = 'service-search-suggestions';
  const voice = useVoiceSearch();

  // Compute number of active filters to show in badge
  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (searchQuery) count += 1;
    if (selectedDepartment && selectedDepartment !== 'All') count += 1;
    if (selectedState && selectedState !== 'All') count += 1;
    if (selectedDistrict && selectedDistrict !== 'All') count += 1;
    if (selectedBeneficiary && selectedBeneficiary !== 'All') count += 1;
    if (selectedScope && selectedScope !== 'All') count += 1;
    if (feeType && feeType !== 'All') count += 1;
    if (speedFilter && speedFilter !== 'All') count += 1;
    if (selectedMode && selectedMode !== 'All') count += 1;
    if (eligibility.trim()) count += 1;
    if (selectedDifficulty && selectedDifficulty !== 'All') count += 1;
    if (sortBy && sortBy !== 'relevance') count += 1;
    return count;
  }, [
    searchQuery,
    selectedDepartment,
    selectedState,
    selectedDistrict,
    selectedBeneficiary,
    selectedScope,
    feeType,
    speedFilter,
    selectedMode,
    eligibility,
    selectedDifficulty,
    sortBy,
  ]);

  const activeFilterChips = useMemo(() => {
    const chips = [];
    const add = (key, label, onRemove) => chips.push({ key, label, onRemove });
    if (searchQuery) add('search', `Search: ${searchQuery}`, () => onSearchChange(''));
    if (selectedDepartment && selectedDepartment !== 'All') add('department', `Department: ${selectedDepartment}`, () => onDepartmentChange('All'));
    if (selectedState && selectedState !== 'All') add('state', `State: ${selectedState}`, () => onStateChange('All'));
    if (selectedDistrict && selectedDistrict !== 'All') add('district', `District: ${selectedDistrict}`, () => onDistrictChange('All'));
    if (selectedBeneficiary && selectedBeneficiary !== 'All') add('beneficiary', `Beneficiary: ${selectedBeneficiary}`, () => onBeneficiaryChange('All'));
    if (selectedScope && selectedScope !== 'All') add('scope', `Scope: ${selectedScope}`, () => onScopeChange('All'));
    if (feeType && feeType !== 'All') add('fee', `Fee: ${feeType}`, () => onFeeTypeChange('All'));
    if (speedFilter && speedFilter !== 'All') add('speed', `Speed: ${speedFilter}`, () => onSpeedFilterChange('All'));
    if (selectedMode && selectedMode !== 'All') add('mode', `Mode: ${selectedMode}`, () => onModeChange('All'));
    if (eligibility.trim()) add('eligibility', `Eligibility: ${eligibility}`, () => onEligibilityChange(''));
    if (selectedDifficulty && selectedDifficulty !== 'All') add('difficulty', `Difficulty: ${selectedDifficulty}`, () => onDifficultyChange('All'));
    if (sortBy && sortBy !== 'relevance') add('sort', `Sort: ${sortBy}`, () => onSortChange('relevance'));
    return chips;
  }, [
    searchQuery, onSearchChange, selectedDepartment, onDepartmentChange,
    selectedState, onStateChange, selectedDistrict, onDistrictChange,
    selectedBeneficiary, onBeneficiaryChange, selectedScope, onScopeChange,
    feeType, onFeeTypeChange, speedFilter, onSpeedFilterChange,
    selectedMode, onModeChange, eligibility, onEligibilityChange,
    selectedDifficulty, onDifficultyChange, sortBy, onSortChange,
  ]);

  const chooseSuggestion = (suggestion) => {
    onSearchChange(suggestion.label);
    setSuggestionsOpen(false);
    setActiveSuggestion(-1);
  };

  const handleSearchKeyDown = (event) => {
    if (!searchSuggestions.length) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setSuggestionsOpen(true);
      setActiveSuggestion((current) => Math.min(current + 1, searchSuggestions.length - 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveSuggestion((current) => Math.max(current - 1, 0));
    } else if (event.key === 'Enter' && suggestionsOpen && activeSuggestion >= 0) {
      event.preventDefault();
      chooseSuggestion(searchSuggestions[activeSuggestion]);
    } else if (event.key === 'Escape') {
      setSuggestionsOpen(false);
      setActiveSuggestion(-1);
    }
  };

  return (
    <div
      className="filter-toolbar-container"
      style={{
        background: 'var(--glass-bg, rgba(255, 255, 255, 0.03))',
        border: '1px solid var(--border-light, rgba(255, 255, 255, 0.1))',
        borderRadius: '1.25rem',
        padding: '1.25rem 1.5rem',
        marginBottom: '1.75rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '1.15rem',
        boxShadow: '0 8px 24px rgba(0, 0, 0, 0.05)',
      }}
    >
      {/* Top Section: Prominent Search Input & Status Summary */}
      <div
        className="service-search-row"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '1rem',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <div
          className="service-search-control"
          style={{ position: 'relative', flex: '1 1 340px' }}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) {
              setSuggestionsOpen(false);
              setActiveSuggestion(-1);
            }
          }}
        >
          <Search
            size={18}
            style={{
              position: 'absolute',
              left: '1.15rem',
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--text-tertiary)',
              pointerEvents: 'none',
            }}
          />
          <input
            type="text"
            aria-label="Search public services"
            maxLength={MAX_SEARCH_LENGTH}
            placeholder="Search by title, documents, or keywords..."
            value={searchQuery}
            onChange={(e) => {
              onSearchChange(e.target.value);
              setSuggestionsOpen(true);
              setActiveSuggestion(-1);
            }}
            onFocus={() => setSuggestionsOpen(true)}
            onKeyDown={handleSearchKeyDown}
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={suggestionsOpen && searchSuggestions.length > 0}
            aria-controls={suggestionListId}
            aria-activedescendant={activeSuggestion >= 0 ? `service-suggestion-${activeSuggestion}` : undefined}
            className="input-field service-search-input"
            style={{
              padding: '0.75rem 5.4rem 0.75rem 3rem',
              fontSize: '0.95rem',
              borderRadius: '99px',
              width: '100%',
              border: '1px solid var(--border-light)',
              background: 'var(--bg-main)',
              color: 'var(--text-primary)',
            }}
          />
          <div
            style={{
              position: 'absolute',
              right: '0.65rem',
              top: '50%',
              transform: 'translateY(-50%)',
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
            }}
            className="service-search-actions"
          >
            {searchQuery && (
              <button
                type="button"
                onClick={(event) => { onSearchChange(''); event.currentTarget.closest('.service-search-control')?.querySelector('input')?.focus(); }}
                aria-label="Clear search"
                style={{
                  color: 'var(--text-tertiary)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  background: 'transparent',
                  border: 'none',
                  padding: '4px',
                }}
              >
                <X size={16} />
              </button>
            )}
            <VoiceMicButton
              isListening={voice.isListening}
              supported={voice.supported}
              onClick={() => {
                setVoicePanelOpen(true);
                voice.requestStartListening();
              }}
              size={16}
              labelStart="Start voice search"
              labelStop="Stop voice search"
              style={{ padding: '0.35rem' }}
            />
          </div>
          {suggestionsOpen && searchSuggestions.length > 0 && (
            <ul
              id={suggestionListId}
              role="listbox"
              aria-label="Suggested service searches"
              style={{
                position: 'absolute',
                zIndex: 25,
                top: 'calc(100% + 0.4rem)',
                left: 0,
                right: 0,
                margin: 0,
                padding: '0.5rem',
                listStyle: 'none',
                boxSizing: 'border-box',
                maxHeight: 'min(22rem, 60vh)',
                overflowY: 'auto',
                overscrollBehavior: 'contain',
                border: '1px solid var(--border-light)',
                borderRadius: '0.9rem',
                background: 'var(--bg-main)',
                boxShadow: '0 14px 32px rgba(0, 0, 0, 0.18)',
              }}
            >
              {searchSuggestions.map((suggestion, index) => (
                <li key={`${suggestion.kind}-${suggestion.label}`}>
                  <button
                    id={`service-suggestion-${index}`}
                    type="button"
                    role="option"
                    aria-selected={activeSuggestion === index}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => chooseSuggestion(suggestion)}
                    style={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.85rem',
                      minHeight: '2.85rem',
                      minWidth: 0,
                      boxSizing: 'border-box',
                      padding: '0.7rem 0.85rem',
                      border: 'none',
                      borderRadius: '0.6rem',
                      background: activeSuggestion === index ? 'var(--glass-bg)' : 'transparent',
                      color: 'var(--text-primary)',
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <span style={{ minWidth: 0, flex: 1, overflowWrap: 'anywhere', lineHeight: 1.4 }}>
                      {highlightSuggestionMatch(suggestion.label, searchQuery)}
                    </span>
                    <span style={{ color: 'var(--text-tertiary)', fontSize: '0.72rem', flex: '0 0 auto', whiteSpace: 'nowrap' }}>
                      {suggestion.kind}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Results Counter & Reset Filter Pill */}
        <div className="service-search-summary" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              fontSize: '0.88rem',
              color: 'var(--text-secondary)',
              fontWeight: '600',
            }}
          >
            <span>
              Showing <strong style={{ color: 'var(--text-primary)' }}>{totalResults}</strong> {totalResults === 1 ? 'service guide' : 'service guides'}
            </span>
            {isSearchPending && (
              <span
                role="status"
                aria-live="polite"
                aria-atomic="true"
                aria-label="Service search progress"
                aria-busy="true"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', color: 'var(--accent-main)', fontSize: '0.82rem', fontWeight: 600 }}
              >
                <Loader2 size={14} aria-hidden="true" className="animate-spin" />
                Updating results…
              </span>
            )}
            {activeFilterCount > 0 && (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background: 'var(--accent-main)',
                  color: 'var(--bg-main)',
                  fontSize: '0.75rem',
                  fontWeight: '700',
                  borderRadius: '99px',
                  padding: '0.1rem 0.5rem',
                  marginLeft: '0.25rem',
                }}
                aria-label={`${activeFilterCount} active filters`}
                aria-live="polite"
                aria-atomic="true"
              >
                {activeFilterCount} active
              </span>
            )}
          </div>

          {hasActiveFilters && activeFilterChips.length <= 1 && (
            <button
              type="button"
              onClick={onResetFilters}
              aria-label="Reset all filters"
              title="Clear the search and every selected service filter"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                fontSize: '0.82rem',
                color: 'var(--accent-main)',
                fontWeight: '600',
                cursor: 'pointer',
                background: 'rgba(56, 189, 248, 0.1)',
                border: '1px solid rgba(56, 189, 248, 0.3)',
                padding: '0.35rem 0.75rem',
                borderRadius: '99px',
                transition: 'all 0.2s ease',
              }}
            >
              <RotateCcw size={12} />
              <span>Reset all</span>
            </button>
          )}
        </div>
      </div>

      {activeFilterChips.length > 0 && (
        <section className="active-filter-chips" aria-label="Active service filters">
          <div className="active-filter-chips__header">
            <h3>Active filters</h3>
            {activeFilterChips.length > 1 && (
              <button type="button" className="active-filter-chips__clear" onClick={onResetFilters}>
                Clear all
              </button>
            )}
          </div>
          <ul className="active-filter-chips__list">
            {activeFilterChips.map((chip) => (
              <li key={chip.key}>
                <button
                  type="button"
                  className="active-filter-chip"
                  onClick={chip.onRemove}
                  aria-label={`Remove ${chip.label} filter`}
                >
                  <span>{chip.label}</span>
                  <X size={13} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <VoiceSearchPanel
        voice={voice}
        isOpen={voicePanelOpen}
        compact
        submitLabel="Apply to search"
        onClose={() => setVoicePanelOpen(false)}
        onSubmitQuery={(cleanText) => {
          onSearchChange(cleanText);
          voice.clearTranscript();
          setVoicePanelOpen(false);
        }}
        onSelectService={(match) => {
          if (match?.service?.name) {
            voice.setTranscriptDraft(match.service.name);
          }
        }}
      />

      <div className={`service-filter-drawer${mobileFiltersOpen ? ' is-open' : ''}`}>
        <button
          type="button"
          className="service-filter-drawer__toggle"
          aria-expanded={mobileFiltersOpen}
          aria-controls="service-filter-drawer-content"
          onClick={() => setMobileFiltersOpen((open) => !open)}
        >
          <span>Filter services</span>
          <span className="service-filter-drawer__count">
            {Math.max(activeFilterCount - (searchQuery ? 1 : 0), 0)} active
          </span>
          <span className="service-filter-drawer__action">{mobileFiltersOpen ? 'Hide filters' : 'Show filters'}</span>
        </button>
        <div id="service-filter-drawer-content" className="service-filter-drawer__content">
      {/* Middle Filter Group: Department & Geographic Jurisdiction */}
      <div
        className="filter-group-row"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
          gap: '1rem',
          paddingTop: '0.75rem',
          borderTop: '1px solid var(--border-light)',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          <label style={{ fontSize: '0.78rem', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--text-tertiary)' }}>
            Authority & Department
          </label>
          <DepartmentFilterSelect
            departments={departments}
            selectedDepartment={selectedDepartment}
            onDepartmentChange={onDepartmentChange}
          />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          <label style={{ fontSize: '0.78rem', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--text-tertiary)' }}>
            State / District Scope
          </label>
          <JurisdictionFilterSelect
            state={selectedState}
            district={selectedDistrict}
            districtOptions={districtOptions}
            onStateChange={onStateChange}
            onDistrictChange={onDistrictChange}
          />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          <label htmlFor="service-beneficiary-filter" style={{ fontSize: '0.78rem', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--text-tertiary)' }}>Beneficiary group</label>
          <select id="service-beneficiary-filter" value={selectedBeneficiary} onChange={(event) => onBeneficiaryChange(event.target.value)} style={{ padding: '0.45rem 0.75rem', borderRadius: '0.6rem', border: '1px solid var(--border-light)', background: 'var(--glass-bg)', color: 'var(--text-primary)' }}>
            <option value="All">All beneficiary groups</option>
            {beneficiaryOptions.map((option) => <option key={option} value={option}>{option}</option>)}
          </select>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          <label htmlFor="service-scope-filter" style={{ fontSize: '0.78rem', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--text-tertiary)' }}>Government scope</label>
          <select id="service-scope-filter" value={selectedScope} onChange={(event) => onScopeChange(event.target.value)} style={{ padding: '0.45rem 0.75rem', borderRadius: '0.6rem', border: '1px solid var(--border-light)', background: 'var(--glass-bg)', color: 'var(--text-primary)' }}>
            <option value="All">Central and state</option><option value="Central">Central</option><option value="State">State / district</option><option value="Local">Local body</option>
          </select>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          <label style={{ fontSize: '0.78rem', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--text-tertiary)' }}>
            Fee Structure & Speed
          </label>
          <FeeAndSpeedFilter
            feeType={feeType}
            onFeeTypeChange={onFeeTypeChange}
            speedFilter={speedFilter}
            onSpeedFilterChange={onSpeedFilterChange}
          />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          <label htmlFor="service-eligibility-filter" style={{ fontSize: '0.78rem', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--text-tertiary)' }}>
            Eligibility mentions
          </label>
          <input
            id="service-eligibility-filter"
            type="search"
            value={eligibility}
            maxLength={MAX_ELIGIBILITY_LENGTH}
            onChange={(event) => onEligibilityChange(event.target.value)}
            placeholder="e.g. resident, birth, income"
            aria-describedby="service-eligibility-filter-help"
            style={{ padding: '0.45rem 0.75rem', borderRadius: '0.6rem', border: '1px solid var(--border-light)', background: 'var(--glass-bg)', color: 'var(--text-primary)' }}
          />
          <small id="service-eligibility-filter-help" style={{ color: 'var(--text-tertiary)' }}>
            Searches the published eligibility text. It does not decide whether you qualify.
          </small>
        </div>
      </div>

      {/* Bottom Filter Group: Application Mode, Complexity, and Sorting Facets */}
      <div
        className="filter-facets-row"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '1.25rem',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingTop: '0.75rem',
          borderTop: '1px solid var(--border-light)',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1.25rem', alignItems: 'center' }}>
          {/* Application Mode Filter */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.85rem' }}>
            <span style={{ color: 'var(--text-tertiary)', fontWeight: '600' }}>Mode:</span>
            {['All', 'Online', 'Offline', 'Hybrid'].map((m) => {
              const isSelected = selectedMode === m;
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => onModeChange(m)}
                  aria-pressed={isSelected}
                  style={{
                    padding: '0.3rem 0.75rem',
                    borderRadius: '99px',
                    fontSize: '0.8rem',
                    fontWeight: '600',
                    background: isSelected ? 'var(--text-primary)' : 'var(--glass-bg)',
                    color: isSelected ? 'var(--bg-main)' : 'var(--text-secondary)',
                    border: isSelected ? '1px solid transparent' : '1px solid var(--border-light)',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                >
                  {m}
                </button>
              );
            })}
          </div>

          {/* Difficulty Filter */}
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.45rem', fontSize: '0.85rem' }}>
            <span style={{ color: 'var(--text-tertiary)', fontWeight: '600' }}>Difficulty:</span>
            {['All', 'Easy', 'Medium', 'Hard'].map((d) => {
              const isSelected = selectedDifficulty === d;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => onDifficultyChange(d)}
                  aria-pressed={isSelected}
                  style={{
                    padding: '0.3rem 0.75rem',
                    borderRadius: '99px',
                    fontSize: '0.8rem',
                    fontWeight: '600',
                    background: isSelected ? 'var(--text-primary)' : 'var(--glass-bg)',
                    color: isSelected ? 'var(--bg-main)' : 'var(--text-secondary)',
                    border: isSelected ? '1px solid transparent' : '1px solid var(--border-light)',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                >
                  {d}
                </button>
              );
            })}
          </div>
        </div>

        {/* Sort Selector */}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem' }}>
          <ArrowUpDown size={14} color="var(--text-tertiary)" aria-hidden="true" />
          <label htmlFor="directory-sort-select" style={{ color: 'var(--text-tertiary)', fontWeight: '600' }}>
            Sort:
          </label>
          <select
            id="directory-sort-select"
            value={sortBy}
            onChange={(e) => onSortChange(e.target.value)}
            aria-label="Sort service guides"
            style={{
              padding: '0.38rem 0.85rem',
              borderRadius: '99px',
              fontSize: '0.825rem',
              background: 'var(--glass-bg)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-light)',
              cursor: 'pointer',
              outline: 'none',
            }}
          >
            <option value="relevance" style={{ background: 'var(--bg-main)' }}>Most Relevant</option>
            <option value="verified-desc" style={{ background: 'var(--bg-main)' }}>Recently Verified (Newest first)</option>
            <option value="verified-asc" style={{ background: 'var(--bg-main)' }}>Oldest Verified First</option>
            <option value="popularity" style={{ background: 'var(--bg-main)' }}>Most Popular</option>
            <option value="speed-asc" style={{ background: 'var(--bg-main)' }}>Fastest Processing</option>
            <option value="name-asc" style={{ background: 'var(--bg-main)' }}>Name (A – Z)</option>
            <option value="name-desc" style={{ background: 'var(--bg-main)' }}>Name (Z – A)</option>
            <option value="difficulty-asc" style={{ background: 'var(--bg-main)' }}>Difficulty (Easiest first)</option>
          </select>
          {(sortBy === 'verified-desc' || sortBy === 'verified-asc') && (
            <span role="status" aria-live="polite" style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
              Records without a review date are listed last.
            </span>
          )}
        </div>
      </div>
        </div>
        <div className="service-filter-drawer__footer">
          <button type="button" className="service-filter-drawer__reset" onClick={() => { onResetFilters?.(); setMobileFiltersOpen(false); }}>Reset filters</button>
          <button type="button" className="btn btn-primary" onClick={() => setMobileFiltersOpen(false)}>Apply filters</button>
        </div>
      </div>
    </div>
  );
};

export default FilterToolbar;
