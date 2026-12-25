export default [
  {
    path: 'transport-depot-maintenance-tracker',
    title: 'Public District Public Transport Depot Asset Maintenance & Passenger Impact Tracker',
    summary:
      'Links public depot asset inventories, maintenance contracts, dated work notices, service diversions, and passenger information updates — keeping planned and active work distinct, separating official records from derived analysis and public submissions, and visibly flagging stale, conflicting, and unavailable sources without fabricating live operational status.',
    load: () =>
      import(
        '../../features/transportDepotMaintenanceTracker/TransportDepotMaintenanceTracker.jsx'
      ),
  },
];
