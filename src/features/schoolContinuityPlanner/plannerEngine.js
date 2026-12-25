/**
 * Pure deterministic continuity planning engine for Issue #5478.
 *
 * - Runs 100% locally in memory (zero network calls).
 * - Guarantees strict isolation across multiple child profiles.
 * - Never guarantees admission, equivalence, or subject acceptance.
 * - Distinguishes `board_rule`, `state_rule`, and `school_policy` on every output.
 */

import { sanitizePlainText } from '../../utils/safeContent.js';
import {
  ACADEMIC_CALENDARS,
  BOARD_MAP,
  CALENDAR_MAP,
  CHECKLIST_TEMPLATES,
  DOCUMENT_TEMPLATES,
  GRADE_STAGE_MAP,
  NON_GUARANTEE_NOTICE,
  PLANNER_EFFECTIVE_CYCLE,
  PLANNER_LAST_VERIFIED,
  PRIVACY_MINIMIZATION_NOTICE,
  REQUIREMENT_RULES,
  RULE_LAYER_ORDER,
  RULE_LAYERS,
  STATE_AUTHORITY_LINKS,
} from './data.js';

export const MAX_ALIAS_LENGTH = 60;
export const MAX_NOTE_LENGTH = 400;
export const MAX_SUBJECT_LENGTH = 60;
export const MAX_LABEL_PATTERN_LENGTH = 60;
export const MAX_CHILDREN = 10;

