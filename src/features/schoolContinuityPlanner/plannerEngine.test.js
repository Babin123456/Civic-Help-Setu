import { beforeEach, describe, expect, it } from 'vitest';
import { STORAGE_INVENTORY_ALLOWLIST } from '../../services/sensitiveStorageGuardService.js';
import {
  CHECKLIST_TEMPLATES,
  DOCUMENT_TEMPLATES,
  REQUIREMENT_RULES,
  REQUIREMENT_SOURCE_STATUS,
  RULE_LAYER_ORDER,
} from './data.js';
import {
  getPlannerLanguageStatus,
  translatePlannerMessage,
} from './messages.js';
import {
  analyzeNameVariation,
  buildPrintableChecklist,
  compareTransferRequirements,
  createChildProfile,
  detectDocumentConflicts,
  duplicateProfileSettings,
  evaluateCalendarAndTimeline,
  evaluateContinuityPlan,
  evaluateSubjectMappings,
  findSensitiveDraftIssues,
} from './plannerEngine.js';
import {
  exportContinuityDraftsJson,
  purgeContinuityDrafts,
  readContinuityDrafts,
  saveContinuityDrafts,
  SCHOOL_CONTINUITY_STORAGE_KEY,
} from './storage.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, val) => { map.set(key, String(val)); },
    removeItem: (key) => { map.delete(key); },
    clear: () => { map.clear(); },
  };
}

