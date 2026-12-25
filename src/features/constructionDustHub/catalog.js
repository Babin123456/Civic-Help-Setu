/**
 * Verified catalog for the Municipal Construction Dust Control Notice and
 * Citizen Evidence Coordination Hub (#5479, extended for #5499).
 *
 * Anti-fabrication & provenance rules:
 * - Only cite official government/regulator domains verified inside this repository.
 * - Never invent municipal fees, SLA deadlines, fine amounts, or unverified contacts.
 * - Track publishedDate, lastChecked, effectiveDate, and revokedDate/maxAgeDays so
 *   stale or revoked advisories are surfaced clearly and never shown as currently active.
 */

export const AGENCY_CATEGORIES = Object.freeze({
  MUNICIPAL: 'municipal',
  POLLUTION_CONTROL: 'pollution_control',
  CONSTRUCTION_SITE: 'construction_site',
});

export const AGENCY_CATEGORY_LABELS = Object.freeze({
  [AGENCY_CATEGORIES.MUNICIPAL]: 'Municipal nuisance & C&D debris',
  [AGENCY_CATEGORIES.POLLUTION_CONTROL]: 'Pollution-control & air directives',
  [AGENCY_CATEGORIES.CONSTRUCTION_SITE]: 'Construction site & building permit',
});

export const JURISDICTIONS = Object.freeze([
  { id: 'DL', label: 'Delhi (NCT) / NCR', cityLabel: 'Delhi / MCD jurisdiction' },
  { id: 'MH', label: 'Mumbai / Maharashtra', cityLabel: 'Mumbai / BMC jurisdiction' },
  { id: 'KA', label: 'Bengaluru / Karnataka', cityLabel: 'Bengaluru / BBMP jurisdiction' },
  { id: 'TN', label: 'Chennai / Tamil Nadu', cityLabel: 'Chennai / GCC jurisdiction' },
  { id: 'OTHER', label: 'Other city / ULB (National baseline)', cityLabel: 'Verify local ULB' },
]);

export const ISSUE_CATEGORIES = Object.freeze([
  {
    id: 'uncovered_stockpile',
    label: 'Uncovered soil, sand, or cement stockpile',
    description: 'Loose earth, sand, or fine construction material stored without visible cover or wind-break.',
    defaultAgencyRoles: [AGENCY_CATEGORIES.MUNICIPAL, AGENCY_CATEGORIES.POLLUTION_CONTROL],
    mitigationHint: 'Check published local rules for tarpaulin covering and water sprinkling.',
  },
  {
    id: 'unscreened_excavation',
    label: 'Unscreened demolition or excavation dust',
    description: 'Visible dust plume during digging, breaking, or demolition without screening barriers.',
    defaultAgencyRoles: [
      AGENCY_CATEGORIES.CONSTRUCTION_SITE,
      AGENCY_CATEGORIES.POLLUTION_CONTROL,
      AGENCY_CATEGORIES.MUNICIPAL,
    ],
    mitigationHint: 'Verify whether active GRAP or municipal dust-mitigation orders apply on the observation date.',
  },
  {
    id: 'debris_spill',
    label: 'Debris, silt, or rubble spill on road or drain',
    description: 'Construction rubble or wet silt observed outside site boundaries on footpaths, roads, or drains.',
    defaultAgencyRoles: [AGENCY_CATEGORIES.MUNICIPAL, AGENCY_CATEGORIES.CONSTRUCTION_SITE],
    mitigationHint: 'Check the Environment (Construction and Demolition) Waste Management Rules, 2025 and current local notices; do not infer a violation from an observation.',
  },
  {
    id: 'haulage_dust',
    label: 'Uncovered haulage or tracked mud/dust',
    description: 'Dust raised by dry sweeping or uncovered debris transport along public corridors.',
    defaultAgencyRoles: [AGENCY_CATEGORIES.MUNICIPAL, AGENCY_CATEGORIES.POLLUTION_CONTROL],
    mitigationHint: 'Do not record vehicle registration plates or bystander faces in shared summaries.',
  },
  {
    id: 'missing_barrier',
    label: 'Missing dust barrier or perimeter sheeting',
    description: 'No visible perimeter barricade or green shade-netting at an active public-facing work site.',
    defaultAgencyRoles: [AGENCY_CATEGORIES.CONSTRUCTION_SITE, AGENCY_CATEGORIES.MUNICIPAL],
    mitigationHint: 'Note as a visual observation only; do not infer permit or statutory violation status.',
  },
  {
    id: 'waste_burning',
    label: 'Suspected burning of construction waste/packaging',
    description: 'Visible smoke or burning of wood, plastic sheets, or site debris observed from a public area.',
    defaultAgencyRoles: [AGENCY_CATEGORIES.POLLUTION_CONTROL, AGENCY_CATEGORIES.MUNICIPAL],
    mitigationHint: 'In an active fire emergency, call 112 immediately before logging any civic note.',
  },
]);