const SENSITIVE_PATTERNS = [
  { code: 'OTP_OR_PASSCODE', regex: /\b(?:otp|one[\s-]?time[\s-]?password|verification\s*code|passcode)\b/i },
  { code: 'PASSWORD_OR_CREDENTIAL', regex: /\b(?:password|passwd|secret\s*key|auth\s*token|bearer\s+[A-Za-z0-9._-]+)\b/i },
  { code: 'AADHAAR', regex: /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/ },
  { code: 'PAN', regex: /\b[A-Z]{5}[0-9]{4}[A-Z]\b/i },
  { code: 'PHONE', regex: /(?<!\d)(?:\+?91[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5}(?!\d)/ },
  { code: 'EMAIL', regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/ },
  {
    code: 'STUDENT_ID',
    regex: /\b(?:roll\s*no\.?|roll\s*number|admission\s*no\.?|pen\s*number|apaar\s*id|udise\s*student\s*id)\b\s*[:=-]?\s*[A-Za-z0-9]/i,
  },
  { code: 'RAW_BASE64', regex: /data:application\/(?:pdf|octet-stream);base64,[A-Za-z0-9+/=]{32,}/i },
];

let localIdCounter = 0;

function makeLocalId(prefix = 'id') {
  localIdCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${localIdCounter.toString(36)}`;
}

export function cleanText(value, maxLength = MAX_NOTE_LENGTH) {
  return sanitizePlainText(value, { max: maxLength, multiline: false });
}

export function findSensitiveDraftIssues(text = '') {
  if (typeof text !== 'string' || !text.trim()) return [];
  return SENSITIVE_PATTERNS.filter(({ regex }) => regex.test(text)).map(({ code }) => code);
}

export function isValidIsoDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function createInitialDocuments() {
  return Object.fromEntries(
    DOCUMENT_TEMPLATES.map((tpl) => [
      tpl.id,
      { status: 'pending', note: '' },
    ])
  );
}

function createInitialChecklist() {
  return Object.fromEntries(CHECKLIST_TEMPLATES.map((item) => [item.id, false]));
}

export function createChildProfile(overrides = {}) {
  const originBoard = overrides.originBoard || 'cbse';
  const destBoard = overrides.destBoard || 'state_board';
  const defaultOriginCal = BOARD_MAP[originBoard]?.defaultCalendar || 'apr_mar';
  const defaultDestCal = BOARD_MAP[destBoard]?.defaultCalendar || 'jun_apr';

  return {
    id: overrides.id || makeLocalId('child'),
    alias: cleanText(overrides.alias || 'Child A', MAX_ALIAS_LENGTH) || 'Child A',
    gradeStage: GRADE_STAGE_MAP[overrides.gradeStage] ? overrides.gradeStage : 'upper_primary_6_8',
    originState: overrides.originState || 'Maharashtra',
    destState: overrides.destState || 'Karnataka',
    originBoard,
    destBoard,
    originCalendar: CALENDAR_MAP[overrides.originCalendar]
      ? overrides.originCalendar
      : defaultOriginCal,
    destCalendar: CALENDAR_MAP[overrides.destCalendar]
      ? overrides.destCalendar
      : defaultDestCal,
    transferTiming: overrides.transferTiming || 'start_of_year',
    originSchoolType: overrides.originSchoolType || 'Government / Aided',
    destSchoolType: overrides.destSchoolType || 'Government / Aided',
    documents: {
      ...createInitialDocuments(),
      ...(overrides.documents
        ? Object.fromEntries(
            Object.entries(overrides.documents).map(([key, val]) => [
              key,
              {
                status: val?.status || 'pending',
                note: cleanText(val?.note || '', 160),
              },
            ])
          )
        : {}),
    },
    recordMeta: {
      originLastClass: overrides.recordMeta?.originLastClass ?? '',
      marksheetClass: overrides.recordMeta?.marksheetClass ?? '',
      targetClass: overrides.recordMeta?.targetClass ?? '',
      tcLeavingDate: overrides.recordMeta?.tcLeavingDate ?? '',
      tcIssueDate: overrides.recordMeta?.tcIssueDate ?? '',
      dobConsistency: overrides.recordMeta?.dobConsistency || 'unknown',
      parentNameConsistency: overrides.recordMeta?.parentNameConsistency || 'unknown',
    },
    nameCheck: {
      referenceLabel: cleanText(overrides.nameCheck?.referenceLabel || '', MAX_LABEL_PATTERN_LENGTH),
      tcLabel: cleanText(overrides.nameCheck?.tcLabel || '', MAX_LABEL_PATTERN_LENGTH),
      marksheetLabel: cleanText(overrides.nameCheck?.marksheetLabel || '', MAX_LABEL_PATTERN_LENGTH),
      migrationLabel: cleanText(overrides.nameCheck?.migrationLabel || '', MAX_LABEL_PATTERN_LENGTH),
      birthRecordLabel: cleanText(overrides.nameCheck?.birthRecordLabel || '', MAX_LABEL_PATTERN_LENGTH),
    },
    subjectMappings: Array.isArray(overrides.subjectMappings)
      ? overrides.subjectMappings.map((row) => ({
          id: row.id || makeLocalId('subj'),
          category: row.category || 'core',
          originSubject: cleanText(row.originSubject || '', MAX_SUBJECT_LENGTH),
          destSubject: cleanText(row.destSubject || '', MAX_SUBJECT_LENGTH),
          status: row.status || 'aligned',
        }))
      : [],
    timeline: {
      tcAppliedDate: overrides.timeline?.tcAppliedDate || '',
      tcExpectedDate: overrides.timeline?.tcExpectedDate || '',
      destWindowOpen: overrides.timeline?.destWindowOpen || '',
      destDeadline: overrides.timeline?.destDeadline || '',
      boardRegCutoff: overrides.timeline?.boardRegCutoff || '',
    },
    checklist: {
      ...createInitialChecklist(),
      ...(overrides.checklist
        ? Object.fromEntries(
            Object.entries(overrides.checklist).map(([k, v]) => [k, v === true])
          )
        : {}),
    },
    notes: cleanText(overrides.notes || '', MAX_NOTE_LENGTH),
  };
}

/**
 * Copies ONLY origin/destination route settings to a fresh child profile.
 * Documents, checklist ticks, notes, subjects, name checks, and timeline are
 * deliberately reset so sibling records can never mix.
 */
export function duplicateProfileSettings(sourceProfile, newAlias = 'New Child') {
  return createChildProfile({
    alias: newAlias,
    originState: sourceProfile?.originState,
    destState: sourceProfile?.destState,
    originBoard: sourceProfile?.originBoard,
    destBoard: sourceProfile?.destBoard,
    originCalendar: sourceProfile?.originCalendar,
    destCalendar: sourceProfile?.destCalendar,
    transferTiming: sourceProfile?.transferTiming,
    originSchoolType: sourceProfile?.originSchoolType,
    destSchoolType: sourceProfile?.destSchoolType,
  });
}

export function sanitizeChildDraft(profile) {
  const base = createChildProfile(profile);
  const textFieldsToScan = [
    base.alias,
    base.notes,
    base.nameCheck.referenceLabel,
    base.nameCheck.tcLabel,
    base.nameCheck.marksheetLabel,
    base.nameCheck.migrationLabel,
    base.nameCheck.birthRecordLabel,
    ...Object.values(base.documents).map((doc) => doc.note),
    ...base.subjectMappings.flatMap((s) => [s.originSubject, s.destSubject]),
  ];
  const reasons = new Set();
  for (const field of textFieldsToScan) {
    for (const code of findSensitiveDraftIssues(field)) {
      reasons.add(code);
    }
  }
  return { profile: base, sensitiveIssues: Array.from(reasons) };
}

function normalizeNameTokens(input) {
  const cleaned = cleanText(input, MAX_LABEL_PATTERN_LENGTH).toLowerCase();
  const stripped = cleaned.replace(/[.,;:'"`\-_/()]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!stripped) return { raw: '', normalized: '', tokens: [] };
  return {
    raw: cleanText(input, MAX_LABEL_PATTERN_LENGTH),
    normalized: stripped,
    tokens: stripped.split(' ').filter(Boolean),
  };
}