describe('schoolContinuityPlanner engine (#5478)', () => {
  it('tags every rule with a valid layer and explicit source-review state', () => {
    for (const rule of REQUIREMENT_RULES) {
      expect(RULE_LAYER_ORDER).toContain(rule.ruleLayer);
      expect(Object.values(REQUIREMENT_SOURCE_STATUS)).toContain(rule.sourceReview.status);
      expect(rule.sourceReview.title).toBeTruthy();
      expect(rule.sourceReview.authority).toBeTruthy();
      expect(rule.sourceReview.jurisdiction).toBeTruthy();
      if (rule.sourceReview.url) {
        expect(rule.sourceReview.url.startsWith('https://')).toBe(true);
        expect(rule.officialSourceUrl).toBe(rule.sourceReview.url);
      } else {
        expect(rule.sourceReview.status).toBe(REQUIREMENT_SOURCE_STATUS.INSTITUTION_CONFIRMATION);
        expect(rule.requiresDirectConfirmation).toBe(true);
      }
    }
    for (const doc of DOCUMENT_TEMPLATES) {
      expect(RULE_LAYER_ORDER).toContain(doc.ruleLayer);
      expect(doc.officialUrl.startsWith('https://')).toBe(true);
    }
    for (const item of CHECKLIST_TEMPLATES) {
      expect(RULE_LAYER_ORDER).toContain(item.ruleLayer);
    }
  });

  it('dates primary sources, corrects the RTE section citation, and exposes source gaps in print', () => {
    const rteProtection = REQUIREMENT_RULES.find((rule) => rule.id === 'req_rte_tc_protection');
    const rteIssuance = REQUIREMENT_RULES.find((rule) => rule.id === 'req_origin_tc_issuance');
    const schoolPolicy = REQUIREMENT_RULES.find((rule) => rule.id === 'req_school_admission_policy');

    expect(rteProtection.sourceReview.status).toBe(REQUIREMENT_SOURCE_STATUS.PRIMARY_DOCUMENT);
    expect(rteProtection.sourceReview.publicationDate).toBe('2009-08-26');
    expect(rteProtection.sourceReview.effectiveDate).toBe('2010-04-01');
    expect(rteProtection.sourceReview.lastVerifiedDate).toBe('2026-12-25');
    expect(rteIssuance.summary).toContain('RTE Section 5(3)');
    expect(rteIssuance.summary).not.toContain('Section 5(2)');

    expect(schoolPolicy.sourceReview.status).toBe(
      REQUIREMENT_SOURCE_STATUS.INSTITUTION_CONFIRMATION,
    );
    expect(schoolPolicy.officialSourceUrl).toBeNull();

    const profile = createChildProfile({ originBoard: 'cbse', destBoard: 'state_board' });
    const printable = buildPrintableChecklist(profile, evaluateContinuityPlan(profile), '2026-12-25');
    expect(printable).toContain('APPLICABLE REQUIREMENT SOURCES & REVIEW STATUS');
    expect(printable).toContain('Official primary document linked');
    expect(printable).toContain('No public institution policy linked; confirm directly');
    expect(printable).toContain(rteProtection.sourceReview.url);
  });

  it('filters requirement comparison cleanly by rule layer (board vs state vs school)', () => {
    const profile = createChildProfile({
      originState: 'Maharashtra',
      destState: 'Karnataka',
      originBoard: 'cbse',
      destBoard: 'state_board',
      gradeStage: 'secondary_9_10',
      transferTiming: 'mid_year',
    });

    const boardOnly = compareTransferRequirements(profile, 'board_rule');
    const stateOnly = compareTransferRequirements(profile, 'state_rule');
    const schoolOnly = compareTransferRequirements(profile, 'school_policy');

    expect(boardOnly.rules.length).toBeGreaterThan(0);
    expect(boardOnly.rules.every((r) => r.ruleLayer === 'board_rule')).toBe(true);
    expect(stateOnly.rules.length).toBeGreaterThan(0);
    expect(stateOnly.rules.every((r) => r.ruleLayer === 'state_rule')).toBe(true);
    expect(schoolOnly.rules.length).toBeGreaterThan(0);
    expect(schoolOnly.rules.every((r) => r.ruleLayer === 'school_policy')).toBe(true);
  });

  it('handles mid-year transfers with higher-severity board registration flags for Classes IX–XII', () => {
    const elementaryMidYear = createChildProfile({
      gradeStage: 'upper_primary_6_8',
      transferTiming: 'mid_year',
    });
    const secondaryMidYear = createChildProfile({
      gradeStage: 'secondary_9_10',
      transferTiming: 'mid_year',
    });

    const elemEval = evaluateContinuityPlan(elementaryMidYear);
    const secEval = evaluateContinuityPlan(secondaryMidYear);

    const elemMidWarn = elemEval.timelineReview.warnings.find((w) => w.id === 'mid_year_transfer');
    const secMidWarn = secEval.timelineReview.warnings.find((w) => w.id === 'mid_year_transfer');

    expect(elemMidWarn?.severity).toBe('medium');
    expect(secMidWarn?.severity).toBe('high');
    expect(secMidWarn?.ruleLayer).toBe('board_rule');
    expect(
      secEval.comparison.rules.some((r) => r.id === 'req_midyear_board_reg')
    ).toBe(true);
    expect(
      elemEval.comparison.rules.some((r) => r.id === 'req_midyear_board_reg')
    ).toBe(false);
    expect(elemEval.comparison.rules.some((r) => r.id === 'req_rte_tc_protection')).toBe(true);
    expect(secEval.comparison.rules.some((r) => r.id === 'req_rte_tc_protection')).toBe(false);
  });

  it('flags inter-board changes (CBSE/CISCE/NIOS/State) for migration and equivalence confirmation', () => {
    const sameBoard = createChildProfile({
      originBoard: 'cbse',
      destBoard: 'cbse',
      gradeStage: 'senior_secondary_11_12',
    });
    const crossBoard = createChildProfile({
      originBoard: 'cisce',
      destBoard: 'state_board',
      gradeStage: 'senior_secondary_11_12',
      documents: {
        tc_slc: { status: 'available', note: '' },
        marksheet: { status: 'available', note: '' },
        migration: { status: 'missing', note: '' },
        equivalence: { status: 'missing', note: '' },
      },
    });
    const niosMove = createChildProfile({
      originBoard: 'nios',
      destBoard: 'cbse',
      gradeStage: 'secondary_9_10',
      originCalendar: 'nios_dual',
      destCalendar: 'apr_mar',
    });

    expect(
      compareTransferRequirements(sameBoard).rules.some((r) => r.id === 'req_board_migration')
    ).toBe(false);

    const crossEval = evaluateContinuityPlan(crossBoard);
    expect(crossEval.comparison.isInterBoard).toBe(true);
    expect(crossEval.comparison.rules.some((r) => r.id === 'req_board_migration')).toBe(true);
    expect(crossEval.comparison.rules.some((r) => r.id === 'req_board_equivalence')).toBe(true);
    expect(crossEval.conflicts.some((c) => c.id === 'missing_migration')).toBe(true);
    expect(crossEval.conflicts.some((c) => c.id === 'missing_equivalence')).toBe(true);

    const niosEval = evaluateContinuityPlan(niosMove);
    expect(niosEval.timelineReview.warnings.some((w) => w.id === 'nios_exam_cycle')).toBe(true);
  });

  it('detects name variations accurately across formatting, initials, middle names, order, and spelling', () => {
    expect(analyzeNameVariation('A. Sharma', 'A. Sharma').kind).toBe('exact_match');
    expect(analyzeNameVariation('A. Sharma', 'a sharma').kind).toBe('casing_or_punctuation');
    expect(analyzeNameVariation('A. Sharma', 'Ananya Sharma').kind).toBe('initial_expansion');
    expect(analyzeNameVariation('R. K. Verma', 'Raj Kumar Verma').kind).toBe('initial_expansion');
    expect(analyzeNameVariation('Ananya Rao', 'Ananya Devi Rao').kind).toBe('middle_name_difference');
    expect(analyzeNameVariation('Patel Aarav', 'Aarav Patel').kind).toBe('token_order_reversed');
    expect(analyzeNameVariation('Aarav Patel', 'Aravind Nair').kind).toBe('spelling_or_token_mismatch');
    expect(analyzeNameVariation('Aarav Patel', 'Aravind Nair').severity).toBe('high');
  });

  it('identifies missing certificates, class/date conflicts, and non-PII DOB/parent mismatches', () => {
    const profile = createChildProfile({
      originState: 'Uttar Pradesh',
      destState: 'Tamil Nadu',
      originBoard: 'state_board',
      destBoard: 'cbse',
      gradeStage: 'elementary_1_5',
      documents: {
        tc_slc: { status: 'missing', note: '' },
        marksheet: { status: 'missing', note: '' },
        countersignature: { status: 'pending', note: '' },
      },
      recordMeta: {
        originLastClass: '4',
        marksheetClass: '3',
        targetClass: '7',
        tcLeavingDate: '2026-06-20',
        tcIssueDate: '2026-06-10',
        dobConsistency: 'mismatch',
        parentNameConsistency: 'mismatch',
      },
      nameCheck: {
        referenceLabel: 'A. Nair',
        tcLabel: 'Ananya Nair',
        marksheetLabel: 'Ananya Menon',
      },
    });

    const { findings } = detectDocumentConflicts(profile);
    const ids = findings.map((f) => f.id);

    expect(ids).toContain('missing_tc');
    expect(ids).toContain('missing_marksheet');
    expect(ids).toContain('pending_countersignature');
    expect(ids).toContain('class_conflict_tc_marksheet');
    expect(ids).toContain('class_progression_gap');
    expect(ids).toContain('tc_date_conflict');
    expect(ids).toContain('dob_consistency_mismatch');
    expect(ids).toContain('parent_name_consistency_mismatch');
    expect(ids).toContain('name_variation_tcLabel');
    expect(ids).toContain('name_variation_marksheetLabel');

    const tcFinding = findings.find((f) => f.id === 'missing_tc');
    expect(tcFinding.message).toContain('RTE Section 5(3)');
    expect(tcFinding.message).toContain('require direct school confirmation');
  });

  it('detects differing academic calendars and timeline ordering conflicts', () => {
    const profile = createChildProfile({
      originCalendar: 'apr_mar',
      destCalendar: 'jun_apr',
      gradeStage: 'senior_secondary_11_12',
      transferTiming: 'mid_year',
      timeline: {
        tcAppliedDate: '2026-07-20',
        tcExpectedDate: '2026-08-15',
        destWindowOpen: '2026-08-10',
        destDeadline: '2026-08-01',
        boardRegCutoff: '2026-08-05',
      },
    });

    const review = evaluateCalendarAndTimeline(profile);
    const ids = review.warnings.map((w) => w.id);

    expect(review.calendarDiffers).toBe(true);
    expect(review.monthShift).toBe(2);
    expect(ids).toContain('calendar_mismatch');
    expect(ids).toContain('timeline_tc_after_deadline');
    expect(ids).toContain('timeline_dest_window_order');
    expect(ids).toContain('timeline_after_board_cutoff');
  });

  it('flags unaligned or missing-language subject mappings across boards/states', () => {
    const profile = createChildProfile({
      originState: 'Delhi',
      destState: 'Maharashtra',
      originBoard: 'cbse',
      destBoard: 'state_board',
      subjectMappings: [
        { id: 's1', category: 'core', originSubject: 'Mathematics', destSubject: 'Algebra/Geometry', status: 'needs_review' },
        { id: 's2', category: 'elective', originSubject: 'French', destSubject: '', status: 'unavailable_at_destination' },
      ],
    });

    const res = evaluateSubjectMappings(profile);
    expect(res.total).toBe(2);
    expect(res.flaggedCount).toBe(2);
    expect(res.issues.some((i) => i.id === 'language_slot_missing')).toBe(true);
    expect(res.issues.some((i) => i.id === 'subject_flag_s2' && i.severity === 'high')).toBe(true);
  });

  it('isolates child records when duplicating route settings and building printable output', () => {
    const childA = createChildProfile({
      alias: 'Child A — Class 8',
      originState: 'Delhi',
      destState: 'Kerala',
      originBoard: 'cbse',
      destBoard: 'state_board',
      documents: { tc_slc: { status: 'available', note: 'Origin copy ready' } },
      checklist: { chk_origin_authority: true },
      subjectMappings: [{ id: 's1', category: 'core', originSubject: 'Science', destSubject: 'Science', status: 'aligned' }],
      notes: 'Child A private note',
    });

    const childB = duplicateProfileSettings(childA, 'Child B — Class 3');

    expect(childB.id).not.toBe(childA.id);
    expect(childB.originState).toBe('Delhi');
    expect(childB.destState).toBe('Kerala');
    expect(childB.documents.tc_slc.status).toBe('pending');
    expect(childB.documents.tc_slc.note).toBe('');
    expect(childB.checklist.chk_origin_authority).toBe(false);
    expect(childB.subjectMappings).toEqual([]);
    expect(childB.notes).toBe('');

    const evalA = evaluateContinuityPlan(childA);
    const printableA = buildPrintableChecklist(childA, evalA, '2026-12-25');
    expect(printableA).toContain('Child A — Class 8');
    expect(printableA).not.toContain('Child B — Class 3');
    expect(printableA).toContain('never guarantees school admission');
    expect(printableA).toContain('Child A private note');
  });

  it('reports multilingual fallback honestly for non-English locales', () => {
    const hiStatus = getPlannerLanguageStatus('hi');
    const bnStatus = getPlannerLanguageStatus('bn');
    expect(hiStatus.usesEnglishFallback).toBe(true);
    expect(bnStatus.usesEnglishFallback).toBe(true);
    expect(translatePlannerMessage('hi', 'ruleLayer.board_rule').text).toBe('बोर्ड नियम');
    expect(translatePlannerMessage('bn', 'ruleLayer.school_policy').isFallback).toBe(false);
    expect(translatePlannerMessage('ta', 'nonexistent.key').isFallback).toBe(true);
  });

  describe('privacy & local-only draft storage', () => {
    let storage;

    beforeEach(() => {
      storage = createMemoryStorage();
    });

    it('registers storage key in STORAGE_INVENTORY_ALLOWLIST with consentRequired=true', () => {
      const def = STORAGE_INVENTORY_ALLOWLIST[SCHOOL_CONTINUITY_STORAGE_KEY];
      expect(def).toBeTruthy();
      expect(def.consentRequired).toBe(true);
      expect(def.storageType).toBe('localStorage');
    });

    it('blocks sensitive data in notes/fields and requires explicit consent to save', () => {
      expect(findSensitiveDraftIssues('1234 5678 9012')).toContain('AADHAAR');
      expect(findSensitiveDraftIssues('my OTP is 456789')).toContain('OTP_OR_PASSCODE');
      expect(findSensitiveDraftIssues('test@example.com')).toContain('EMAIL');
      expect(findSensitiveDraftIssues('9876543210')).toContain('PHONE');
      expect(findSensitiveDraftIssues('roll no 42')).toContain('STUDENT_ID');

      const child = createChildProfile({ alias: 'Child A' });
      expect(() =>
        saveContinuityDrafts({ consentGranted: false, children: [child], activeChildId: child.id }, storage)
      ).toThrow(/consent/i);

      const leakyChild = createChildProfile({ notes: 'Aadhaar 1234 5678 9012' });
      expect(() =>
        saveContinuityDrafts({ consentGranted: true, children: [leakyChild], activeChildId: leakyChild.id }, storage)
      ).toThrow(/AADHAAR/);
    });

    it('saves, reads, exports, and purges isolated multi-child drafts locally', () => {
      const childA = createChildProfile({ alias: 'Child A', notes: 'Safe note A' });
      const childB = createChildProfile({ alias: 'Child B', notes: 'Safe note B' });

      saveContinuityDrafts(
        { consentGranted: true, children: [childA, childB], activeChildId: childB.id },
        storage
      );

      const loaded = readContinuityDrafts(storage);
      expect(loaded.consentGranted).toBe(true);
      expect(loaded.children).toHaveLength(2);
      expect(loaded.activeChildId).toBe(childB.id);

      const exported = JSON.parse(exportContinuityDraftsJson(loaded));
      expect(exported.children).toHaveLength(2);
      expect(exported.disclaimer).toContain('Does not guarantee admission');

      purgeContinuityDrafts(storage);
      expect(storage.getItem(SCHOOL_CONTINUITY_STORAGE_KEY)).toBeNull();
    });
  });
});