export const RECORD_TYPES = Object.freeze({
  OBSERVATION: 'citizen_observation',
  MEASURED_READING: 'measured_reading_reference',
  OFFICIAL_NOTICE: 'official_violation_notice',
});

export const RECORD_TYPE_META = Object.freeze({
  [RECORD_TYPES.OBSERVATION]: {
    label: 'Citizen observation',
    badge: 'Unverified observation',
    explanation:
      'Visual or factual observation from a public area. This is NOT a measured pollution reading or an official violation finding.',
  },
  [RECORD_TYPES.MEASURED_READING]: {
    label: 'Measured reading reference',
    badge: 'External measurement reference',
    explanation:
      'Reference to a published sensor or monitoring-station reading (e.g., PM2.5, PM10, AQI). Always verify calibration and source provenance.',
  },
  [RECORD_TYPES.OFFICIAL_NOTICE]: {
    label: 'User-cited official notice reference',
    badge: 'Not independently verified',
    explanation:
      'Record the authority, reference, date, and optional source link from a notice you have. Civic Help Setu does not verify its contents, determine a violation, or identify a responsible party.',
  },
});

export const LIFECYCLE_EVENTS = Object.freeze([
  'Observed',
  'Complaint submitted (external)',
  'Acknowledgement received',
  'Inspection scheduled or reported',
  'Action taken reported',
  'Closure or notice reported',
  'Repeat observation',
  'No visible dust observed',
]);

export const EVIDENCE_TYPES = Object.freeze([
  'Text-only note (low bandwidth)',
  'Redacted photo metadata only',
  'Official notice / circular reference',
  'Public complaint acknowledgement reference',
  'No evidence attached',
]);

export const MITIGATION_CHECKLIST = Object.freeze([
  {
    id: 'cover_stockpiles',
    label: 'Loose soil, sand, or debris appears covered or contained within site boundary',
    source: 'Environment (Construction and Demolition) Waste Management Rules, 2025; check current local directions',
  },
  {
    id: 'perimeter_barricade',
    label: 'Perimeter dust screen / barricading visible from public area',
    source: 'Verify local ULB / SPCB site mitigation notice',
  },
  {
    id: 'wet_suppression',
    label: 'Dust suppression (water sprinkling or damp sweeping) visibly observed',
    source: 'Verify applicable state pollution-control advisory',
  },
  {
    id: 'drain_footpath_clear',
    label: 'Footpath, carriageway, and nearby storm drains clear of silt/rubble',
    source: 'Environment (Construction and Demolition) Waste Management Rules, 2025; check current local directions',
  },
  {
    id: 'no_open_burning',
    label: 'No open burning of wood, plastic, or site packaging observed',
    source: 'CPCB / State Pollution Control Board directives',
  },
]);

/**
 * Verified multi-agency authority directory.
 * All URLs are grounded in existing repository records.
 */