/**
 * Pure local comparison of two placeholder/pattern name strings.
 * Detects casing/punctuation diffs, initial expansion, middle-name variance,
 * reversed token order, and spelling/token mismatches.
 */
export function analyzeNameVariation(referenceLabel, candidateLabel) {
  const ref = normalizeNameTokens(referenceLabel);
  const cand = normalizeNameTokens(candidateLabel);

  if (!ref.normalized || !cand.normalized) {
    return { kind: 'empty', severity: 'none', message: '', action: '' };
  }

  if (ref.raw === cand.raw) {
    return { kind: 'exact_match', severity: 'none', message: 'Matches reference label exactly.', action: '' };
  }

  if (ref.normalized === cand.normalized) {
    return {
      kind: 'casing_or_punctuation',
      severity: 'low',
      message: 'Formatting differs only in capitalisation, dots, or spacing.',
      action: 'Confirm whether the receiving school accepts minor punctuation/casing differences as-is.',
    };
  }

  const refSorted = [...ref.tokens].sort().join(' ');
  const candSorted = [...cand.tokens].sort().join(' ');
  if (refSorted === candSorted) {
    return {
      kind: 'token_order_reversed',
      severity: 'medium',
      message: 'Word order differs (for example, surname placed first vs last).',
      action: 'Ask the receiving school and board whether an affidavit or issuing-school clarification note is needed.',
    };
  }

  // Check if single-letter initials expand into full words in the other string
  if (ref.tokens.length === cand.tokens.length) {
    let initialExpansionFound = false;
    let hardMismatch = false;
    for (let i = 0; i < ref.tokens.length; i += 1) {
      const a = ref.tokens[i];
      const b = cand.tokens[i];
      if (a === b) continue;
      if ((a.length === 1 && b.startsWith(a)) || (b.length === 1 && a.startsWith(b))) {
        initialExpansionFound = true;
      } else {
        hardMismatch = true;
      }
    }
    if (initialExpansionFound && !hardMismatch) {
      return {
        kind: 'initial_expansion',
        severity: 'medium',
        message: 'Initial appears abbreviated on one document and expanded on another.',
        action: 'Confirm with the receiving school/board before submission; some boards require uniform full-name spelling.',
      };
    }
  }

  // Check middle name / extra token subset match
  const shorter = ref.tokens.length <= cand.tokens.length ? ref.tokens : cand.tokens;
  const longer = ref.tokens.length > cand.tokens.length ? ref.tokens : cand.tokens;
  if (shorter.length >= 2 && shorter.every((tok) => longer.includes(tok))) {
    return {
      kind: 'middle_name_difference',
      severity: 'medium',
      message: 'One document includes an extra name part or middle name missing from the other.',
      action: 'Verify which record is authoritative for board registration and ask if a supporting note is required.',
    };
  }

  // Check initial-prefix subset even when token counts differ (e.g. "A. Sharma" vs "Ananya K Sharma")
  const hasInitialPrefixMatch =
    shorter.length >= 1 &&
    longer.length >= shorter.length &&
    shorter[shorter.length - 1] === longer[longer.length - 1] &&
    (shorter[0].length === 1 && longer[0].startsWith(shorter[0]) ||
      longer[0].length === 1 && shorter[0].startsWith(longer[0]));

  if (hasInitialPrefixMatch) {
    return {
      kind: 'initial_expansion',
      severity: 'medium',
      message: 'Initial abbreviation and additional name part differ across records.',
      action: 'Confirm with the receiving school/board whether formal correction or affidavit documentation is needed.',
    };
  }

  return {
    kind: 'spelling_or_token_mismatch',
    severity: 'high',
    message: 'Name spelling or words differ materially across source records.',
    action: 'Flag for direct confirmation with both the origin and receiving schools; ask about board correction procedures before admission.',
  };
}

