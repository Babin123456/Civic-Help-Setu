/**
 * Structured reference data for the Public School Transfer Certificate and
 * Academic Record Inter-State Continuity Planner (#5478).
 *
 * Guardrails:
 * - Never guarantees admission, seat availability, equivalence, or subject acceptance.
 * - Explicitly separates every requirement into one of three rule layers:
 *   `board_rule`, `state_rule`, or `school_policy`.
 * - Links only to verified HTTPS official education portals already used in this repo.
 * - Marks school-specific fees, cut-off dates, and seat rules as requiring direct confirmation.
 * - Minimizes personal data: templates never ask for Aadhaar, OTP, password, roll number, or phone.
 */

import { INDIAN_STATES_AND_UTS } from '../../data/jurisdictions.js';

export const PLANNER_EFFECTIVE_CYCLE = '2026–27 Academic / Exam Cycle';
export const PLANNER_LAST_VERIFIED = '2026-12-25';

export const REQUIREMENT_SOURCE_STATUS = Object.freeze({
  PRIMARY_DOCUMENT: 'primary_document',
  OFFICIAL_GUIDANCE: 'official_guidance',
  PORTAL_REFERENCE: 'official_portal_reference',
  INSTITUTION_CONFIRMATION: 'institution_confirmation_required',
});

function makeSourceReview({
  status,
  title,
  authority,
  jurisdiction,
  url = null,
  publicationDate = null,
  effectiveDate = null,
  lastVerifiedDate = null,
  note,
}) {
  return Object.freeze({
    status,
    title,
    authority,
    jurisdiction,
    url,
    publicationDate,
    effectiveDate,
    lastVerifiedDate,
    note,
  });
}

export const NON_GUARANTEE_NOTICE =
  'Planning guidance only: This planner organizes records and published transfer rules, but never guarantees school admission, seat allotment, inter-board equivalence, or subject acceptance. Always obtain written confirmation from the receiving school and competent education authority.';

export const PRIVACY_MINIMIZATION_NOTICE =
  'Minimal data & local-only drafts: Do not enter Aadhaar numbers, OTPs, passwords, PAN, phone numbers, email addresses, roll numbers, or uploaded identity documents. Use non-identifying child aliases (for example, "Child A — Class 6"). All drafts stay in your browser and are never sent to any server.';

export const STATE_OPTIONS = Object.freeze([...INDIAN_STATES_AND_UTS]);

export const RULE_LAYERS = Object.freeze({
  board_rule: Object.freeze({
    id: 'board_rule',
    shortLabel: 'Board Rule',
    label: 'Examination Board Rule',
    description:
      'Published bye-laws or circulars issued by CBSE, CISCE, NIOS, KVS/NVS, or a State Examination Board (for example, migration certificates, board registration, or stream/subject rules).',
  }),
  state_rule: Object.freeze({
    id: 'state_rule',
    shortLabel: 'State Rule',
    label: 'State / UT Department Rule',
    description:
      'Regulations issued by the State/UT Education Department or statutory RTE rules (for example, provisional admission rights for Classes I–VIII, DEO/BEO countersignature, or state language policies).',
  }),
  school_policy: Object.freeze({
    id: 'school_policy',
    shortLabel: 'School Policy',
    label: 'Individual School Policy',
    description:
      'Institution-specific practices set by the receiving or sending school (for example, admission window dates, seat availability, subject combinations offered, assessment, or fee/clearance procedures).',
  }),
});

export const RULE_LAYER_ORDER = Object.freeze(['board_rule', 'state_rule', 'school_policy']);

export const ACADEMIC_CALENDARS = Object.freeze([
  {
    id: 'apr_mar',
    label: 'April–March (CBSE, KVS/NVS & many northern/eastern states)',
    startMonth: 4,
    endMonth: 3,
    examCycleNote: 'Annual progression typically concludes in March; new session begins in April.',
  },
  {
    id: 'jun_apr',
    label: 'June–April (Many southern & western state boards)',
    startMonth: 6,
    endMonth: 4,
    examCycleNote: 'New session typically opens in June with summer break between April and May.',
  },
  {
    id: 'nios_dual',
    label: 'Dual Exam Cycle (NIOS — April/May & October/November public exams)',
    startMonth: 4,
    endMonth: 3,
    examCycleNote: 'Open-schooling schedules follow block admissions and public/on-demand exam cycles.',
  },
  {
    id: 'custom_institutional',
    label: 'Other / Institutional Calendar (Verify directly with school)',
    startMonth: null,
    endMonth: null,
    examCycleNote: 'Exact term start, internal assessment, and promotion dates vary by school or state.',
  },
]);

