export default [
  {
    path: 'university-affiliation-history-explorer',
    title: 'State Public University Affiliation & Course Approval History Explorer',
    summary:
      'Explore versioned state public university affiliation orders, statutory regulator approvals, renewal periods, historical versions, conflicting or stale records, and official correction notices — without accrediting institutions.',
    load: () => import('../../features/universityAffiliationExplorer/UniversityAffiliationExplorer.jsx'),
  },
];