export function compareTransferRequirements(profile, layerFilter = 'all') {
  const stageInfo = GRADE_STAGE_MAP[profile.gradeStage] || GRADE_STAGE_MAP.upper_primary_6_8;
  const isInterState = profile.originState !== profile.destState;
  const isInterBoard = profile.originBoard !== profile.destBoard;
  const isMidYear =
    profile.transferTiming === 'mid_year' || profile.transferTiming === 'urgent_relocation';

  const applicableRules = REQUIREMENT_RULES.filter((rule) => {
    if (!rule.stages.includes(stageInfo.id)) return false;
    if (rule.interBoardOnly && !isInterBoard) return false;
    if (rule.interStateOnly && !isInterState) return false;
    if (rule.midYearOnly && !isMidYear) return false;
    if (layerFilter !== 'all' && rule.ruleLayer !== layerFilter) return false;
    return true;
  });

  const groupedByLayer = Object.fromEntries(
    RULE_LAYER_ORDER.map((layer) => [
      layer,
      applicableRules.filter((rule) => rule.ruleLayer === layer),
    ])
  );

  return {
    effectiveCycle: PLANNER_EFFECTIVE_CYCLE,
    lastVerified: PLANNER_LAST_VERIFIED,
    stageInfo,
    isInterState,
    isInterBoard,
    isMidYear,
    originBoardInfo: BOARD_MAP[profile.originBoard] || BOARD_MAP.cbse,
    destBoardInfo: BOARD_MAP[profile.destBoard] || BOARD_MAP.state_board,
    originStateAuthority: STATE_AUTHORITY_LINKS[profile.originState] || null,
    destStateAuthority: STATE_AUTHORITY_LINKS[profile.destState] || null,
    rules: applicableRules,
    groupedByLayer,
  };
}