export const BOARDS = Object.freeze([
  {
    id: 'cbse',
    label: 'CBSE (Central Board of Secondary Education)',
    shortLabel: 'CBSE',
    defaultCalendar: 'apr_mar',
    authorityName: 'Central Board of Secondary Education',
    officialUrl: 'https://www.cbse.gov.in',
    languageStructure: 'Usually 2 languages (Classes IX–X) or 3 languages (Classes VI–VIII) plus electives; varies by school offering.',
    migrationNote: 'Board migration certificate applies after Class X/XII board exams when moving to another board/institution.',
  },
  {
    id: 'cisce',
    label: 'CISCE (ICSE / ISC)',
    shortLabel: 'CISCE',
    defaultCalendar: 'apr_mar',
    authorityName: 'Council for the Indian School Certificate Examinations',
    officialUrl: 'https://cisce.org',
    languageStructure: 'Distinct group-based subject structure in ICSE (IX–X) and ISC (XI–XII); exact electives vary by school.',
    migrationNote: 'Board migration certificate is issued for Class X/XII candidates moving to another board.',
  },
  {
    id: 'state_board',
    label: 'State / UT Education Board (Govt / Aided / Recognised)',
    shortLabel: 'State Board',
    defaultCalendar: 'jun_apr',
    authorityName: 'Concerned State / UT Education Board & Department',
    officialUrl: 'https://www.cobse.org.in',
    languageStructure: 'State language, medium of instruction, and 2- vs 3-language policies vary significantly by state.',
    migrationNote: 'Check whether the origin state board issues a migration certificate or only a countersigned SLC/TC.',
  },
  {
    id: 'nios',
    label: 'NIOS (National Institute of Open Schooling)',
    shortLabel: 'NIOS',
    defaultCalendar: 'nios_dual',
    authorityName: 'National Institute of Open Schooling',
    officialUrl: 'https://www.nios.ac.in',
    languageStructure: 'Flexible subject combinations with Transfer of Credit (TOC) rules subject to board verification.',
    migrationNote: 'Confirm equivalence and regular-school admission eligibility with the receiving board before withdrawing.',
  },
  {
    id: 'kvs_nvs',
    label: 'Kendriya Vidyalaya (KVS) / Navodaya Vidyalaya (NVS)',
    shortLabel: 'KVS / NVS',
    defaultCalendar: 'apr_mar',
    authorityName: 'KVS / NVS (CBSE-affiliated)',
    officialUrl: 'https://kvs.gov.in',
    languageStructure: 'Follows CBSE framework; specific regional language or stream availability depends on the vidyalaya.',
    migrationNote: 'Internal KVS/NVS transfers follow organisation-specific transfer guidelines alongside CBSE norms.',
  },
]);

export const BOARD_MAP = Object.freeze(
  Object.fromEntries(BOARDS.map((board) => [board.id, board]))
);

export const CALENDAR_MAP = Object.freeze(
  Object.fromEntries(ACADEMIC_CALENDARS.map((cal) => [cal.id, cal]))
);

export const GRADE_STAGES = Object.freeze([
  {
    id: 'elementary_1_5',
    label: 'Classes I–V (Primary / RTE Scope)',
    shortLabel: 'Classes I–V',
    rteScope: true,
    boardRegistrationSensitive: false,
    numericOrder: 1,
  },
  {
    id: 'upper_primary_6_8',
    label: 'Classes VI–VIII (Upper Primary / RTE Scope)',
    shortLabel: 'Classes VI–VIII',
    rteScope: true,
    boardRegistrationSensitive: false,
    numericOrder: 2,
  },
  {
    id: 'secondary_9_10',
    label: 'Classes IX–X (Secondary Board Registration Stage)',
    shortLabel: 'Classes IX–X',
    rteScope: false,
    boardRegistrationSensitive: true,
    numericOrder: 3,
  },
  {
    id: 'senior_secondary_11_12',
    label: 'Classes XI–XII (Senior Secondary / Stream Stage)',
    shortLabel: 'Classes XI–XII',
    rteScope: false,
    boardRegistrationSensitive: true,
    numericOrder: 4,
  },
]);

