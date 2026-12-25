# Public District Government School Boundary Change Notice & Family Transition Planner

Issue: `#5634`  
Route: `/learn/school-boundary-transition-planner` (auto-discovered via `src/learn/routes/school-boundary-transition-planner.js`)  
Feature directory: `src/features/schoolBoundaryTransitionPlanner/`

## Purpose & Out-of-Scope Boundaries

This workspace helps families, School Management Committees (SMCs), and civic maintainers compare
official district school catchment orders, corrigenda, affected school lists, effective academic
years, transition timelines, source checksums, and District/Block Education Office (DEO/BEO/BSA)
enquiry contacts.

**Out of scope:** This module does **not** issue official certifications, legal entitlement
decisions, guaranteed seat assignments, or automatic government transactions. Any uncertain,
partial, conflicting, stale, missing, or street/house-address-level applicability is explicitly
referred to the competent education authority.

> **Illustrative Reference Data Notice:** Portal links point to real HTTPS government education
> portals (`education.maharashtra.gov.in`, `schooleducation.karnataka.gov.in`,
> `tnschools.gov.in`, `basiceducation.up.gov.in`). Sample order numbers, dates, and school mapping
> extracts in `dataset.js` are clearly labelled illustrative reference records demonstrating schema
> integrity, provenance tracking, missing/stale/conflicting states, and editorial review workflows.

## Architecture & Module Map

| File | Responsibility |
| --- | --- |
| `src/learn/routes/school-boundary-transition-planner.js` | Zero-conflict auto-discovered Learn route definition |
| `src/features/schoolBoundaryTransitionPlanner/models.js` | Normalized schemas, provenance/data-state constants, forbidden verdict/entitlement guards, freshness computation, and jurisdiction matching with authority referral |
| `src/features/schoolBoundaryTransitionPlanner/dataset.js` | Multi-state normalized illustrative dataset with genuine FIPS 180-4 SHA-256 checksums, version history, and explicit current/stale/missing/conflicting/sensitive cases |
| `src/features/schoolBoundaryTransitionPlanner/ingestion.js` | Pure-JS FIPS 180-4 SHA-256, record and dataset integrity validation, duplicate detection, immutable versioned source updates, and source-health monitoring |
| `src/features/schoolBoundaryTransitionPlanner/governance.js` | PII redaction, editorial review state machine with audit trail, correction intake workflow, isolated community observations, retention policy, and formula-safe CSV/JSON/text exports |
| `src/features/schoolBoundaryTransitionPlanner/plannerEngine.js` | Search, multi-facet filters, derived comparison rows, prior-vs-revised order diff, chronological timeline, family transition checklist, and neutral summary counts |
| `src/features/schoolBoundaryTransitionPlanner/storage.js` | SSR-safe browser `localStorage` persistence under `civicbridge_school_boundary_planner_v1` |
| `src/features/schoolBoundaryTransitionPlanner/SchoolBoundaryTransitionPlanner.jsx` | Accessible tabbed UI workspace with schematic boundary-order linkage SVG |
| `src/features/schoolBoundaryTransitionPlanner/planner.css` | Responsive, dark/light theme-aware styles using repository CSS custom properties |

## Normalized Data Models

- `authorities`: State/district/block/municipal education offices with HTTPS `portalUrl` and `lastVerifiedDate`.
- `locations`: Normalized `stateCode`, `state`, `district`, `block`, `ward`, `wardAliases[]`, `habitations[]`, `boundaryPrecision`, and deterministic `jurisdictionKey` (e.g., `mh/pune/haveli/ward-14-kharadi-east`).
- `assets`: Government schools (with `schoolStage`, `medium`, transport note) and feeder transport route programmes.
- `reportingPeriods`: Academic years (`YYYY-YY`) with `startDate`, `endDate`, and status (`historical`, `active`, `transition_window`, `upcoming`).
- `documents`: Official boundary orders, corrigenda, and circulars with HTTPS `sourceUrl`, ISO `retrievedAt`, `lastVerifiedDate`, `version`, SHA-256 `checksum` (or documented `checksumUnavailableReason`), and immutable `versionHistory[]`.
- `boundaryNotices`: Linked orders, prior baseline pointer (`priorNoticeId`), effective academic year, timeline events, conflict/missing flags, and transport advisories.
- `schoolMappings`: School-level changes (`retained`, `added`, `removed`, `reassigned`, `grade_band_changed`, `disputed`) linked to notice, school, and location.
- `enquiryContacts`: Official DEO/BEO/AEO/BSA enquiry desks with office hours, channel guidance, and masked phone notes.
- `communityObservations`: Strictly separated `provenance: 'community'` records (`verifiedOfficial: false`), never merged into official lists or diffs.
- `editorialReviews`: Contradiction, missing-annex, and sensitive-disclosure review items with append-only `auditTrail`.