export function detectDocumentConflicts(profile) {
  const findings = [];
  const stageInfo = GRADE_STAGE_MAP[profile.gradeStage] || GRADE_STAGE_MAP.upper_primary_6_8;
  const isInterState = profile.originState !== profile.destState;
  const isInterBoard = profile.originBoard !== profile.destBoard;
  const involvesNios = profile.originBoard === 'nios' || profile.destBoard === 'nios';

  const docs = profile.documents || {};
  const tcStatus = docs.tc_slc?.status;
  if (tcStatus === 'missing' || tcStatus === 'pending') {
    findings.push({
      id: 'missing_tc',
      severity: tcStatus === 'missing' ? 'high' : 'medium',
      category: 'missing_document',
      ruleLayer: 'state_rule',
      message: stageInfo.rteScope
        ? `Transfer Certificate (TC/SLC) is ${tcStatus}. For Classes I–VIII, RTE Section 5(3) states admission should not be denied solely for a delayed TC, but provisional admission and deadlines still require direct school confirmation.`
        : `Transfer Certificate (TC/SLC) is ${tcStatus}. For ${stageInfo.shortLabel}, receiving schools and boards commonly require a TC/SLC before confirming final registration.`,
      action:
        'Request a written receipt/timeline from the origin school and ask the receiving school about provisional admission rules.',
    });
  }

  const marksheetStatus = docs.marksheet?.status;
  if (marksheetStatus === 'missing' || marksheetStatus === 'pending') {
    findings.push({
      id: 'missing_marksheet',
      severity: marksheetStatus === 'missing' ? 'high' : 'medium',
      category: 'missing_document',
      ruleLayer: 'board_rule',
      message: `Previous marksheet / progress card is ${marksheetStatus}.`,
      action:
        'Check whether a verified digital copy is available via DigiLocker (IT Rules 2016 Rule 9A) or request a duplicate from the origin school/board.',
    });
  }

  if (isInterBoard && stageInfo.boardRegistrationSensitive) {
    const migStatus = docs.migration?.status;
    if (migStatus === 'missing' || migStatus === 'pending') {
      findings.push({
        id: 'missing_migration',
        severity: migStatus === 'missing' ? 'high' : 'medium',
        category: 'missing_document',
        ruleLayer: 'board_rule',
        message: `Board Migration Certificate is ${migStatus} for an inter-board move at ${stageInfo.shortLabel}.`,
        action:
          'Confirm directly with the receiving board whether a board-issued Migration Certificate is mandatory before registration closes.',
      });
    }
  }

  if (isInterState && (docs.countersignature?.status === 'missing' || docs.countersignature?.status === 'pending')) {
    findings.push({
      id: 'pending_countersignature',
      severity: 'medium',
      category: 'missing_document',
      ruleLayer: 'state_rule',
      message: 'DEO/BEO countersignature status is not yet confirmed for this inter-state transfer.',
      action:
        'Ask the receiving school or state education office whether countersignature is required for the origin school management type.',
    });
  }

  if ((isInterBoard || involvesNios) && docs.equivalence?.status === 'missing') {
    findings.push({
      id: 'missing_equivalence',
      severity: 'medium',
      category: 'missing_document',
      ruleLayer: 'board_rule',
      message: 'Board equivalence / recognition confirmation is marked missing.',
      action:
        'Check the COBSE directory and obtain written confirmation from the receiving board or school; equivalence is never guaranteed automatically.',
    });
  }

  // Record metadata conflicts (class sequence & TC dates)
  const meta = profile.recordMeta || {};
  const originClass = Number.parseInt(meta.originLastClass, 10);
  const marksheetClass = Number.parseInt(meta.marksheetClass, 10);
  const targetClass = Number.parseInt(meta.targetClass, 10);

  if (Number.isFinite(originClass) && Number.isFinite(marksheetClass) && originClass !== marksheetClass) {
    findings.push({
      id: 'class_conflict_tc_marksheet',
      severity: 'high',
      category: 'conflicting_record',
      ruleLayer: 'school_policy',
      message: `Class mismatch: TC last class attended (Class ${originClass}) does not match marksheet class (Class ${marksheetClass}).`,
      action: 'Clarify with the origin school which exam result is pending or corrected before submitting records.',
    });
  }

  if (
    Number.isFinite(originClass) &&
    Number.isFinite(targetClass) &&
    (targetClass < originClass || targetClass > originClass + 1)
  ) {
    findings.push({
      id: 'class_progression_gap',
      severity: 'medium',
      category: 'conflicting_record',
      ruleLayer: 'state_rule',
      message: `Target class (Class ${targetClass}) is not the same as or immediately after origin class (Class ${originClass}).`,
      action: 'Confirm promotion, retention, or age-appropriate placement rules directly with the receiving school and DEO/BEO.',
    });
  }

  if (isValidIsoDate(meta.tcLeavingDate) && isValidIsoDate(meta.tcIssueDate)) {
    if (meta.tcIssueDate < meta.tcLeavingDate) {
      findings.push({
        id: 'tc_date_conflict',
        severity: 'high',
        category: 'conflicting_record',
        ruleLayer: 'school_policy',
        message: 'TC issue date is earlier than the recorded leaving date.',
        action: 'Ask the origin school to verify and correct the dates on the TC before submission.',
      });
    }
  }

  // Non-PII DOB / Parent name consistency flags
  if (meta.dobConsistency === 'mismatch') {
    findings.push({
      id: 'dob_consistency_mismatch',
      severity: 'high',
      category: 'conflicting_record',
      ruleLayer: 'board_rule',
      message: 'Date of birth is marked inconsistent across source documents.',
      action: 'Ask both schools and the relevant board about the documented correction process before board registration.',
    });
  }

  if (meta.parentNameConsistency === 'mismatch') {
    findings.push({
      id: 'parent_name_consistency_mismatch',
      severity: 'medium',
      category: 'conflicting_record',
      ruleLayer: 'board_rule',
      message: 'Parent/guardian name format is marked inconsistent across source documents.',
      action: 'Confirm with the receiving school whether a correction request or supporting declaration is needed.',
    });
  }

  // Name variation checks against reference label (local only)
  const nc = profile.nameCheck || {};
  const comparisons = [
    ['tcLabel', 'Transfer Certificate (TC)'],
    ['marksheetLabel', 'Previous Marksheet'],
    ['migrationLabel', 'Migration Certificate'],
    ['birthRecordLabel', 'Birth / Age Record'],
  ];

  const nameComparisons = [];
  for (const [key, docName] of comparisons) {
    const result = analyzeNameVariation(nc.referenceLabel, nc[key]);
    if (result.kind !== 'empty') {
      nameComparisons.push({ docKey: key, docName, ...result });
    }
    if (result.severity === 'medium' || result.severity === 'high' || result.severity === 'low') {
      findings.push({
        id: `name_variation_${key}`,
        severity: result.severity,
        category: 'name_variation',
        ruleLayer: 'board_rule',
        message: `${docName} name pattern: ${result.message}`,
        action: result.action,
      });
    }
  }

  return { findings, nameComparisons };
}

