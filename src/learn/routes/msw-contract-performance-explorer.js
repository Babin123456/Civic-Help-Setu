export default [
  {
    path: 'msw-contract-performance-explorer',
    title: 'Public State MSW Processing Contract Performance Disclosure Explorer',
    summary:
      'Link municipal solid waste processing contract targets, facilities, monthly performance disclosures, inspection findings, corrective notices, source checksums, and editorial reviews — keeping official, derived, and community data strictly separate with no compliance verdict.',
    load: () =>
      import('../../features/mswContractPerformanceExplorer/MswContractPerformanceExplorer.jsx'),
  },
];