export const GRADE_STAGE_MAP = Object.freeze(
  Object.fromEntries(GRADE_STAGES.map((stage) => [stage.id, stage]))
);

export const TRANSFER_TIMINGS = Object.freeze([
  { id: 'start_of_year', label: 'Start of Academic Session' },
  { id: 'mid_year', label: 'Mid-Year Transfer (Ongoing Term)' },
  { id: 'urgent_relocation', label: 'Urgent Relocation / Seasonal Migration' },
]);

export const STATE_AUTHORITY_LINKS = Object.freeze({
  Delhi: { name: 'Delhi Directorate of Education', url: 'https://www.edudel.nic.in' },
  Karnataka: { name: 'Karnataka School Examination & Assessment Board', url: 'https://kseab.karnataka.gov.in' },
  Maharashtra: { name: 'Maharashtra State Board (MSBSHSE)', url: 'https://mahahsscboard.in' },
  Rajasthan: { name: 'Board of Secondary Education, Rajasthan', url: 'https://rajeduboard.rajasthan.gov.in' },
  'Tamil Nadu': { name: 'Tamil Nadu School Education / DGE', url: 'https://tnschools.gov.in' },
  'Uttar Pradesh': { name: 'UP Madhyamik Shiksha Parishad (UPMSP)', url: 'https://upmsp.edu.in' },
  'West Bengal': { name: 'West Bengal Board of Secondary Education', url: 'https://wbbse.wb.gov.in' },
});

export const DOCUMENT_STATUSES = Object.freeze([
  { id: 'available', label: 'Available & checked' },
  { id: 'pending', label: 'Applied / pending issue' },
  { id: 'missing', label: 'Missing / not yet obtained' },
  { id: 'not_required', label: 'Not required (verify with school)' },
]);

export const SUBJECT_CATEGORIES = Object.freeze([
  { id: 'core', label: 'Core Subject' },
  { id: 'language_1', label: 'Language 1' },
  { id: 'language_2', label: 'Language 2' },
  { id: 'language_3', label: 'Language 3' },
  { id: 'elective', label: 'Elective / Optional' },
  { id: 'stream', label: 'Stream-Specific (XI–XII)' },
]);

export const SUBJECT_MAPPING_STATUSES = Object.freeze([
  { id: 'aligned', label: 'Likely aligned (confirm with school)' },
  { id: 'needs_review', label: 'Needs receiving-school review' },
  { id: 'unmatched', label: 'No direct equivalent yet' },
  { id: 'unavailable_at_destination', label: 'Not offered at destination school' },
]);

export const DOCUMENT_TEMPLATES = Object.freeze([
  {
    id: 'tc_slc',
    label: 'Transfer Certificate (TC) / School Leaving Certificate (SLC)',
    ruleLayer: 'state_rule',
    description: 'Exit record issued by the origin school showing last class attended and date of leaving.',
    requiredFor: 'all',
    officialUrl: 'https://dsel.education.gov.in/rte',
  },
  {
    id: 'countersignature',
    label: 'DEO / BEO Countersignature (where required)',
    ruleLayer: 'state_rule',
    description: 'Verification stamp from the district/block education office. Commonly asked for inter-state or inter-board moves; verify locally.',
    requiredFor: 'inter_state_or_board',
    officialUrl: 'https://www.cobse.org.in',
  },
  {
    id: 'marksheet',
    label: 'Previous Marksheets / Progress Report Cards',
    ruleLayer: 'board_rule',
    description: 'Recent annual or term-wise progress cards. DigiLocker verified digital copies have legal parity under IT (DigiLocker) Rules, 2016 Rule 9A.',
    requiredFor: 'all',
    officialUrl: 'https://www.digilocker.gov.in',
  },
  {
    id: 'migration',
    label: 'Board Migration Certificate',
    ruleLayer: 'board_rule',
    description: 'Issued by the examination board (not the school) for Class X/XII students moving to a different board.',
    requiredFor: 'board_change_secondary',
    officialUrl: 'https://www.cobse.org.in',
  },
  {
    id: 'equivalence',
    label: 'Equivalence / Recognition Confirmation',
    ruleLayer: 'board_rule',
    description: 'Published COBSE/board recognition reference when shifting across state boards or from open schooling (NIOS).',
    requiredFor: 'board_change_or_nios',
    officialUrl: 'https://www.cobse.org.in',
  },
  {
    id: 'birth_record',
    label: 'Age / Date-of-Birth Record (no ID upload)',
    ruleLayer: 'state_rule',
    description: 'Confirm which proof is accepted for age eligibility; do not enter actual birth date numbers here.',
    requiredFor: 'all',
    officialUrl: 'https://dsel.education.gov.in/rte',
  },
  {
    id: 'school_admission_packet',
    label: 'Destination School Admission Packet & Undertaking',
    ruleLayer: 'school_policy',
    description: 'School-specific forms, local address verification, medical/transport options, and provisional admission undertaking if pending TC.',
    requiredFor: 'all',
    officialUrl: 'https://services.india.gov.in',
  },
]);