export const AUTHORITIES = Object.freeze([
  // Delhi / NCR
  {
    id: 'dl-mcd-grievance',
    jurisdiction: 'DL',
    category: AGENCY_CATEGORIES.MUNICIPAL,
    name: 'Municipal Corporation of Delhi (MCD) — Citizen Grievance',
    handles: 'Roadside C&D debris dumping, drain silt, municipal nuisance, and sanitation.',
    complaintChannel: 'Online grievance portal (MCD Citizen Grievance)',
    url: 'https://mcdonline.nic.in/citizen/citizen-grievance',
    sourceLabel: 'MCD Citizen Grievance Portal',
    publishedDate: null,
    lastChecked: '2026-12-25',
    responseSla: null,
  },
  {
    id: 'dl-dpcc',
    jurisdiction: 'DL',
    category: AGENCY_CATEGORIES.POLLUTION_CONTROL,
    name: 'Delhi Pollution Control Committee (DPCC)',
    handles: 'Ambient air quality complaints, dust-mitigation directives, and open waste burning.',
    complaintChannel: 'DPCC portal & Delhi ambient air quality page',
    url: 'https://dpcc.delhigovt.nic.in',
    sourceLabel: 'DPCC Official Portal',
    publishedDate: null,
    lastChecked: '2026-12-25',
    responseSla: null,
  },
  {
    id: 'dl-mcd-obps',
    jurisdiction: 'DL',
    category: AGENCY_CATEGORIES.CONSTRUCTION_SITE,
    name: 'MCD Building Department / OBPS',
    handles: 'Building plan compliance, construction-site barricading, and permit conditions.',
    complaintChannel: 'MCD OBPS portal & Delhi PGMS escalation',
    url: 'https://mcdonline.nic.in/obps',
    sourceLabel: 'MCD Online Building Plan System',
    publishedDate: null,
    lastChecked: '2026-12-25',
    responseSla: null,
  },
  {
    id: 'dl-pgms',
    jurisdiction: 'DL',
    category: AGENCY_CATEGORIES.MUNICIPAL,
    name: 'Delhi Public Grievance Monitoring System (PGMS)',
    handles: 'Cross-department municipal nuisance follow-up when a ward complaint needs tracking.',
    complaintChannel: 'PGMS online grievance tracker',
    url: 'https://pgms.delhi.gov.in/',
    sourceLabel: 'Govt of NCT Delhi — PGMS',
    publishedDate: null,
    lastChecked: '2026-12-25',
    responseSla: null,
  },

  // Mumbai / Maharashtra
  {
    id: 'mh-bmc-complaint',
    jurisdiction: 'MH',
    category: AGENCY_CATEGORIES.MUNICIPAL,
    name: 'Brihanmumbai Municipal Corporation (BMC) — Complaint Portal',
    handles: 'Ward-level debris nuisance, footpath obstruction, and C&D waste spillage.',
    complaintChannel: 'MyBMC online complaint registration',
    url: 'https://portal.mcgm.gov.in/complaints',
    sourceLabel: 'MyBMC Complaint Portal',
    publishedDate: null,
    lastChecked: '2026-12-25',
    responseSla: null,
  },
  {
    id: 'mh-mpcb',
    jurisdiction: 'MH',
    category: AGENCY_CATEGORIES.POLLUTION_CONTROL,
    name: 'Maharashtra Pollution Control Board (MPCB)',
    handles: 'Air pollution complaints, dust-control norms, and regulatory non-compliance orders.',
    complaintChannel: 'MPCB official website & public notices',
    url: 'https://mpcb.gov.in/',
    sourceLabel: 'MPCB Official Portal',
    publishedDate: null,
    lastChecked: '2026-12-25',
    responseSla: null,
  },
  {
    id: 'mh-bmc-site',
    jurisdiction: 'MH',
    category: AGENCY_CATEGORIES.CONSTRUCTION_SITE,
    name: 'BMC Ward Office / Building Proposals',
    handles: 'Site-level enclosure, material storage, and construction-site safety follow-up.',
    complaintChannel: 'MyBMC ward complaint routing',
    url: 'https://portal.mcgm.gov.in/irj/portal/anonymous/qlcomplaint',
    sourceLabel: 'MyBMC Ward Complaint Form',
    publishedDate: null,
    lastChecked: '2026-12-25',
    responseSla: null,
  },

  // Bengaluru / Karnataka
  {
    id: 'ka-bbmp',
    jurisdiction: 'KA',
    category: AGENCY_CATEGORIES.MUNICIPAL,
    name: 'Bruhat Bengaluru Mahanagara Palike (BBMP)',
    handles: 'Municipal debris dumping, road dust, storm-drain silt, and footpath clearance.',
    complaintChannel: 'BBMP official portal',
    url: 'https://bbmp.gov.in/',
    sourceLabel: 'BBMP Official Portal',
    publishedDate: null,
    lastChecked: '2026-12-25',
    responseSla: null,
  },
  {
    id: 'ka-kspcb',
    jurisdiction: 'KA',
    category: AGENCY_CATEGORIES.POLLUTION_CONTROL,
    name: 'Karnataka State Pollution Control Board (KSPCB)',
    handles: 'Air quality monitoring, dust-emission grievances, and open burning enforcement.',
    complaintChannel: 'KSPCB official website',
    url: 'https://kspcb.karnataka.gov.in/',
    sourceLabel: 'KSPCB Official Portal',
    publishedDate: null,
    lastChecked: '2026-12-25',
    responseSla: null,
  },
  {
    id: 'ka-bbmp-site',
    jurisdiction: 'KA',
    category: AGENCY_CATEGORIES.CONSTRUCTION_SITE,
    name: 'BBMP Town Planning / Engineering Division',
    handles: 'Building-site barriers, excavation controls, and public-works restoration.',
    complaintChannel: 'BBMP zonal office reference via official portal',
    url: 'https://bbmp.gov.in/',
    sourceLabel: 'BBMP Official Portal',
    publishedDate: null,
    lastChecked: '2026-12-25',
    responseSla: null,
  },

  // Chennai / Tamil Nadu
  {
    id: 'tn-gcc',
    jurisdiction: 'TN',
    category: AGENCY_CATEGORIES.MUNICIPAL,
    name: 'Greater Chennai Corporation (GCC) — Public Grievance',
    handles: 'Civic debris dumping, unpaved haulage dust, and municipal nuisance reports.',
    complaintChannel: 'GCC grievance redressal portal',
    url: 'https://chennaicorporation.gov.in/gcc/grievance/',
    sourceLabel: 'GCC Grievance Portal',
    publishedDate: null,
    lastChecked: '2026-12-25',
    responseSla: null,
  },
  {
    id: 'tn-tnpcb',
    jurisdiction: 'TN',
    category: AGENCY_CATEGORIES.POLLUTION_CONTROL,
    name: 'Tamil Nadu Pollution Control Board (TNPCB) — Helpdesk',
    handles: 'Air pollution complaints, particulate dust advisories, and open waste burning.',
    complaintChannel: 'TNPCB helpdesk page',
    url: 'https://www.tnpcb.gov.in/helpdesk.php',
    sourceLabel: 'TNPCB Helpdesk',
    publishedDate: null,
    lastChecked: '2026-12-25',
    responseSla: null,
  },
  {
    id: 'tn-gcc-site',
    jurisdiction: 'TN',
    category: AGENCY_CATEGORIES.CONSTRUCTION_SITE,
    name: 'GCC Works / Town Planning Department',
    handles: 'Active construction-site enclosures and restoration around public roads.',
    complaintChannel: 'GCC grievance portal (works / planning category)',
    url: 'https://chennaicorporation.gov.in/gcc/grievance/',
    sourceLabel: 'GCC Grievance Portal',
    publishedDate: null,
    lastChecked: '2026-12-25',
    responseSla: null,
  },

  // National / Other ULB baseline
  {
    id: 'in-cpcb',
    jurisdiction: 'OTHER',
    category: AGENCY_CATEGORIES.POLLUTION_CONTROL,
    name: 'Central Pollution Control Board (CPCB)',
    handles: 'National ambient air quality standards, C&D waste guidelines, and pollution directives.',
    complaintChannel: 'CPCB official portal (confirm State PCB for local action)',
    url: 'https://cpcb.nic.in/',
    sourceLabel: 'CPCB Official Portal',
    publishedDate: null,
    lastChecked: '2026-12-25',
    responseSla: null,
  },
  {
    id: 'in-pgportal',
    jurisdiction: 'OTHER',
    category: AGENCY_CATEGORIES.MUNICIPAL,
    name: 'CPGRAMS — Centralized Public Grievance Portal',
    handles: 'Central/linked-department grievance escalation when no local portal is listed.',
    complaintChannel: 'CPGRAMS online filing portal',
    url: 'https://pgportal.gov.in/',
    sourceLabel: 'PGPORTAL (Govt of India)',
    publishedDate: null,
    lastChecked: '2026-12-25',
    responseSla: null,
  },
  {
    id: 'in-moef',
    jurisdiction: 'OTHER',
    category: AGENCY_CATEGORIES.CONSTRUCTION_SITE,
    name: 'MoEFCC — Statutory Rules Reference',
    handles: 'Central construction and demolition waste rules; local building permits and complaint handling sit with the relevant ULB.',
    complaintChannel: 'Verify local Urban Local Body building department directly',
    url: 'https://moef.gov.in/',
    sourceLabel: 'MoEFCC Official Portal',
    publishedDate: null,
    lastChecked: '2026-12-25',
    responseSla: null,
  },
]);

