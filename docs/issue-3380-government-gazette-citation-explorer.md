# Government Gazette Search, Citation and Amendment History Explorer

Issue: #3380

## Objective

Provide a structured, official-source-backed civic module, evidence checklist, and escalation guide for **Government Gazette Search, Citation and Amendment History Explorer**.

## Authority & Escalation Matrix

| Level | Authority / Body | Role |
|---|---|---|
| Local / Field | Ward / Block / Nodal Field Office | Initial notice display, site verification, intake acknowledgement, and frontline support. |
| District | District Collector / Competent Authority | Formal review, inter-department coordination, SLA enforcement, and official records. |
| State | State Line Department / Appellate Authority | State circulars, statutory appeals, budget disclosures, and escalation oversight. |
| National | e-Gazette of India | National policy guidance, statutory standards, and canonical portal reference. |

## Structured Preparation Checklists

### Official rule & jurisdiction verification

- [ ] Verify the official notice number, issuing department, jurisdiction, and effective/deadline dates.
- [ ] Check whether the matter falls under municipal, district, state, or central authority.
- [ ] Distinguish official statutory requirements from general informational guidance.

### Evidence & documentation packet

- [ ] Record date, location (general only), reference IDs, and objective factual observations.
- [ ] Keep copies of acknowledgements, receipts, inspection memos, and published circulars.
- [ ] Exclude sensitive personal identifiers (Aadhaar, passwords, OTPs, bank account numbers).

### Escalation & follow-up readiness

- [ ] Track response timelines against published service standards or statutory windows.
- [ ] Escalate in order through the authority matrix and save every reference number.
- [ ] Cross-check status updates directly on the linked official portals.

## Source & Jurisdiction Metadata

- Primary official source: e-Gazette of India (https://egazette.gov.in/)
- Secondary official source: India Code Portal (https://www.indiacode.nic.in/)
- Last verified: 2026-12-25
- Supported freshness statuses: `active`, `stale`, `conflicting`, `expired`, `unverified`

## Privacy & Accessibility

All interactive form inputs in `src/data/international-support/issue-3380-government-gazette-citation-explorer.js` remain in the current browser session only. Do not enter Aadhaar, passport numbers, bank account numbers, passwords, OTPs, or sensitive medical/identity records. Maintain full keyboard navigation, screen-reader status announcements, high contrast, and responsive layouts.

## Automated Testing

Verified via Vitest in `src/data/international-support/issue-3380-government-gazette-citation-explorer.test.jsx`.
