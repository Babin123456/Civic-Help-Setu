# Public District Water Supply Capital Works and Household Service Connection Impact Explorer (`#5637`)

## Overview
- **Issue**: `#5637` — `[NSOC26][level3][feature] Public District Water Supply Capital Works and Household Service Connection Impact Explorer`
- **Route**: `/learn/water-supply-capital-works-explorer` (auto-discovered via [`src/learn/routes/water-supply-capital-works-explorer.js`](../src/learn/routes/water-supply-capital-works-explorer.js); zero edits to `src/App.jsx`, `Navbar.jsx`, `Services.jsx`, or locale files)
- **Feature Module**: [`src/features/waterSupplyCapitalWorksExplorer/`](../src/features/waterSupplyCapitalWorksExplorer/)
- **Schema Version**: `1.0.0` (supports forward migration from `0.9.0`)

## Out-of-Scope & Non-Certification Guarantees
- Provides **no** official accreditation, compliance certification, legal decision, or automatic government transaction.
- **Physical Completion ≠ Commissioning ≠ Household Connection Phase ≠ Ward Service Availability**: every stage is stored and displayed distinctly so a completion certificate never implies household tap access.
- Every ward/geographic claim cites an official record (`geographicBasisDocumentId` and HTTPS `.gov.in` / `.nic.in` source URL).
- Missing or unreachable service data is explicitly marked `unavailable` / `null` and is never inferred.

## Versioned Schemas (`schemas.js`, v1.0.0)
All six entity types share `schemaVersion`, explicit `dataLayer` (`official`, `derived`, or `public_submission`), and structured `provenance` (`sourceName`, `sourceUrl`, `publishedAt`, `retrievedAt`, `reviewedAt`, `documentVersion`, `retrievalStatus`, `supersededBy`):

| Entity | Purpose |
| --- | --- |
| `authority` | Municipal corporation, statutory water board, or state PHED department with HTTPS `.gov.in`/`.nic.in` portal and grievance channel URL |
| `service` | Public water-supply category (network expansion, household tap programme, treatment/storage, ward schedule disclosure) and escalation office |
| `project` | Capital-works graph node keeping `sanctionStage`, `completionStage`, `commissioningStage`, `connectionStage`, and `wardServiceStage` strictly distinct, plus `logicalSeriesId` and `archivedHistory` |
| `location` | Ward/zone geographic claim requiring official `geographicBasisDocumentId` and HTTPS government URL (zero household/plot PII) |
| `document` | Sanction orders, contract awards, completion certificates, commissioning notices, household connection programmes, ward service updates, corrigenda, and withdrawal notices |
| `status` | Derived linkage summary referencing supporting official `supportingDocumentIds` and `availabilityBasis` (`isOfficialFinding: false`) |

### Schema Version Evolution
- `migrateRecordToCurrentVersion()` upgrades legacy `0.9.0` records to `1.0.0`, splitting collapsed `stage` into distinct sanction/completion/commissioning/connection/ward-service stages (never inferring commissioning, connections, or ward supply from physical completion), wrapping flat provenance fields into `provenance`, normalizing `layer` → `dataLayer`, and stamping `migratedFromVersion: '0.9.0'`.
- `diffRecordVersions()` computes deterministic field-level diffs (including nested `provenance.*`) between archived and active snapshots.

## Data Layer Separation
1. **`official`**: Government disclosures citing HTTPS `.gov.in` / `.nic.in` portals with publication date, retrieval timestamp, review date, and semantic document version.
2. **`derived`**: Conflict alerts, source-health classifications, stage-gap notes, timelines, version diffs, factual KPI counts, and traceability audits (`isOfficialFinding: false`).
3. **`public_submission`**: Sanitized public correction requests queued for role-based editorial review (`isOfficialFinding: false`, `verifiedFinding: false`); never mutates official records directly.