export function evaluateSubjectMappings(profile) {
  const stageInfo = GRADE_STAGE_MAP[profile.gradeStage] || GRADE_STAGE_MAP.upper_primary_6_8;
  const rows = Array.isArray(profile.subjectMappings) ? profile.subjectMappings : [];
  const isInterBoard = profile.originBoard !== profile.destBoard;
  const isInterState = profile.originState !== profile.destState;

  const issues = [];
  if (rows.length === 0 && (isInterBoard || stageInfo.boardRegistrationSensitive)) {
    issues.push({
      id: 'subjects_not_mapped',
      severity: 'info',
      ruleLayer: 'school_policy',
      message: 'No subjects mapped yet. Add languages, core subjects, and electives to check continuity with the receiving school.',
    });
  }

  const unaligned = rows.filter(
    (row) => row.status === 'needs_review' || row.status === 'unmatched' || row.status === 'unavailable_at_destination'
  );

  for (const row of unaligned) {
    issues.push({
      id: `subject_flag_${row.id}`,
      severity: row.status === 'unavailable_at_destination' || row.status === 'unmatched' ? 'high' : 'medium',
      ruleLayer: 'school_policy',
      message: `Subject "${row.originSubject || 'Unnamed'}" → "${row.destSubject || 'TBD'}" is marked "${row.status.replace(/_/g, ' ')}".`,
    });
  }

  const hasLanguageSlot = rows.some((row) => row.category?.startsWith('language_'));
  if ((isInterBoard || isInterState) && rows.length > 0 && !hasLanguageSlot) {
    issues.push({
      id: 'language_slot_missing',
      severity: 'medium',
      ruleLayer: 'state_rule',
      message: 'No language slot is listed for an inter-state or inter-board transfer. Verify 2- vs 3-language and regional language rules.',
    });
  }

  return {
    total: rows.length,
    alignedCount: rows.filter((row) => row.status === 'aligned').length,
    flaggedCount: unaligned.length,
    issues,
  };
}

function monthDistance(startA, startB) {
  if (!startA || !startB) return null;
  const diff = Math.abs(startA - startB);
  return Math.min(diff, 12 - diff);
}

export function evaluateCalendarAndTimeline(profile) {
  const originCal = CALENDAR_MAP[profile.originCalendar] || CALENDAR_MAP.apr_mar;
  const destCal = CALENDAR_MAP[profile.destCalendar] || CALENDAR_MAP.jun_apr;
  const stageInfo = GRADE_STAGE_MAP[profile.gradeStage] || GRADE_STAGE_MAP.upper_primary_6_8;
  const isMidYear =
    profile.transferTiming === 'mid_year' || profile.transferTiming === 'urgent_relocation';
  const tl = profile.timeline || {};

  const calendarDiffers = originCal.id !== destCal.id;
  const monthShift = monthDistance(originCal.startMonth, destCal.startMonth);
  const warnings = [];

  if (calendarDiffers) {
    const gapText =
      monthShift && monthShift > 0
        ? ` Session starts differ by about ${monthShift} month${monthShift === 1 ? '' : 's'}.`
        : '';
    warnings.push({
      id: 'calendar_mismatch',
      severity: 'medium',
      ruleLayer: 'state_rule',
      message: `Origin calendar (${originCal.label}) differs from destination calendar (${destCal.label}).${gapText}`,
      action:
        'Confirm term-overlap or gap-month handling, bridge coursework, and syllabus alignment with the receiving school.',
    });
  }

  if (originCal.id === 'nios_dual' || destCal.id === 'nios_dual') {
    warnings.push({
      id: 'nios_exam_cycle',
      severity: 'medium',
      ruleLayer: 'board_rule',
      message: 'One side uses NIOS dual exam cycles (April/May & October/November).',
      action:
        'Verify Transfer of Credit (TOC), exam-block cut-offs, and regular-school equivalence rules directly with the receiving board.',
    });
  }

  if (originCal.id === 'custom_institutional' || destCal.id === 'custom_institutional') {
    warnings.push({
      id: 'custom_calendar_verify',
      severity: 'info',
      ruleLayer: 'school_policy',
      message: 'Custom/institutional academic calendar selected; exact term dates are not standardized.',
      action: 'Request the official academic calendar PDF/notice from the school office.',
    });
  }

  if (isMidYear) {
    warnings.push({
      id: 'mid_year_transfer',
      severity: stageInfo.boardRegistrationSensitive ? 'high' : 'medium',
      ruleLayer: stageInfo.boardRegistrationSensitive ? 'board_rule' : 'school_policy',
      message: stageInfo.boardRegistrationSensitive
        ? `Mid-year transfer in ${stageInfo.shortLabel} may affect board registration/LOC deadlines and internal assessment credit.`
        : `Mid-year transfer in ${stageInfo.shortLabel}: confirm syllabus coverage, attendance credit, and ongoing assessments.`,
      action:
        'Obtain a sealed term-to-date attendance and progress summary before leaving, and confirm approval rules in writing.',
    });
  }

  // Chronology checks on optional timeline dates
  if (isValidIsoDate(tl.tcAppliedDate) && isValidIsoDate(tl.tcExpectedDate) && tl.tcExpectedDate < tl.tcAppliedDate) {
    warnings.push({
      id: 'timeline_tc_order',
      severity: 'high',
      ruleLayer: 'school_policy',
      message: 'Expected TC issue date is earlier than the TC application date.',
      action: 'Update your timeline dates to verify realistic sequencing.',
    });
  }

  if (isValidIsoDate(tl.tcExpectedDate) && isValidIsoDate(tl.destDeadline) && tl.tcExpectedDate > tl.destDeadline) {
    warnings.push({
      id: 'timeline_tc_after_deadline',
      severity: 'high',
      ruleLayer: 'school_policy',
      message: 'Expected TC issue date falls after the destination document submission deadline.',
      action: 'Ask the receiving school for a written extension or provisional admission undertaking.',
    });
  }

  if (isValidIsoDate(tl.destWindowOpen) && isValidIsoDate(tl.destDeadline) && tl.destWindowOpen > tl.destDeadline) {
    warnings.push({
      id: 'timeline_dest_window_order',
      severity: 'high',
      ruleLayer: 'school_policy',
      message: 'Destination admission window open date is after the document deadline.',
      action: 'Verify the correct dates on the receiving school notice.',
    });
  }

  if (isValidIsoDate(tl.boardRegCutoff) && isValidIsoDate(tl.tcExpectedDate) && tl.tcExpectedDate > tl.boardRegCutoff) {
    warnings.push({
      id: 'timeline_after_board_cutoff',
      severity: 'high',
      ruleLayer: 'board_rule',
      message: 'Expected TC issue date falls after the entered board registration/LOC cut-off.',
      action: 'Contact the receiving board regional office and school principal immediately before withdrawing from the origin school.',
    });
  }

  return {
    originCal,
    destCal,
    calendarDiffers,
    monthShift,
    isMidYear,
    warnings,
    availableCalendars: ACADEMIC_CALENDARS,
  };
}

