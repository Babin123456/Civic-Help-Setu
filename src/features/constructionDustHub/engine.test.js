import { describe, expect, it } from 'vitest';
import {
  AGENCY_CATEGORIES,
  ADVISORIES,
  RECORD_TYPES,
} from './catalog.js';
import {
  addTimelineEvent,
  analyzeRepeatIncidents,
  buildAnonymizedSummary,
  categorizeRecordCounts,
  createCoordinationReport,
  evaluateAdvisoryFreshness,
  findDuplicateReports,
  getAdvisoriesForJurisdiction,
  loadStoredReports,
  resolveResponsibleAgencies,
  saveStoredReports,
} from './engine.js';
import {
  anonymizeReportFields,
  checkPartyAttribution,
  inspectPrivacyRisks,
  redactExportText,
  validatePrivacySafeLocation,
} from './privacy.js';

const BASE_TODAY = '2026-12-25';

function makeValidObservation(overrides = {}) {
  return {
    jurisdiction: 'DL',
    ward: 'West Zone',
    landmark: 'Near Metro Gate 2 service road',
    observationDate: '2026-12-24',
    categoryId: 'unscreened_excavation',
    recordType: RECORD_TYPES.OBSERVATION,
    description: 'Visible dust plume rising from excavation area along the public road edge.',
    evidenceType: 'Text-only note (low bandwidth)',
    ...overrides,
  };
}

