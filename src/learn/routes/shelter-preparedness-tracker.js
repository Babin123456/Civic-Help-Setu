export default [
  {
    path: 'shelter-preparedness-tracker',
    title: 'Public Government Shelter Facility Disaster Preparedness Inspection & Action Plan Tracker',
    summary:
      'Facility-level tracker linking shelter preparedness inspections, recommended actions, responsible agencies, target dates, and follow-up verification documents — keeping recommendations separate from verified closure, flagging stale and conflicting records, verifying document checksums, and separating official, derived, and community-submitted layers without certifying readiness.',
    load: () =>
      import(
        '../../features/shelterPreparednessTracker/ShelterPreparednessTracker.jsx'
      ),
  },
];