export function evaluateContinuityPlan(profile, layerFilter = 'all') {
  const fullComparison = compareTransferRequirements(profile, 'all');
  const comparison = layerFilter === 'all' ? fullComparison : compareTransferRequirements(profile, layerFilter);
  const { findings: conflicts, nameComparisons } = detectDocumentConflicts(profile);
  const subjectReview = evaluateSubjectMappings(profile);
  const timelineReview = evaluateCalendarAndTimeline(profile);

  const checklistTotal = CHECKLIST_TEMPLATES.length;
  const checklistDone = CHECKLIST_TEMPLATES.filter((item) => profile.checklist?.[item.id] === true).length;
  const checklistPercent = checklistTotal ? Math.round((checklistDone / checklistTotal) * 100) : 0;

  // Build prioritized direct-confirmation flags across ALL applicable rule layers
  // so filtering the comparison table never hides required school/state/board checks.
  const confirmationFlags = [];

  for (const rule of fullComparison.rules) {
    if (rule.requiresDirectConfirmation && rule.questionForSchool) {
      confirmationFlags.push({
        id: `confirm_rule_${rule.id}`,
        severity: rule.midYearOnly || rule.interBoardOnly ? 'high' : 'info',
        ruleLayer: rule.ruleLayer,
        title: rule.title,
        reason: RULE_LAYERS[rule.ruleLayer]?.shortLabel || rule.ruleLayer,
        question: rule.questionForSchool,
      });
    }
  }

  for (const finding of conflicts) {
    if (finding.severity === 'high' || finding.severity === 'medium') {
      confirmationFlags.push({
        id: `confirm_conflict_${finding.id}`,
        severity: finding.severity,
        ruleLayer: finding.ruleLayer,
        title: finding.message,
        reason: finding.category.replace(/_/g, ' '),
        question: finding.action,
      });
    }
  }

  for (const warning of timelineReview.warnings) {
    if (warning.severity === 'high' || warning.severity === 'medium') {
      confirmationFlags.push({
        id: `confirm_timeline_${warning.id}`,
        severity: warning.severity,
        ruleLayer: warning.ruleLayer,
        title: warning.message,
        reason: 'calendar / timeline',
        question: warning.action,
      });
    }
  }

  for (const subjIssue of subjectReview.issues) {
    if (subjIssue.severity === 'high' || subjIssue.severity === 'medium') {
      confirmationFlags.push({
        id: `confirm_subject_${subjIssue.id}`,
        severity: subjIssue.severity,
        ruleLayer: subjIssue.ruleLayer,
        title: subjIssue.message,
        reason: 'subject mapping',
        question: 'Confirm in writing with the receiving school whether this subject/language can be continued or substituted.',
      });
    }
  }

  const highCount = confirmationFlags.filter((f) => f.severity === 'high').length;
  const conflictCount = conflicts.filter((f) => f.severity === 'high' || f.severity === 'medium').length;

  return {
    comparison,
    conflicts,
    nameComparisons,
    subjectReview,
    timelineReview,
    confirmationFlags,
    checklistProgress: {
      done: checklistDone,
      total: checklistTotal,
      percent: checklistPercent,
    },
    summaryStats: {
      applicableRulesCount: comparison.rules.length,
      conflictCount,
      highPriorityFlags: highCount,
      flaggedSubjects: subjectReview.flaggedCount,
      calendarWarnings: timelineReview.warnings.length,
    },
    nonGuaranteeNotice: NON_GUARANTEE_NOTICE,
  };
}