/**
 * Official dust-control advisories and statutory notices.
 * Dates reflect repository-verified snapshots. The engine evaluates freshness
 * dynamically against the selected reference date so stale/revoked notices
 * are clearly flagged instead of being presented as current restrictions.
 */
export const ADVISORIES = Object.freeze([
  {
    id: 'caqm-grap-stage3-2026',
    jurisdiction: 'DL',
    authority: 'Commission for Air Quality Management (CAQM)',
    title: 'GRAP Stage III Order (6 Nov 2026 — Revoked 17 Nov 2026)',
    summary:
      'Snapshot of the NCR Stage III order covering dust-generating construction pauses and mandatory dust/waste controls on exempted projects. Check the CAQM register for later orders.',
    scope: 'Delhi NCR',
    url: 'https://caqm.nic.in/landingpage/pages/grap/grap-orders',
    sourceLabel: 'CAQM GRAP Orders Register',
    publishedDate: '2026-11-06',
    effectiveDate: '2026-11-06',
    revokedDate: '2026-11-17',
    lastChecked: '2026-11-17',
    maxAgeDays: 30,
  },
  {
    id: 'caqm-grap-revised-2026',
    jurisdiction: 'DL',
    authority: 'Commission for Air Quality Management (CAQM)',
    title: 'Revised Graded Response Action Plan (GRAP) Schedule',
    summary:
      'Standing NCR schedule describing construction dust controls and stage-based restrictions. Confirm which stage is active today directly on the CAQM orders page.',
    scope: 'Delhi NCR',
    url: 'https://caqm.nic.in/landingpage/pages/grap/grap-orders',
    sourceLabel: 'CAQM GRAP Schedule',
    publishedDate: '2026-09-29',
    effectiveDate: '2026-09-29',
    revokedDate: null,
    lastChecked: '2026-11-17',
    maxAgeDays: 45,
  },
  {
    id: 'delhi-ambient-air-portal',
    jurisdiction: 'DL',
    authority: 'Environment Department, Govt of NCT of Delhi',
    title: 'Delhi Ambient Air Quality Monitoring Portal',
    summary:
      'Official public monitoring reference for distinguishing measured station readings (PM2.5/PM10/AQI) from citizen dust observations.',
    scope: 'NCT of Delhi',
    url: 'https://environment.delhi.gov.in/environment/ambient-air-quality',
    sourceLabel: 'Delhi Environment Department',
    publishedDate: null,
    effectiveDate: null,
    revokedDate: null,
    lastChecked: '2026-12-25',
    maxAgeDays: 60,
  },
  {
    id: 'cd-waste-rules-2016-archived',
    jurisdiction: 'OTHER',
    authority: 'Ministry of Environment, Forest and Climate Change (MoEFCC)',
    title: 'Construction and Demolition Waste Management Rules, 2016 (historical; superseded)',
    summary:
      'Archived historical rules. They were superseded from 1 April 2026 by the Environment (Construction and Demolition) Waste Management Rules, 2025. Do not use this entry as a current restriction.',
    scope: 'India (historical national baseline)',
    url: 'https://cpcb.nic.in/displaypdf.php?id=d2FzdGUvQyZEX3J1bGVzXzIwMTYucGRm',
    sourceLabel: 'CPCB 2016 Rules (archived)',
    publishedDate: '2016-03-29',
    effectiveDate: '2016-03-29',
    revokedDate: '2026-04-01',
    lastChecked: '2026-12-25',
    maxAgeDays: 365,
  },
  {
    id: 'environment-cd-waste-rules-2025',
    jurisdiction: 'OTHER',
    authority: 'Ministry of Environment, Forest and Climate Change (MoEFCC)',
    title: 'Environment (Construction and Demolition) Waste Management Rules, 2025',
    summary:
      'Official national rules notified on 2 April 2025 and effective from 1 April 2026. Check the rule text and any current state or local notices for requirements applicable to a specific site.',
    scope: 'India (National baseline)',
    url: 'https://www.moef.gov.in/uploads/pdf-uploads/pdf_68400a20010e08.34881498.pdf',
    sourceLabel: 'MoEFCC Gazette notification, G.S.R. 219(E)',
    publishedDate: '2025-04-02',
    effectiveDate: '2026-04-01',
    revokedDate: null,
    lastChecked: '2026-12-25',
    maxAgeDays: 365,
  },
  {
    id: 'cpcb-naaqs-standards',
    jurisdiction: 'OTHER',
    authority: 'Central Pollution Control Board (CPCB)',
    title: 'National Ambient Air Quality Standards (NAAQS)',
    summary:
      'Published PM10 and PM2.5 benchmark reference. Visual dust observations cannot be compared directly to NAAQS without calibrated station measurements.',
    scope: 'India (National standard)',
    url: 'https://cpcb.nic.in/air-quality-standard/',
    sourceLabel: 'CPCB Air Quality Standards',
    publishedDate: null,
    effectiveDate: null,
    revokedDate: null,
    lastChecked: '2026-12-25',
    maxAgeDays: 180,
  },
  {
    id: 'mh-mpcb-notices',
    jurisdiction: 'MH',
    authority: 'Maharashtra Pollution Control Board (MPCB)',
    title: 'MPCB Public Notices & Air Pollution Guidelines',
    summary:
      'Local dust-control circulars change by ward and season. Confirm current Mumbai/Maharashtra restrictions directly on the MPCB portal.',
    scope: 'Maharashtra',
    url: 'https://mpcb.gov.in/',
    sourceLabel: 'MPCB Official Portal',
    publishedDate: null,
    effectiveDate: null,
    revokedDate: null,
    lastChecked: '2026-12-25',
    maxAgeDays: 45,
  },
  {
    id: 'ka-kspcb-notices',
    jurisdiction: 'KA',
    authority: 'Karnataka State Pollution Control Board (KSPCB)',
    title: 'KSPCB Environmental Orders & Dust Guidance',
    summary:
      'Verify any active construction-dust circulars or city-level mitigation orders directly on KSPCB and BBMP channels.',
    scope: 'Karnataka',
    url: 'https://kspcb.karnataka.gov.in/',
    sourceLabel: 'KSPCB Official Portal',
    publishedDate: null,
    effectiveDate: null,
    revokedDate: null,
    lastChecked: '2026-12-25',
    maxAgeDays: 45,
  },
  {
    id: 'tn-tnpcb-guidance',
    jurisdiction: 'TN',
    authority: 'Tamil Nadu Pollution Control Board (TNPCB)',
    title: 'TNPCB Air Pollution Helpdesk & Notices',
    summary:
      'Check published Tamil Nadu advisories and municipal works notices before citing local mitigation requirements.',
    scope: 'Tamil Nadu',
    url: 'https://www.tnpcb.gov.in/helpdesk.php',
    sourceLabel: 'TNPCB Helpdesk',
    publishedDate: null,
    effectiveDate: null,
    revokedDate: null,
    lastChecked: '2026-12-25',
    maxAgeDays: 45,
  },
]);
