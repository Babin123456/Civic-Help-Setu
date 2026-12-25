import { Building2 } from 'lucide-react';

const DepartmentFilterSelect = ({
  departments = [],
  selectedDepartment = 'All',
  onDepartmentChange = () => {},
}) => {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.55rem',
        width: '100%',
        minWidth: 0,
      }}
    >
      <Building2 size={17} color="var(--text-tertiary)" aria-hidden="true" />
      <select
        value={selectedDepartment}
        onChange={(event) => onDepartmentChange(event.target.value)}
        aria-label="Filter by department or ministry"
        className="input-field"
        style={{
          flex: '1 1 auto',
          width: '100%',
          minWidth: 0,
          maxWidth: '100%',
          boxSizing: 'border-box',
          padding: '0.55rem 0.8rem',
          fontSize: '0.875rem',
          lineHeight: 1.4,
          borderRadius: '0.65rem',
          background: 'var(--glass-bg)',
          border: '1px solid var(--border-light)',
          color: 'var(--text-primary)',
          cursor: 'pointer',
          textOverflow: 'ellipsis',
        }}
      >
        <option value="All">All Ministries &amp; Departments</option>
        {departments.map((department) => (
          <option
            key={department}
            value={department}
            title={department}
            style={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}
          >
            {department}
          </option>
        ))}
      </select>
    </div>
  );
};

export default DepartmentFilterSelect;