export function buildPrintableChecklist(profile, evaluation, generatedDate = new Date().toISOString().slice(0, 10)) {
  const { comparison, conflicts, subjectReview, timelineReview, confirmationFlags, checklistProgress } = evaluation;
  const lines = [
    'PUBLIC SCHOOL TRANSFER CERTIFICATE & RECORD CONTINUITY CHECKLIST',
    '='.repeat(64),
    `Prepared on: ${generatedDate}`,
    `Cycle: ${comparison.effectiveCycle}`,
    `Child alias (non-identifying): ${profile.alias}`,
    `Class stage: ${comparison.stageInfo.label}`,
    `Origin: ${profile.originState} — ${comparison.originBoardInfo.shortLabel} (${timelineReview.originCal.label})`,
    `Destination: ${profile.destState} — ${comparison.destBoardInfo.shortLabel} (${timelineReview.destCal.label})`,
    `Transfer timing: ${profile.transferTiming.replace(/_/g, ' ')}`,
    '',
    'IMPORTANT DISCLAIMER',
    NON_GUARANTEE_NOTICE,
    '',
    'PRIVACY REMINDER',
    PRIVACY_MINIMIZATION_NOTICE,
    '',
    `CHECKLIST PROGRESS (${checklistProgress.done}/${checklistProgress.total} — ${checklistProgress.percent}%)`,
    ...CHECKLIST_TEMPLATES.map(
      (item) => `${profile.checklist?.[item.id] ? '[x]' : '[ ]'} [${RULE_LAYERS[item.ruleLayer].shortLabel}] ${item.label}`
    ),
    '',
    'MISSING / CONFLICTING DOCUMENTS & RECORD CHECKS',
    ...(conflicts.length
      ? conflicts.map((c) => `- [${c.severity.toUpperCase()} | ${RULE_LAYERS[c.ruleLayer].shortLabel}] ${c.message}`)
      : ['- No missing or conflicting records flagged in current draft.']),
    '',
    'APPLICABLE REQUIREMENT SOURCES & REVIEW STATUS',
    ...(comparison.rules.length
      ? comparison.rules.map((rule) => {
          const source = rule.sourceReview || {};
          const statusLabel = {
            primary_document: 'Official primary document linked',
            official_guidance: 'Official guidance linked',
            official_portal_reference: 'Official portal only; exact notice not linked',
            institution_confirmation_required: 'No public institution policy linked; confirm directly',
          }[source.status] || 'Source status unavailable';
          const dates = [
            source.publicationDate ? `Published/enacted ${source.publicationDate}` : null,
            source.effectiveDate ? `Effective ${source.effectiveDate}` : null,
            source.lastVerifiedDate ? `Source page checked ${source.lastVerifiedDate}` : null,
          ].filter(Boolean).join('; ');
          return `- ${rule.title} [${statusLabel}] · ${source.authority || rule.authority} · ${source.jurisdiction || 'Jurisdiction not specified'}${dates ? ` · ${dates}` : ''} · ${source.url || rule.officialSourceUrl || 'No public source linked'}${source.note ? ` · ${source.note}` : ''}`;
        })
      : ['- No applicable source records are available for this selection; confirm with the receiving authority.']),
    '',
    'SUBJECT MAPPING',
    ...(profile.subjectMappings.length
      ? profile.subjectMappings.map(
          (row) => `- ${row.category}: ${row.originSubject || '(blank)'} -> ${row.destSubject || '(blank)'} [${row.status}]`
        )
      : [`- No subjects entered yet (${subjectReview.total} mapped).`]),
    '',
    'ACADEMIC CALENDAR & TIMELINE FLAGS',
    ...(timelineReview.warnings.length
      ? timelineReview.warnings.map((w) => `- [${w.severity.toUpperCase()} | ${RULE_LAYERS[w.ruleLayer].shortLabel}] ${w.message}`)
      : ['- No calendar or timeline warnings flagged.']),
    '',
    'DIRECT CONFIRMATION QUESTIONS FOR RECEIVING INSTITUTION',
    ...(confirmationFlags.length
      ? confirmationFlags.map((flag) => `- [${flag.reason}] ${flag.question}`)
      : ['- None flagged.']),
    '',
    'NOTES (PRIVATE, LOCAL-ONLY)',
    profile.notes || 'None',
  ];
  return lines.join('\n');
}
