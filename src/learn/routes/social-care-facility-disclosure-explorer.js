export default [
  {
    path: 'social-care-facility-disclosure-explorer',
    title: 'Public Government Social Care Facility Service Standard & Complaint Outcome Disclosure Explorer',
    summary:
      'Standards-to-action explorer connecting published service charters, inspection summaries, complaint process descriptions, and authority-issued corrective action updates — keeping complainant identities private, separating official data from derived analysis and public submissions, and visibly flagging stale, conflicting, and unavailable records without unsupported facility ratings.',
    load: () => import('../../features/socialCareFacilityExplorer/SocialCareFacilityExplorer.jsx'),
  },
];
