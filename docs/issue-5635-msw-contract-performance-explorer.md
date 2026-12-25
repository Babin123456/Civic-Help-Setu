# Public State Municipal Solid Waste Processing Contract Performance Disclosure Explorer

Issue: `#5635`  
Route: `/learn/msw-contract-performance-explorer` (auto-discovered via `src/learn/routes/msw-contract-performance-explorer.js`)  
Feature directory: `src/features/mswContractPerformanceExplorer/`

## Purpose & Out-of-Scope Boundaries

This explorer links municipal solid waste (MSW) processing contract service scopes, facilities,
reporting periods, monthly performance disclosures, inspection findings, corrective notices,
document version histories, and editorial reviews.

**Out of scope:** This module does **not** issue official certifications, legal entitlement
decisions, compliance verdicts (pass/fail, compliant/non-compliant, penalty owed), or automatic
government transactions. Every material record displays source provenance and `lastVerifiedDate`.

> **Illustrative Data Notice:** Regulatory links reference official MoHUA / SWM Rules 2016 / CPCB /
> SPCB / ULB portals. Sample contract codes, quantities, and inspection extracts in `dataset.js`
> are clearly labelled illustrative reference records used to demonstrate schema integrity,
> provenance tracking, missing/stale/conflicting states, and editorial review workflows.

## Architecture & Module Map

| File | Responsibility |
| --- | --- |
| `src/learn/routes/msw-contract-performance-explorer.js` | Zero-conflict auto-discovered Learn route definition |
| `src/features/mswContractPerformanceExplorer/models.js` | Normalized schemas, quantity/unit guards, verdict-key rejection, jurisdiction matching, freshness computation |
| `src/features/mswContractPerformanceExplorer/dataset.js` | Multi-state normalized illustrative dataset with genuine SHA-256 checksums, version history, and missing/stale/conflicting/sensitive cases |
| `src/features/mswContractPerformanceExplorer/ingestion.js` | Pure-JS FIPS 180-4 SHA-256, record/dataset validation, duplicate detection, versioned source updates, source-health monitoring, and neutral unit-preserving reconciliation |
| `src/features/mswContractPerformanceExplorer/governance.js` | PII redaction, editorial review state machine, correction request intake, community observation isolation, retention schedule, formula-safe CSV/JSON/text exports |
| `src/features/mswContractPerformanceExplorer/explorerEngine.js` | Search, multi-facet filtering, jurisdiction matching, comparison table rows, chronological timeline builder, and neutral KPI summaries |
| `src/features/mswContractPerformanceExplorer/storage.js` | SSR-safe browser `localStorage` persistence under `civicbridge_msw_contract_explorer_v1` |
| `src/features/mswContractPerformanceExplorer/MswContractPerformanceExplorer.jsx` | Accessible tabbed UI workspace |
| `src/features/mswContractPerformanceExplorer/explorer.css` | Responsive, high-contrast styles using app theme CSS custom properties |

## Normalized Data Models

- `authorities`: contracting ULBs and linked statutory regulator references (`portalUrl`, `regulatorUrl`, `lastVerifiedDate`, `provenance`).
- `locations`: normalized `stateCode`, `state`, `district`, `ulbCode`, `zone`, `wards[]`, and deterministic `jurisdictionKey` (`mh/pune/pmc/zone-4-east`).
- `assets`: waste processing facilities/programmes with `facilityType` and `designCapacity` quantity (`{ value, unit, metric, basis }`).
- `contracts`: linked authority/asset/location, masked operator reference, term dates, `reportingCadence`, and `serviceTargets[]` with explicit units and conflict tolerance.
- `documents`: `docType`, `provenance`, HTTPS `sourceUrl`, ISO `retrievedAt`, `lastVerifiedDate`, `version`, SHA-256 `checksum` (or documented `checksumUnavailableReason`), and immutable `versionHistory[]`.
- `reportingPeriods`: expected `YYYY-MM` period coverage with explicit `current` / `stale` / `missing` / `conflicting` / `unverified` states.
- `performanceDisclosures`, `inspectionFindings`, `correctiveNotices`: official records linked to contract, asset, reporting period, and source document.
- `communityObservations`: strictly separated `provenance: 'community'` records (`verifiedOfficial: false`), never merged into official totals or comparison deltas.
- `editorialReviews` & `correctionRequests`: auditable contradiction/sensitivity queue and correction intake workflow.