## Validated Ingestion, Deduplication & Source Health (`ingestion.js`)
- Validates required fields across all 6 entity types, ISO-8601 dates/timestamps, timestamp ordering (`retrievedAt >= publishedAt`), semantic version strings, HTTPS `.gov.in`/`.nic.in` URLs for `official` records, geographic citations on `location` records, forbidden PII keys, and forbidden out-of-scope accreditation/certification/legal-decision/rating keys.
- Prevents layer spoofing (`official` cannot set `isOfficialFinding: false`; `derived`/`public_submission` cannot claim `isOfficialFinding: true`).
- Deduplicates exact duplicates using `computeRecordDedupeKey()` and deterministic FNV-1a `computeContentFingerprint()`.
- Preserves prior active revisions inside `archivedHistory` (`retrievalStatus: 'archived'`, `supersededBy`) when a newer document version arrives for the same `logicalSeriesId`; rejects mutated payloads reusing an existing version string.
- Priority-ordered source-health checks:
  - `missing_provenance` → missing/invalid required URL, dates, or semantic version
  - `conflicting` → active official documents disagree on completion, commissioning, connection stage, ward service status, connected households, or supply hours/day (displayed side-by-side without auto-resolution)
  - `unavailable` → official notice unavailable or withdrawn; prior metadata retained without inference
  - `stale` → last reviewed more than 180 days ago
  - `review_due_soon` → last reviewed 121–180 days ago (or future date anomaly)
  - `healthy` → verified within the 120-day review window

## Role-Based Editorial Review & Privacy Safeguards (`privacy.js`)
- Least-privilege role matrix (unknown roles fail closed to `public_viewer`):
  - `public_viewer`: Read public records, compare versions, export official/derived references, submit sanitized correction requests.
  - `contributor`: Above + view correction queue.
  - `reviewer`: Above + triage (`under_review`, `needs_evidence`, `rejected`), verify (`verified_for_draft`), and view editorial audit log.
  - `editor`: Above + `run_ingestion_batch`, `supersede_version`, and opt-in export of unverified public submissions.
  - `maintainer`: Full permissions including `archive_record`.
- **Production note**: The UI role selector is strictly a client-side permission-boundary preview. Production deployments must enforce authorization using server-verified identity claims.
- **Household & consumer privacy**: `redactSensitiveText()` automatically masks emails, Aadhaar numbers, PANs, IFSC codes, Indian phone numbers, consumer/meter/account IDs, labeled personal identities (`Owner:`, `Resident:`, `Household:`, `Consumer:`, etc.), honorific-prefixed names, tokens, and long numeric IDs.
- **Export safety**: JSON exports exclude unverified public submissions by default and recursively strip forbidden PII/out-of-scope keys; CSV exports neutralize formula-injection prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`).

## Update Frequency
- **Sanction Orders & Contract Awards**: Bi-weekly reconciliation against municipal/PHED/water-board portals.
- **Completion Certificates & Commissioning Notices**: Weekly check of published engineering notices.
- **Household Connection Programme Circulars**: Weekly during active phase windows.
- **Ward Service Updates & Corrigenda**: Event-driven within 5 working days of official publication.
- **Source-Health & Link Integrity Audit**: Weekly HTTPS availability, date-order, and provenance verification.
- **Public Correction Queue Triage**: Target 7 working days for submissions citing verifiable official notices.

## Source Limitations
- Sanction orders, completion certificates, commissioning notices, household connection circulars, and ward supply bulletins are frequently published by separate divisions on different cadences; one stage never establishes another.
- Illustrative catalog entries model the v1.0.0 public-record schema using authentic government portal references (`.gov.in` / `.nic.in`); always verify live project and service status directly on the linked official portals.
- Missing or unavailable documents mean no verified official record is linked here — not that a project, connection phase, or supply schedule does or does not exist.
- Conflicting official disclosures remain visibly flagged side-by-side without automatic resolution.
- Browser preview persists sandbox changes locally (`localStorage` with automatic in-memory fallback); nothing is transmitted remotely.

## Maintenance Ownership
- **Primary Maintainers**: Civic-Help-Setu Water Supply Disclosure Working Group
- **Editorial Review Role**: Designated Public Record Editorial Reviewer
- **Schema Steward**: Civic Data Schema Working Group
- **Escalation Channel**: Repository Issue Tracker (label: `water-supply-capital-works-explorer`) referencing public record IDs only
- **Audit Cadence**: Quarterly schema-version, privacy-redaction, geographic-citation, and access-boundary audit

## Verification
```bash
npx vitest run src/features/waterSupplyCapitalWorksExplorer/
npx vitest run src/learn/LearnRoutes.test.jsx
npx eslint src/features/waterSupplyCapitalWorksExplorer/ src/learn/routes/water-supply-capital-works-explorer.js
npx eslint -c eslint.security.config.js --max-warnings 0 src/features/waterSupplyCapitalWorksExplorer/ src/learn/routes/water-supply-capital-works-explorer.js
npm run build
```
