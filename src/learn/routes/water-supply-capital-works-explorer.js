export default [
  {
    path: 'water-supply-capital-works-explorer',
    title:
      'Public District Water Supply Capital Works & Household Service Connection Impact Explorer',
    summary:
      'Links sanctioned water-supply works, contracts, completion certificates, network commissioning notices, household connection programmes, and ward-level service updates — keeping completion distinct from household availability, citing official records for every geographic claim, separating official/derived/public-submission layers, and flagging stale, conflicting, and unavailable records without inferring missing data.',
    load: () =>
      import(
        '../../features/waterSupplyCapitalWorksExplorer/WaterSupplyCapitalWorksExplorer.jsx'
      ),
  },
];
