export default [
  {
    path: 'shelter-inspection-tracker',
    title:
      'Public Government Shelter Facility Disaster Preparedness Inspection & Action Plan Tracker',
    summary:
      'Facility-level tracker linking preparedness inspections, recommended actions, responsible agencies, target dates, and follow-up verification memos — separating recommendations from verified closure, flagging stale and conflicting records, verifying SHA-256 document checksums, and distinctly labelling official, derived, and community-submitted layers without certifying readiness.',
    load: () =>
      import(
        '../../features/shelterInspectionTracker/ShelterInspectionTracker.jsx'
      ),
  },
];
