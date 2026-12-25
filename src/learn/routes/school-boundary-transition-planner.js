export default [
  {
    path: 'school-boundary-transition-planner',
    title: 'Public District School Boundary Change Notice & Family Transition Planner',
    summary:
      'Compare official district school catchment orders, affected school lists, effective academic years, timelines, source checksums, and enquiry contacts — keeping official, derived, and community notes separate and referring uncertain address-level applicability to the education authority.',
    load: () =>
      import(
        '../../features/schoolBoundaryTransitionPlanner/SchoolBoundaryTransitionPlanner.jsx'
      ),
  },
];