## Provenance & Verdict Separation

- **Official Record (`official`)**: Sourced from ULB/SPCB/statutory portals with HTTPS URL, retrieval timestamp, last-verified date, and checksum metadata.
- **Derived Comparison (`derived`)**: Arithmetic difference computed strictly between matching-unit official values (unit mismatches suppress the delta explicitly).
- **Community-Submitted (`community`)**: Local resident observations kept isolated in the Community Submissions tab and JSON `communitySubmissions` block.
- **No Unsupported Verdicts**: `validateIngestionRecord` rejects forbidden keys (`verdict`, `complianceVerdict`, `isCompliant`, `passed`, `failed`, `certified`, `penaltyOwed`, `rating`, `grade`, `performanceScore`) and verdict phrasing.

## Ingestion, Duplicate Detection & Source Health

1. Validate candidate records with `validateIngestionRecord(entityType, record, context)`.
2. Check exact IDs, duplicate SHA-256 checksums, and canonical URL/period composite collisions with `detectDuplicates`.
3. Update existing official documents via `applySourceUpdate(existingDoc, incomingDoc)`:
   - Matching checksum refreshes `lastVerifiedDate` only.
   - Changed checksum appends a new version, marks the previous version `superseded: true`, preserves `previousChecksum`, and flags `updated_with_conflict` on URL changes or material metric deltas.
4. Monitor portal health with `assessSourceHealth(dataset, { referenceDate, staleAfterDays })`.

## Editorial Review & Correction Workflow

1. **Intake**: Contradictions (numeric variance exceeding target tolerance or source URL change) enter `contradiction_flagged`; PII-redacted submissions enter `held_sensitive`; citizen edits enter `pending_review`.
2. **State transitions**: Allowed transitions are enforced by `ALLOWED_EDITORIAL_TRANSITIONS` (`pending_review` -> `approved_public` / `held_sensitive` / `contradiction_flagged` / `withdrawn`; etc.) and recorded in an append-only `auditTrail`.
3. **Correction procedure**:
   - Contributor submits a factual correction referencing `entityId`, `field`, `reportingPeriodId`, proposed value/unit, and HTTPS official source URL (when citing an official notice).
   - PII scrubber redacts Aadhaar, PAN, phone, email, UPI, IFSC, and bank account patterns before display or storage.
   - Maintainer verifies against the primary official document, updates the source entry via `applySourceUpdate` (never overwriting prior checksums), and closes the editorial case with a neutral resolution note.

## Privacy, Security & Retention

- **Client-side only**: No backend writes, telemetry, or automatic government transmissions.
- **Storage key**: `civicbridge_msw_contract_explorer_v1` (stores only user-created community drafts, correction requests, and local review overrides; resettable from the Privacy tab).
- **Retention**:
  - Official contract & disclosure extracts: contract term + 5 years (historical audit).
  - Superseded source versions & SHA-256 checksums: immutable revision log.
  - Local community drafts & review overrides: until cleared by the user (90-day review recommended).
  - Raw sensitive identifiers: redacted on intake and never persisted.
- **Security controls**:
  - React escaped text rendering only (passes `eslint.security.config.js` with zero warnings).
  - HTTPS-only official source URLs.
  - Formula-injection-safe CSV escaping (`=`, `+`, `-`, `@`, `\t`, `\r` prefixed with `'`).

## Adding or Updating State Datasets

1. Add normalized `authority`, `location`, `asset`, `contract`, `documents` (wrapped with `sealDoc`), `reportingPeriods`, and `performanceDisclosures` entries in `dataset.js`.
2. Ensure every official link uses HTTPS and every quantity specifies a supported unit from `ALLOWED_UNITS`.
3. Run the verification suite below before opening a PR.

## Verification

```bash
npx vitest run src/features/mswContractPerformanceExplorer src/learn/LearnRoutes.test.jsx
npm run lint:security
npx eslint src/features/mswContractPerformanceExplorer src/learn/routes/msw-contract-performance-explorer.js
npm run build
```