## Provenance Separation & Missing/Stale/Conflicting States

- **Official (`official`)**: Linked to HTTPS government education portals with retrieval timestamp, last-verified date, and checksum metadata.
- **Derived (`derived`)**: Deterministic prior-vs-revised diffs and school change classifications computed from official records. Never overrides an official order.
- **Community (`community`)**: Local resident/parent notes kept strictly isolated (`verifiedOfficial: false`) in the Community & Editorial Review tab and JSON `communitySubmissions` export block.
- **Data States**: Every material record surfaces `current`, `stale` (>90 days since `lastVerifiedDate`), `missing` (absent annex/checksum/date), `conflicting` (overlapping orders or school-code disagreement), or `unverified`.

## Ingestion, Duplicate Detection & Source Health

1. Validate individual records with `validateIngestionRecord(entityType, record, context)` or the full dataset with `validateDatasetIntegrity(dataset)`.
2. Detect exact ID duplicates, SHA-256 checksum collisions, and canonical URL + order number + academic year collisions with `detectDuplicates(dataset)`.
3. Apply incoming official updates via `applySourceUpdate(existingDoc, incomingDoc)`:
   - Matching checksum refreshes `lastVerifiedDate` (and flags `updated_with_conflict` if the URL changed).
   - Changed checksum increments version, marks prior snapshots `superseded: true`, preserves `previousChecksum`, and flags `updated_with_conflict` on URL, effective academic year, or affected school-list changes.
4. Monitor document freshness and checksum coverage with `assessSourceHealth(dataset, { referenceDate, staleAfterDays })`.

## Editorial Review & Correction Workflow

1. **Flagging**: Conflicting orders enter `contradiction_flagged`; submissions with redacted personal/child identifiers enter `held_sensitive`; missing official annexes can be escalated to `referred_to_authority`.
2. **State Transitions**: Enforced via `ALLOWED_EDITORIAL_TRANSITIONS` in `governance.js`. Every transition appends a timestamped entry to `auditTrail`. `withdrawn` is terminal.
3. **Correction Workflow (Maintainers & Contributors)**:
   - Submit a correction referencing `targetEntityId`, `fieldName`, `proposedValue`, optional `effectiveAcademicYear`, and factual `rationale`.
   - Corrections citing `official_portal_update` **must** supply a valid HTTPS official URL.
   - The PII scrubber automatically redacts Aadhaar, PAN, phone, email, UPI, IFSC, bank account, and student ID (`PEN`/`APAAR`/`SRN`/`SAMAGRA`) patterns.
   - Maintainers verify against the primary official order, apply updates with `applySourceUpdate` (never overwriting prior checksums), and record the resolution in `auditTrail`.

## Privacy, Security & Retention

- **Client-side only**: No backend writes, analytics telemetry, or automatic government transmissions.
- **Storage key**: `civicbridge_school_boundary_planner_v1` (stores only user-created community drafts, correction requests, local review overrides, and checklist progress; clearable from the Privacy & Retention tab).
- **Retention**:
  - Official boundary order extracts: Effective academic year + 7 years.
  - Superseded document versions & SHA-256 checksums: Immutable revision log.
  - Local user drafts/checklist/overrides: Until cleared by user (90-day personal review recommended).
  - Raw personal or child identifiers: Redacted immediately on intake and never persisted.
- **Security controls**:
  - React escaped text rendering only (zero `dangerouslySetInnerHTML`, `innerHTML`, `eval`, or `document.write`).
  - HTTPS-only enforcement on official links.
  - Formula-injection-safe CSV escaping (`=`, `+`, `-`, `@`, `\t`, `\r` prefixed with `'`).
  - Forbidden entitlement/certification key and wording rejection during ingestion.

## Maintainer Guide: Adding a District / State Notice

1. Add the `authority`, `location` (using `buildJurisdictionKey`), `assets` (schools/programmes), `documents` (wrapped with `sealDocument`), `boundaryNotices`, `schoolMappings`, and `enquiryContacts` entries in `dataset.js`.
2. Verify that every official link uses HTTPS and every new document has either a genuine SHA-256 checksum or an explicit `checksumUnavailableReason`.
3. Run the verification suite below before opening a PR.

## Verification

```bash
npx vitest run src/features/schoolBoundaryTransitionPlanner src/learn/LearnRoutes.test.jsx
npm run lint:security
npx eslint src/features/schoolBoundaryTransitionPlanner src/learn/routes/school-boundary-transition-planner.js
npm run build
```