describe('multiple responsible agencies routing', () => {
  it('maps unscreened excavation to municipal, pollution-control, and construction-site agencies', () => {
    const result = resolveResponsibleAgencies({
      jurisdiction: 'DL',
      categoryId: 'unscreened_excavation',
    });

    expect(result.isMultiAgency).toBe(true);
    expect(result.distinctRoles).toEqual(
      expect.arrayContaining([
        AGENCY_CATEGORIES.MUNICIPAL,
        AGENCY_CATEGORIES.POLLUTION_CONTROL,
        AGENCY_CATEGORIES.CONSTRUCTION_SITE,
      ]),
    );
    expect(result.agencies.length).toBeGreaterThanOrEqual(3);
    result.agencies.forEach((agency) => {
      expect(agency.safeUrl).toMatch(/^https:\/\//);
      expect(agency.lastChecked).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(agency.complaintChannel.length).toBeGreaterThan(0);
    });
  });

  it('returns multiple agencies across Mumbai, Bengaluru, Chennai, and national fallback', () => {
    for (const jurisdiction of ['MH', 'KA', 'TN', 'OTHER']) {
      const result = resolveResponsibleAgencies({
        jurisdiction,
        categoryId: 'uncovered_stockpile',
      });
      expect(result.isMultiAgency).toBe(true);
      expect(result.distinctRoles).toContain(AGENCY_CATEGORIES.MUNICIPAL);
      expect(result.distinctRoles).toContain(AGENCY_CATEGORIES.POLLUTION_CONTROL);
    }
  });
});

describe('stale and revoked advisories', () => {
  it('flags revoked GRAP Stage III order as stale and revoked after revocation date', () => {
    const stage3 = ADVISORIES.find((a) => a.id === 'caqm-grap-stage3-2026');
    const freshness = evaluateAdvisoryFreshness(stage3, '2026-12-25');

    expect(freshness.status).toBe('revoked');
    expect(freshness.isStale).toBe(true);
    expect(freshness.warning).toContain('Withdrawn on 2026-11-17');
  });

  it('archives superseded 2016 C&D rules and surfaces the 2025 rules with effective-date provenance', () => {
    const archived = ADVISORIES.find((item) => item.id === 'cd-waste-rules-2016-archived');
    const current = ADVISORIES.find((item) => item.id === 'environment-cd-waste-rules-2025');

    expect(evaluateAdvisoryFreshness(archived, BASE_TODAY).status).toBe('revoked');
    expect(archived.revokedDate).toBe('2026-04-01');
    expect(current.publishedDate).toBe('2025-04-02');
    expect(current.effectiveDate).toBe('2026-04-01');
    expect(current.lastChecked).toBe(BASE_TODAY);
    expect(current.url).toMatch(/^https:\/\//);
  });

  it('flags advisory as stale when lastChecked exceeds maxAgeDays', () => {
    const freshness = evaluateAdvisoryFreshness(
      {
        id: 'test-adv',
        lastChecked: '2026-09-01',
        maxAgeDays: 30,
        revokedDate: null,
      },
      '2026-12-25',
    );
    expect(freshness.status).toBe('stale');
    expect(freshness.isStale).toBe(true);
    expect(freshness.ageDays).toBeGreaterThan(100);
  });

  it('distinguishes active, aging, and unknown/future check dates', () => {
    expect(
      evaluateAdvisoryFreshness({ lastChecked: '2026-12-20', maxAgeDays: 30 }, BASE_TODAY).status,
    ).toBe('active');
    expect(
      evaluateAdvisoryFreshness({ lastChecked: '2026-11-30', maxAgeDays: 30 }, BASE_TODAY).status,
    ).toBe('aging');
    expect(
      evaluateAdvisoryFreshness({ lastChecked: '2027-01-05', maxAgeDays: 30 }, BASE_TODAY).status,
    ).toBe('unknown');
    expect(
      evaluateAdvisoryFreshness({ lastChecked: null, maxAgeDays: 30 }, BASE_TODAY).status,
    ).toBe('unknown');
  });

  it('annotates jurisdiction advisories with provenance and freshness status', () => {
    const list = getAdvisoriesForJurisdiction('DL', BASE_TODAY);
    expect(list.some((a) => a.freshness.status === 'revoked')).toBe(true);
    expect(list.some((a) => a.jurisdiction === 'OTHER')).toBe(true);
    list.forEach((item) => {
      expect(item.authority).toBeTruthy();
      expect(item.safeUrl).toMatch(/^https:\/\//);
    });
  });
});

describe('duplicate report detection', () => {
  it('blocks exact duplicate reports by default and allows linked duplicate when opted in', () => {
    const first = createCoordinationReport(makeValidObservation(), [], { today: BASE_TODAY });
    expect(first.ok).toBe(true);

    const dup = createCoordinationReport(makeValidObservation(), [first.report], {
      today: BASE_TODAY,
    });
    expect(dup.ok).toBe(false);
    expect(dup.duplicateCheck.isDuplicate).toBe(true);
    expect(dup.duplicateCheck.matches[0].matchType).toBe('exact');

    const linkedDup = createCoordinationReport(
      makeValidObservation({ allowDuplicateRecord: true }),
      [first.report],
      { today: BASE_TODAY },
    );
    expect(linkedDup.ok).toBe(true);
    expect(linkedDup.report.duplicateOf).toBe(first.report.id);
    expect(linkedDup.warnings.some((w) => w.toLowerCase().includes('duplicate'))).toBe(true);
  });

  it('detects near-duplicate reports within 1 day with closely matching text', () => {
    const first = createCoordinationReport(makeValidObservation(), [], { today: BASE_TODAY });
    const nearCheck = findDuplicateReports(
      makeValidObservation({
        observationDate: '2026-12-25',
        description: 'Visible dust plume rising from excavation area along the road edge.',
      }),
      [first.report],
    );

    expect(nearCheck.isDuplicate).toBe(true);
    expect(nearCheck.matches[0].matchType).toBe('near_duplicate');
    expect(nearCheck.matches[0].similarity).toBeGreaterThanOrEqual(0.5);
  });
});

describe('anonymized submissions and privacy guardrails', () => {
  it('strips reporter identity, home address, Aadhaar/PAN, and raw image/EXIF fields', () => {
    const result = anonymizeReportFields({
      ...makeValidObservation(),
      reporterName: 'Aarav Sharma',
      reporterEmail: 'citizen@example.org',
      reporterPhone: '9876543210',
      homeAddress: 'Flat 4B, Green Park',
      aadhaar: '2345 6789 0123',
      pan: 'ABCDE1234F',
      rawImageDataUrl: 'data:image/jpeg;base64,abc',
      exifLocation: '28.6139,77.2090',
    });

    expect(result.isAnonymous).toBe(true);
    expect(result.strippedKeys).toEqual(
      expect.arrayContaining([
        'reporterName',
        'reporterEmail',
        'reporterPhone',
        'homeAddress',
        'aadhaar',
        'pan',
        'rawImageDataUrl',
        'exifLocation',
      ]),
    );
    expect(result.data.reporterName).toBeUndefined();
    expect(result.data.rawImageDataUrl).toBeUndefined();
  });

  it('rejects home addresses, vehicle plates, emails, and Aadhaar/phone in location or notes', () => {
    const locCheck = validatePrivacySafeLocation({
      ward: 'Ward 8',
      landmark: 'Outside my home Flat No 12B',
    });
    expect(locCheck.valid).toBe(false);
    expect(locCheck.errors.some((e) => e.toLowerCase().includes('home address'))).toBe(true);

    const risk = inspectPrivacyRisks('Truck DL01AB1234 spotted; call 9876543210 or mail test@gmail.com');
    expect(risk.safe).toBe(false);
    expect(risk.issues.map((i) => i.code)).toEqual(
      expect.arrayContaining(['VEHICLE_PLATE_DETECTED']),
    );
  });

  it('requires face and address redaction confirmation for redacted photo metadata', () => {
    const unconfirmed = createCoordinationReport(
      makeValidObservation({
        evidenceType: 'Redacted photo metadata only',
        redactionChecklist: { facesRedacted: true, homeAddressExcluded: false },
      }),
      [],
      { today: BASE_TODAY },
    );
    expect(unconfirmed.ok).toBe(false);
    expect(unconfirmed.errors.some((e) => e.includes('redaction checks'))).toBe(true);

    const confirmed = createCoordinationReport(
      makeValidObservation({
        evidenceType: 'Redacted photo metadata only',
        redactionChecklist: {
          facesRedacted: true,
          homeAddressExcluded: true,
          platesExcluded: true,
          identifiersExcluded: true,
        },
      }),
      [],
      { today: BASE_TODAY },
    );
    expect(confirmed.ok).toBe(true);
    expect(confirmed.report.redactionConfirmed).toBe(true);
  });

  it('redacts sensitive tokens in exported plain-text summaries', () => {
    const scrubbed = redactExportText('Contact test@example.org or 9876543210 plate MH12AB1234');
    expect(scrubbed).toContain('[redacted-email]');
    expect(scrubbed).toContain('[redacted-phone]');
    expect(scrubbed).toContain('[redacted-plate]');
  });
});

describe('responsible party attribution & evidence separation', () => {
  it('never accepts responsible-party names, including alongside a user-cited notice', () => {
    const blocked = createCoordinationReport(
      makeValidObservation({ claimedParty: 'ABC Builders Pvt Ltd' }),
      [],
      { today: BASE_TODAY },
    );
    expect(blocked.ok).toBe(false);
    expect(blocked.errors.some((e) => e.includes('does not store or publish a named responsible party'))).toBe(true);

    const textCheck = checkPartyAttribution({
      description: 'The violator is XYZ Infra near the junction.',
      hasOfficialNoticeReference: true,
    });
    expect(textCheck.allowed).toBe(false);

    const citedNoticeStillCannotNameParty = checkPartyAttribution({
      description: 'Visible dust plume recorded along the public road edge.',
      claimedParty: 'Named in notice',
      hasOfficialNoticeReference: true,
    });
    expect(citedNoticeStillCannotNameParty.allowed).toBe(false);
    expect(citedNoticeStillCannotNameParty.attributionStatus).toBe('party_name_rejected');
  });

  it('separates citizen observations, measured reading references, and official notices', () => {
    const obs = createCoordinationReport(makeValidObservation(), [], { today: BASE_TODAY });
    const reading = createCoordinationReport(
      makeValidObservation({
        observationDate: '2026-12-23',
        categoryId: 'uncovered_stockpile',
        recordType: RECORD_TYPES.MEASURED_READING,
        measuredReading: {
          stationId: 'CPCB-DL-01',
          parameter: 'PM10',
          value: 280,
          unit: 'ug/m3',
          sourceStatus: 'official_station',
        },
      }),
      [obs.report],
      { today: BASE_TODAY },
    );
    const notice = createCoordinationReport(
      makeValidObservation({
        observationDate: '2026-12-22',
        categoryId: 'debris_spill',
        recordType: RECORD_TYPES.OFFICIAL_NOTICE,
        officialNotice: {
          issuingAuthority: 'DPCC',
          referenceNumber: 'DPCC/2026/DUST/42',
          noticeDate: '2026-12-22',
          sourceUrl: 'https://dpcc.delhigovt.nic.in/?case=private#reporter',
        },
      }),
      [obs.report, reading.report],
      { today: BASE_TODAY },
    );

    expect(obs.ok).toBe(true);
    expect(reading.ok).toBe(true);
    expect(notice.ok).toBe(true);
    expect(notice.report.attributionStatus).toBe('user_cited_notice_reference_unverified');
    expect(notice.report.claimedParty).toBeNull();
    expect(notice.report.officialNotice.sourceVerificationStatus).toBe(
      'user_cited_not_independently_verified',
    );
    expect(notice.report.officialNotice.sourceUrl).toBe('https://dpcc.delhigovt.nic.in/');

    const counts = categorizeRecordCounts([obs.report, reading.report, notice.report]);
    expect(counts).toEqual({
      observations: 1,
      measuredReadings: 1,
      noticeReferences: 1,
    });

    const summary = buildAnonymizedSummary(obs.report, BASE_TODAY);
    expect(summary).toContain('Unverified observation — responsible party not identified');
    expect(summary).toContain('MUNICIPAL CONSTRUCTION DUST COORDINATION SUMMARY (ANONYMIZED)');
    const noticeSummary = buildAnonymizedSummary(notice.report, BASE_TODAY);
    expect(noticeSummary).toContain('User-cited notice reference — not independently verified');
    expect(noticeSummary).not.toContain('Named in Notice');
    expect(noticeSummary).toContain('Published 2025-04-02 · Effective 2026-04-01');
    expect(noticeSummary).toContain('https://www.moef.gov.in/uploads/pdf-uploads/pdf_68400a20010e08.34881498.pdf');
  });
});

describe('repeat incidents and follow-up timeline', () => {
  it('tracks acknowledgement, inspection, action taken, and post-action recurrence', () => {
    const initial = createCoordinationReport(
      makeValidObservation({ observationDate: '2026-12-10' }),
      [],
      { today: BASE_TODAY },
    );
    expect(initial.ok).toBe(true);

    let report = initial.report;
    report = addTimelineEvent(
      report,
      { date: '2026-12-12', event: 'Acknowledgement received', note: 'Complaint logged externally.' },
      BASE_TODAY,
    ).report;
    report = addTimelineEvent(
      report,
      { date: '2026-12-14', event: 'Inspection scheduled or reported', note: 'Ward inspection noted.' },
      BASE_TODAY,
    ).report;
    report = addTimelineEvent(
      report,
      { date: '2026-12-16', event: 'Action taken reported', note: 'Covering reported on portal.' },
      BASE_TODAY,
    ).report;
    report = addTimelineEvent(
      report,
      { date: '2026-12-20', event: 'Repeat observation', note: 'Loose dust seen again from road.' },
      BASE_TODAY,
    ).report;

    const [analysis] = analyzeRepeatIncidents([report]);
    expect(analysis.ackReceived).toBe(true);
    expect(analysis.inspected).toBe(true);
    expect(analysis.actionReported).toBe(true);
    expect(analysis.isRepeatIncident).toBe(true);
    expect(analysis.recurredAfterAction).toBe(true);
    expect(analysis.observationDays).toBe(2);
    expect(analysis.status).toBe('recurred_after_action');
  });

  it('flags conflicting observations logged on the same date', () => {
    const initial = createCoordinationReport(
      makeValidObservation({ observationDate: '2026-12-18' }),
      [],
      { today: BASE_TODAY },
    );
    const updated = addTimelineEvent(
      initial.report,
      { date: '2026-12-18', event: 'No visible dust observed', note: 'Evening pass appeared clear.' },
      BASE_TODAY,
    );
    expect(updated.ok).toBe(true);
    const [analysis] = analyzeRepeatIncidents([updated.report]);
    expect(analysis.sameDayConflict).toBe(true);
    expect(analysis.status).toBe('conflicting_observations');
  });

  it('persists and recovers reports safely with a storage adapter', () => {
    const mem = new Map();
    const storage = {
      getItem: (k) => mem.get(k) || null,
      setItem: (k, v) => mem.set(k, v),
    };
    const created = createCoordinationReport(makeValidObservation(), [], { today: BASE_TODAY });
    expect(saveStoredReports([created.report], storage)).toBe(true);
    const loaded = loadStoredReports(storage);
    expect(loaded).toHaveLength(1);
    expect(loaded[0].id).toBe(created.report.id);
  });
});