export const CHECKLIST_TEMPLATES = Object.freeze([
  {
    id: 'chk_origin_authority',
    category: 'Transfer Certificate',
    ruleLayer: 'state_rule',
    label: 'Identify origin school management type (govt, aided, private) and supervising DEO/BEO',
  },
  {
    id: 'chk_tc_written_req',
    category: 'Transfer Certificate',
    ruleLayer: 'school_policy',
    label: 'Submit a dated written TC/SLC request and retain an acknowledgement receipt',
  },
  {
    id: 'chk_countersign_check',
    category: 'Transfer Certificate',
    ruleLayer: 'state_rule',
    label: 'Confirm with receiving school/board whether DEO/BEO countersignature is required',
  },
  {
    id: 'chk_marksheet_parity',
    category: 'Marksheets & Records',
    ruleLayer: 'board_rule',
    label: 'Gather previous marksheets / progress cards and check DigiLocker availability where applicable',
  },
  {
    id: 'chk_name_consistency',
    category: 'Marksheets & Records',
    ruleLayer: 'board_rule',
    label: 'Check name spelling, initials, parentage, and date-of-birth consistency across records (offline)',
  },
  {
    id: 'chk_migration_equiv',
    category: 'Migration & Equivalence',
    ruleLayer: 'board_rule',
    label: 'Check whether a board-issued Migration Certificate or equivalence letter is required',
  },
  {
    id: 'chk_subject_mapping',
    category: 'Subject Mapping',
    ruleLayer: 'school_policy',
    label: 'Review origin vs destination language slots, core subjects, and stream electives with the receiving school',
  },
  {
    id: 'chk_calendar_gap',
    category: 'Admission Timeline',
    ruleLayer: 'school_policy',
    label: 'Confirm academic term overlap/gap, attendance credit, and internal assessment transfer rules',
  },
  {
    id: 'chk_admission_window',
    category: 'Admission Timeline',
    ruleLayer: 'school_policy',
    label: 'Verify destination admission window, seat availability, and document submission deadline in writing',
  },
  {
    id: 'chk_board_reg_cutoff',
    category: 'Admission Timeline',
    ruleLayer: 'board_rule',
    label: 'For Classes IX–XII, confirm board registration/LOC cut-off and transfer approval process before withdrawing',
  },
]);

/**
 * Published requirement matrix entries.
 * Every entry MUST specify:
 * - side: 'origin' | 'destination' | 'both'
 * - ruleLayer: 'board_rule' | 'state_rule' | 'school_policy'
 * - officialSourceUrl: verified HTTPS official domain
 */
