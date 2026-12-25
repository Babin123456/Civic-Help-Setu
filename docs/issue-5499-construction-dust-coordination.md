# Municipal construction dust control and citizen evidence hub (#5499)

## Existing route and scope

Issue #5499 extends the existing `construction-dust-control-hub` learning route;
it does not add a duplicate page or reporting endpoint. People can make a local
privacy-safe observation, distinguish it from a measured reading or a
user-cited notice, identify possible municipal, pollution-control, and
construction-site authorities, and record acknowledgements, inspections,
reported actions, and repeat observations.

The hub is an organizer and referral aid. It does not measure pollution, verify
a user-cited notice, determine that a violation occurred, identify a responsible
party, or submit a complaint.

## Jurisdiction and source boundaries

Authority routes are suggestions based on the selected jurisdiction and issue
category. A national baseline or another agency role may be shown when local
coverage is incomplete; users must confirm the active complaint channel with
the authority. Authority cards show their source label, portal, and last checked
date. A missing publication date or response standard remains labelled
unavailable or for direct confirmation.

Advisory records keep authority, jurisdiction, source URL, publication date,
effective date, last checked date, review age, and withdrawal date. The
freshness evaluator labels a record active, aging, stale, revoked, or unknown;
it does not establish whether a specific site complied.

The Environment (Construction and Demolition) Waste Management Rules, 2025
were notified on 2 April 2025 and came into force on 1 April 2026. The previous
2016 rules are retained as an archived, superseded entry. Local advisories and
site-specific conditions still require direct confirmation.

## Observation and attribution model

- `citizen_observation` is an unverified visual or factual note.
- `measured_reading_reference` records a station/sensor reference and its
  declared source status; the hub does not validate calibration.
- `official_violation_notice` is kept as a backwards-compatible internal type,
  displayed as a **user-cited notice reference**. Its source is not independently
  verified by the hub.
- Named responsible parties are not accepted or saved. Accusatory descriptions
  are rejected in favor of neutral observations.

## Privacy and storage

Reports are anonymous and stored locally in browser storage. Locations use
ward/zone plus a public landmark or road corridor; home addresses, personal
contact fields, identity values, and raw image/EXIF data are stripped or
rejected. Redaction checks cover faces, home addresses, vehicle plates, and
identifiers. User-supplied notice URLs lose credentials, query parameters, and
fragments before they are stored. Optional evidence is represented by a
redaction-checked type/size rather than uploading the image. Summaries are
anonymized and explicitly label user-cited notice references as unverified.

## Tests and manual QA

Automated coverage includes multi-agency routing, stale and revoked advisories,
the 2016-to-2025 rule transition, duplicate reports, privacy-safe locations,
anonymized submissions, party-attribution rejection, and repeat incident
timelines.

Manual QA:

1. On mobile and desktop, use keyboard navigation to select a jurisdiction and
   issue category, save a text-only report, and inspect authority provenance.
2. Confirm an old advisory is labelled stale/revoked and the 2025 rules show
   publication date, effective date, authority, source, and last checked date.
3. Try to add a named party to report data and an accusatory description; both
   must be rejected. A notice reference remains labelled user-cited and
   unverified.
4. Add duplicate observations and a later repeat event; verify the duplicate
   prompt and timeline without merging them into a confirmed violation.
5. Enter home-address, contact, number-plate, or identity details in location,
   description, and evidence fields; confirm safe validation messages and no
   personal details in the anonymized summary.
6. Enable low-bandwidth mode and confirm the file picker is replaced with the
   text-only evidence path.

## Official source

- MoEFCC Gazette notification G.S.R. 219(E), *Environment (Construction and
  Demolition) Waste Management Rules, 2025* (notified 2 April 2025; effective
  1 April 2026):
  <https://www.moef.gov.in/uploads/pdf-uploads/pdf_68400a20010e08.34881498.pdf>
- CPCB-hosted *Construction and Demolition Waste Management Rules, 2016*
  (historical archive):
  <https://cpcb.nic.in/displaypdf.php?id=d2FzdGUvQyZEX3J1bGVzXzIwMTYucGRm>