const REQUIREMENT_RULES_BASE = [
  {
    id: 'req_rte_tc_protection',
    side: 'destination',
    ruleLayer: 'state_rule',
    title: 'Provisional admission when TC is delayed (Classes I–VIII)',
    summary:
      'Under RTE Act 2009 Section 5(3), for elementary classes (I–VIII), delay in producing a transfer certificate is not a ground to delay or deny admission. Confirm the receiving school’s process and any applicable school-type or local rules directly.',
    authority: 'Ministry of Education (DSEL) / State Education Departments',
    officialSourceUrl:
      'https://www.indiacode.nic.in/bitstream/123456789/15938/1/the_right_of_children_to_free_and_compulsory_education_act%2C_2009.pdf#page=5',
    sourceReview: makeSourceReview({
      status: REQUIREMENT_SOURCE_STATUS.PRIMARY_DOCUMENT,
      title: 'Right of Children to Free and Compulsory Education Act, 2009 — Section 5',
      authority: 'India Code / Legislative Department',
      jurisdiction: 'Central Act; elementary education (Classes I–VIII)',
      url: 'https://www.indiacode.nic.in/bitstream/123456789/15938/1/the_right_of_children_to_free_and_compulsory_education_act%2C_2009.pdf#page=5',
      publicationDate: '2009-08-26',
      effectiveDate: '2010-04-01',
      lastVerifiedDate: PLANNER_LAST_VERIFIED,
      note: 'Section 5(3) covers immediate issue of the transfer certificate and says delay in producing it is not a ground to delay or deny admission. Scope and school-type exceptions must be checked in the Act and with the competent authority.',
    }),
    stages: ['elementary_1_5', 'upper_primary_6_8'],
    interBoardOnly: false,
    interStateOnly: false,
    midYearOnly: false,
    requiresDirectConfirmation: true,
    questionForSchool:
      'If the TC is delayed, what provisional admission undertaking and submission window does the school accept for Classes I–VIII?',
  },
  {
    id: 'req_origin_tc_issuance',
    side: 'origin',
    ruleLayer: 'state_rule',
    title: 'Origin school TC/SLC issuance & written reason for delay',
    summary:
      'Keep a dated written request to the origin school. Under RTE Section 5(3), the head-teacher or person in charge must immediately issue the transfer certificate for a child covered by the elementary-education provision. For secondary/senior secondary classes, check current state and board procedures.',
    authority: 'State / UT Education Department & Origin School Authority',
    officialSourceUrl:
      'https://www.indiacode.nic.in/bitstream/123456789/15938/1/the_right_of_children_to_free_and_compulsory_education_act%2C_2009.pdf#page=5',
    sourceReview: makeSourceReview({
      status: REQUIREMENT_SOURCE_STATUS.PRIMARY_DOCUMENT,
      title: 'Right of Children to Free and Compulsory Education Act, 2009 — Section 5',
      authority: 'India Code / Legislative Department',
      jurisdiction: 'Central Act; elementary education (Classes I–VIII)',
      url: 'https://www.indiacode.nic.in/bitstream/123456789/15938/1/the_right_of_children_to_free_and_compulsory_education_act%2C_2009.pdf#page=5',
      publicationDate: '2009-08-26',
      effectiveDate: '2010-04-01',
      lastVerifiedDate: PLANNER_LAST_VERIFIED,
      note: 'Section 5(3) contains the immediate-issuance provision. It does not establish a universal secondary-school processing deadline.',
    }),
    stages: ['elementary_1_5', 'upper_primary_6_8', 'secondary_9_10', 'senior_secondary_11_12'],
    interBoardOnly: false,
    interStateOnly: false,
    midYearOnly: false,
    requiresDirectConfirmation: false,
    questionForSchool:
      'What is the expected TC issue date, and who signs/countersigns the certificate if we are moving out of state?',
  },
  {
    id: 'req_udise_pen_transfer',
    side: 'both',
    ruleLayer: 'state_rule',
    title: 'UDISE+ student record release & intake',
    summary:
      'School administrators manage student exit/import tracking on UDISE+. Ask the origin school to release the student profile only after confirming the destination school intake schedule. Do not enter PEN numbers in public tools.',
    authority: 'Ministry of Education — UDISE+ Guidelines',
    officialSourceUrl: 'https://udiseplus.gov.in',
    sourceReview: makeSourceReview({
      status: REQUIREMENT_SOURCE_STATUS.PORTAL_REFERENCE,
      title: 'UDISE+ official portal',
      authority: 'Ministry of Education',
      jurisdiction: 'Central portal; school-level exit and intake administration',
      url: 'https://udiseplus.gov.in',
      lastVerifiedDate: PLANNER_LAST_VERIFIED,
      note: 'Portal reference only; no current school exit/import circular is linked here. Ask both schools to confirm the applicable record-handling steps.',
    }),
    stages: ['elementary_1_5', 'upper_primary_6_8', 'secondary_9_10', 'senior_secondary_11_12'],
    interBoardOnly: false,
    interStateOnly: false,
    midYearOnly: false,
    requiresDirectConfirmation: true,
    questionForSchool:
      'When will the origin school mark the UDISE+ exit so the receiving school can pull the record without gap or duplication?',
  },
  {
    id: 'req_countersignature_rule',
    side: 'origin',
    ruleLayer: 'state_rule',
    title: 'DEO / BEO countersignature for inter-state or inter-board TC',
    summary:
      'Some receiving states and boards require the District or Block Education Officer to countersign a TC issued by a school in another state or board. Exact necessity varies by origin management type and destination state.',
    authority: 'State Education Department / DEO / BEO',
    officialSourceUrl: 'https://www.cbse.gov.in/CBSENew/examinationbyelaws.html',
    sourceReview: makeSourceReview({
      status: REQUIREMENT_SOURCE_STATUS.PORTAL_REFERENCE,
      title: 'CBSE Examination Bye-Laws and admission/transfer resources',
      authority: 'Central Board of Secondary Education',
      jurisdiction: 'CBSE-affiliated schools only; other boards and states may differ',
      url: 'https://www.cbse.gov.in/CBSENew/examinationbyelaws.html',
      lastVerifiedDate: PLANNER_LAST_VERIFIED,
      note: 'This is a CBSE source index, not a universal countersignature rule. Confirm current requirements with the origin and receiving authorities.',
    }),
    stages: ['elementary_1_5', 'upper_primary_6_8', 'secondary_9_10', 'senior_secondary_11_12'],
    interBoardOnly: false,
    interStateOnly: true,
    midYearOnly: false,
    requiresDirectConfirmation: true,
    questionForSchool:
      'Does the receiving institution require a DEO/BEO countersignature on the origin TC for this class and school type?',
  },
  {
    id: 'req_board_migration',
    side: 'origin',
    ruleLayer: 'board_rule',
    title: 'Board Migration Certificate (inter-board / post-Class X or XII)',
    summary:
      'When moving across examination boards at or after board-registration stages (Classes X/XII), the origin examination board typically issues a separate Migration Certificate in addition to the school TC.',
    authority: 'Origin Examination Board (CBSE / CISCE / State Board / NIOS)',
    officialSourceUrl: 'https://www.cbse.gov.in/CBSENew/examinationbyelaws.html',
    sourceReview: makeSourceReview({
      status: REQUIREMENT_SOURCE_STATUS.PORTAL_REFERENCE,
      title: 'CBSE Examination Bye-Laws and admission/transfer resources',
      authority: 'Central Board of Secondary Education',
      jurisdiction: 'CBSE-specific reference; migration rules differ by examination board',
      url: 'https://www.cbse.gov.in/CBSENew/examinationbyelaws.html',
      lastVerifiedDate: PLANNER_LAST_VERIFIED,
      note: 'Do not apply this CBSE reference to another board. Confirm whether the selected origin board issues a migration certificate and whether the receiving board requires one.',
    }),
    stages: ['secondary_9_10', 'senior_secondary_11_12'],
    interBoardOnly: true,
    interStateOnly: false,
    midYearOnly: false,
    requiresDirectConfirmation: true,
    questionForSchool:
      'Is a board-issued Migration Certificate required in addition to the school TC, and is a DigiLocker verified copy accepted provisionally?',
  },
  {
    id: 'req_board_equivalence',
    side: 'destination',
    ruleLayer: 'board_rule',
    title: 'Inter-board recognition & equivalence check',
    summary:
      'Receiving boards evaluate whether the origin board is a recognised member (for example, COBSE directory) and whether the completed class/stream meets entry criteria. Equivalence is determined by the receiving board, not this planner.',
    authority: 'COBSE / Receiving Examination Board',
    officialSourceUrl: 'https://www.cobse.org.in',
    sourceReview: makeSourceReview({
      status: REQUIREMENT_SOURCE_STATUS.PORTAL_REFERENCE,
      title: 'Council of Boards of School Education in India portal',
      authority: 'Council of Boards of School Education in India',
      jurisdiction: 'Board directory reference; individual equivalence is decided by the receiving authority',
      url: 'https://www.cobse.org.in',
      lastVerifiedDate: PLANNER_LAST_VERIFIED,
      note: 'A directory listing does not establish an individual student’s class, subject, or certificate equivalence.',
    }),
    stages: ['upper_primary_6_8', 'secondary_9_10', 'senior_secondary_11_12'],
    interBoardOnly: true,
    interStateOnly: false,
    midYearOnly: false,
    requiresDirectConfirmation: true,
    questionForSchool:
      'Does the receiving board accept this origin board certificate directly, or is a separate equivalence letter required?',
  },
  {
    id: 'req_digilocker_parity',
    side: 'both',
    ruleLayer: 'board_rule',
    title: 'DigiLocker electronic marksheet & migration parity',
    summary:
      'Issuer-issued documents available through DigiLocker are deemed at par with corresponding physical originals under Rule 9A of the Information Technology (Preservation and Retention of Information by Intermediaries Providing Digital Locker Facilities) Rules, 2016, subject to applicable law and issuer requirements. User-uploaded scans are a different document type; confirm the receiving institution’s process.',
    authority: 'DigiLocker / Ministry of Electronics & IT',
    officialSourceUrl: 'https://www.digilocker.gov.in/web/about/about-digilocker',
    sourceReview: makeSourceReview({
      status: REQUIREMENT_SOURCE_STATUS.OFFICIAL_GUIDANCE,
      title: 'About DigiLocker — issued documents and Rule 9A',
      authority: 'National e-Governance Division / Ministry of Electronics and Information Technology',
      jurisdiction: 'Central digital-document guidance; issued documents only',
      url: 'https://www.digilocker.gov.in/web/about/about-digilocker',
      lastVerifiedDate: PLANNER_LAST_VERIFIED,
      note: 'The official page describes issued documents as at par with physical originals subject to applicable law and issuer requirements. Uploaded scans are not issuer-issued documents.',
    }),
    stages: ['secondary_9_10', 'senior_secondary_11_12'],
    interBoardOnly: false,
    interStateOnly: false,
    midYearOnly: false,
    requiresDirectConfirmation: true,
    questionForSchool:
      'Will the school accept DigiLocker-verified marksheets/migration certificates during admission pending physical document verification?',
  },
  {
    id: 'req_midyear_board_reg',
    side: 'destination',
    ruleLayer: 'board_rule',
    title: 'Mid-year board registration & direct-admission approval (IX–XII)',
    summary:
      'Classes IX–XII involve board registration, List of Candidates (LOC) deadlines, and internal assessment records. Mid-year transfers—especially across boards—frequently need prior approval from the receiving board regional office.',
    authority: 'Receiving Examination Board Regional Office',
    officialSourceUrl: 'https://www.cbse.gov.in/CBSENew/examinationbyelaws.html',
    sourceReview: makeSourceReview({
      status: REQUIREMENT_SOURCE_STATUS.PORTAL_REFERENCE,
      title: 'CBSE Examination Bye-Laws and current amendment index',
      authority: 'Central Board of Secondary Education',
      jurisdiction: 'CBSE-affiliated schools only; other boards have separate timelines',
      url: 'https://www.cbse.gov.in/CBSENew/examinationbyelaws.html',
      lastVerifiedDate: PLANNER_LAST_VERIFIED,
      note: 'This index does not establish a current deadline for a particular student. Check the applicable circular and confirm directly with the receiving board.',
    }),
    stages: ['secondary_9_10', 'senior_secondary_11_12'],
    interBoardOnly: false,
    interStateOnly: false,
    midYearOnly: true,
    requiresDirectConfirmation: true,
    questionForSchool:
      'Have board registration/LOC cut-offs passed for this term, and what regional-office approval is needed for mid-year admission?',
  },
  {
    id: 'req_state_language_policy',
    side: 'destination',
    ruleLayer: 'state_rule',
    title: 'State medium-of-instruction & language-slot rules',
    summary:
      'States differ on compulsory regional languages and 2- vs 3-language formulas. Check exemption or bridge-course rules before finalizing a move across states.',
    authority: 'Destination State / UT Education Department',
    officialSourceUrl: 'https://www.education.gov.in',
    sourceReview: makeSourceReview({
      status: REQUIREMENT_SOURCE_STATUS.PORTAL_REFERENCE,
      title: 'Ministry of Education portal',
      authority: 'Ministry of Education',
      jurisdiction: 'Central portal; destination state/UT policy must be checked separately',
      url: 'https://www.education.gov.in',
      lastVerifiedDate: PLANNER_LAST_VERIFIED,
      note: 'No destination-state language circular is linked here. Use the selected state authority portal and ask the receiving school about its current language options.',
    }),
    stages: ['elementary_1_5', 'upper_primary_6_8', 'secondary_9_10', 'senior_secondary_11_12'],
    interBoardOnly: false,
    interStateOnly: true,
    midYearOnly: false,
    requiresDirectConfirmation: true,
    questionForSchool:
      'Are language exemptions, alternate second languages, or bridge classes available for a student transferring from another state?',
  },
  {
    id: 'req_school_subject_availability',
    side: 'destination',
    ruleLayer: 'school_policy',
    title: 'Subject combination, stream & lab seat availability',
    summary:
      'Even when a board permits a subject, individual schools decide which electives, language combinations, and Class XI–XII streams they actually offer each year and how many seats remain.',
    authority: 'Receiving School Principal / Academic Office',
    officialSourceUrl: null,
    sourceReview: makeSourceReview({
      status: REQUIREMENT_SOURCE_STATUS.INSTITUTION_CONFIRMATION,
      title: 'Individual school prospectus or written policy not linked',
      authority: 'Receiving school principal / academic office',
      jurisdiction: 'Selected receiving institution',
      note: 'No shared public source is available for a particular school’s subjects, streams, or seat availability. Ask the receiving institution for its current written policy.',
    }),
    stages: ['upper_primary_6_8', 'secondary_9_10', 'senior_secondary_11_12'],
    interBoardOnly: false,
    interStateOnly: false,
    midYearOnly: false,
    requiresDirectConfirmation: true,
    questionForSchool:
      'Which exact language and elective/stream combinations from the origin school can be continued here this academic year?',
  },
  {
    id: 'req_school_admission_policy',
    side: 'destination',
    ruleLayer: 'school_policy',
    title: 'Individual school admission window, fees & clearance rules',
    summary:
      'Admission timelines, prospectus requirements, diagnostic placement assessments, transport routes, and fee-payment schedules are set at school level and are not standardized nationally. Verify written details directly.',
    authority: 'Receiving School Administration',
    officialSourceUrl: null,
    sourceReview: makeSourceReview({
      status: REQUIREMENT_SOURCE_STATUS.INSTITUTION_CONFIRMATION,
      title: 'Individual school prospectus or written policy not linked',
      authority: 'Receiving school administration',
      jurisdiction: 'Selected receiving institution',
      note: 'Admission windows, fees, seats, and document requirements are not inferred. Request the receiving school’s current written notice or checklist.',
    }),
    stages: ['elementary_1_5', 'upper_primary_6_8', 'secondary_9_10', 'senior_secondary_11_12'],
    interBoardOnly: false,
    interStateOnly: false,
    midYearOnly: false,
    requiresDirectConfirmation: true,
    questionForSchool:
      'Can you share the written admission checklist, document submission deadline, seat status, and applicable fee schedule?',
  },
  {
    id: 'req_school_internal_assessment',
    side: 'both',
    ruleLayer: 'school_policy',
    title: 'Mid-year attendance & internal assessment credit transfer',
    summary:
      'Schools handle mid-year unit tests, practical records, project scores, and cumulative attendance differently. Request a sealed academic progress summary alongside the TC before leaving.',
    authority: 'Origin & Receiving School Academic Offices',
    officialSourceUrl: null,
    sourceReview: makeSourceReview({
      status: REQUIREMENT_SOURCE_STATUS.INSTITUTION_CONFIRMATION,
      title: 'School-specific assessment and attendance policy not linked',
      authority: 'Origin and receiving school academic offices',
      jurisdiction: 'Selected origin and receiving institutions',
      note: 'No national source establishes how this school counts assessment or attendance records. Request both schools’ current written instructions.',
    }),
    stages: ['elementary_1_5', 'upper_primary_6_8', 'secondary_9_10', 'senior_secondary_11_12'],
    interBoardOnly: false,
    interStateOnly: false,
    midYearOnly: true,
    requiresDirectConfirmation: true,
    questionForSchool:
      'How will completed attendance days, unit tests, and practical/internal assessment marks from the origin school be counted this year?',
  },
];

export const REQUIREMENT_RULES = Object.freeze(
  REQUIREMENT_RULES_BASE.map((rule) =>
    Object.freeze({
      ...rule,
      sourceReview: rule.sourceReview || makeSourceReview({
        status: REQUIREMENT_SOURCE_STATUS.PORTAL_REFERENCE,
        title: 'Official source review required',
        authority: rule.authority,
        jurisdiction: `${rule.side} authority; confirm for the selected state, board, and school`,
        url: rule.officialSourceUrl || null,
        lastVerifiedDate: rule.officialSourceUrl ? PLANNER_LAST_VERIFIED : null,
        note: 'The linked page is not a dated rule document. Check the current notice for the selected jurisdiction before relying on this summary.',
      }),
    })
  )
);
