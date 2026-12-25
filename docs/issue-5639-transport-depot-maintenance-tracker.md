# Public District Public Transport Depot Asset Maintenance and Passenger Impact Tracker (`#5639`)

## Overview
- **Issue**: `#5639` — `[NSOC26][level3][feature] Public District Public Transport Depot Asset Maintenance and Passenger Impact Tracker`
- **Route**: `/learn/transport-depot-maintenance-tracker` (auto-discovered via [`src/learn/routes/transport-depot-maintenance-tracker.js`](../src/learn/routes/transport-depot-maintenance-tracker.js); zero edits to `src/App.jsx`, `Navbar.jsx`, `Services.jsx`, or locale files)
- **Feature Module**: [`src/features/transportDepotMaintenanceTracker/`](../src/features/transportDepotMaintenanceTracker/)
- **Schema Version**: `1.0.0` (supports forward migration from `0.9.0`)

## Out-of-Scope & Non-Certification Guarantees
- Provides **no** official accreditation, compliance certification, legal decision, or automatic government transaction.
- Fabricates **no** live vehicle location, ETA, arrival countdown, or real-time operational status.
- **Planned work ≠ Active work**: `workNoticeStage`, `serviceDiversionStage`, and `passengerInfoStage` are tracked separately so a scheduled maintenance notice never implies active closure or diversion.
- Every service or passenger impact must link at least one dated official notice. Unreachable or withdrawn bulletins are explicitly marked `unavailable`.

## Versioned Schemas (`schemas.js`, v1.0.0)
All six entity types share `schemaVersion`, explicit `dataLayer` (`official`, `derived`, or `public_submission`), and structured `provenance` (`sourceName`, `sourceUrl`, `publishedAt`, `retrievedAt`, `reviewedAt`, `documentVersion`, `retrievalStatus`, `supersededBy`):

| Entity | Purpose |
| --- | --- |
| `authority` | State or municipal public transport corporation with HTTPS `.gov.in`/`.nic.in` portal and grievance URL |
| `service` | Public transport operation or passenger amenity category and escalation office |
| `project` | Depot maintenance item linking `depotAssetInventory`, `maintenanceContract`, distinct `workNoticeStage` / `serviceDiversionStage` / `passengerInfoStage`, `affectedRoutes`, `impactTypes`, `linkedNoticeIds`, `logicalSeriesId`, and `archivedHistory` |
| `location` | Public depot facility name, depot code, district, state, and public address (zero staff or passenger PII) |
| `document` | Dated official asset inventories, maintenance contracts, work notices, service diversion notices, passenger info updates, corrigenda, and withdrawal notices |
| `status` | Derived status synthesis referencing official `documentIds` and `availabilityBasis` (`dataLayer: 'derived'`, `isOfficialFinding: false`) |

### Schema Evolution
- `migrateRecordToCurrentVersion()` upgrades legacy `0.9.0` records to `1.0.0`, wrapping flat provenance fields into `provenance`, normalizing `layer` → `dataLayer`, splitting collapsed `stage`/`phase` without inferring active diversions from planned work, and stamping `migratedFromVersion: '0.9.0'`.
- `diffRecordVersions()` computes deterministic field-level diffs (including nested `provenance.*`) between archived and current revisions.

## Data Layer Separation
1. **`official`**: Government disclosures citing HTTPS `.gov.in` / `.nic.in` portals with publication date, retrieval timestamp, review date, and semantic document version.
2. **`derived`**: Cross-source conflict detections, source-health checks, chronological timelines, version diffs, factual KPI counts, and traceability audits (`isOfficialFinding: false`).
3. **`public_submission`**: Sanitized public correction requests queued for role-based editorial review (`isOfficialFinding: false`, `verifiedFinding: false`); never mutates official records directly.

## Validated Ingestion, Deduplication & Source Health (`ingestion.js`)
- Validates required fields across all 6 entities, ISO-8601 dates/timestamps, timestamp ordering (`retrievedAt >= publishedAt`), semantic version strings, HTTPS `.gov.in`/`.nic.in` URLs for `official` records, service-impact notice traceability, forbidden PII keys, and forbidden out-of-scope / fabricated-live-status keys.
- Deduplicates exact duplicates via `computeRecordDedupeKey()` and deterministic FNV-1a `computeContentFingerprint()`.
- Preserves superseded active revisions inside `archivedHistory` (`retrievalStatus: 'archived'`, `supersededBy`) when a higher semantic version arrives for the same `logicalSeriesId`; rejects mutated payloads reusing an existing version string.
- Priority-ordered source-health checks:
  - `missing_provenance` → missing/invalid required URL, dates, or semantic version
  - `conflicting` → active official notices disagree on `reportedWorkPhase`, `reportedDiversionStatus`, or `reportedAffectedRoutes` (flagged side-by-side without auto-resolution)
  - `unavailable` → official link unavailable or withdrawn; prior snapshot metadata preserved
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
- **Privacy redaction**: `redactSensitiveText()` automatically masks emails, Aadhaar numbers, PANs, IFSC codes, Indian phone numbers, bearer/API tokens, long numeric IDs, labeled identities (`Passenger:`, `Driver:`, `Conductor:`, `Complainant:`, etc.), and honorific-prefixed names.
- **Export safety**: JSON exports exclude unverified public submissions by default and recursively strip forbidden PII/live-status/certification keys; CSV exports neutralize formula-injection prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`).

## Update Frequency
- **Depot Asset Inventories**: Monthly reconciliation against public depot asset registers.
- **Maintenance Contracts & Work Orders**: Bi-weekly check on state e-procurement / corporation portals.
- **Active Work & Service Diversion Notices**: Within 24–48 hours of official dated publication (no live GPS feed).
- **Passenger Info & Accessibility Updates**: Event-driven within 2 working days of notice issue.
- **Source-Health & Link Integrity Audit**: Weekly HTTPS, provenance, and stale-threshold (`>180` days) check.
- **Public Correction Queue Triage**: Target 7 working days for submissions citing public notices.

## Source Limitations
- Records in the preview catalog illustrate the versioned public-record schema referencing authentic `.gov.in` / `.nic.in` portal namespaces; always confirm live service changes directly on the issuing transport authority portal.
- No live vehicle location, ETA, or real-time operational status is fabricated or displayed.
- Engineering divisions and traffic operations cells may publish notices asynchronously; conflicting disclosures remain visibly flagged side-by-side without automatic resolution.
- Unavailable or withdrawn documents indicate the official link is not currently accessible here — not that maintenance or disruption has ended.
- Browser sandbox actions persist locally in `localStorage` (with automatic in-memory fallback) and are not transmitted remotely.

## Maintenance Ownership
- **Primary Maintainers**: Civic-Help-Setu Transit Infrastructure Disclosure Working Group
- **Editorial Review Role**: Designated Public Record Editorial Reviewer
- **Schema Steward**: Civic Data Schema Working Group
- **Escalation Channel**: Repository Issue Tracker (label: `transport-depot-maintenance-tracker`) citing public record IDs only
- **Audit Cadence**: Quarterly schema-version, privacy-redaction, and access-boundary review

## Verification
```bash
npx vitest run src/features/transportDepotMaintenanceTracker/
npx vitest run src/learn/LearnRoutes.test.jsx
npx eslint src/features/transportDepotMaintenanceTracker/ src/learn/routes/transport-depot-maintenance-tracker.js
npx eslint -c eslint.security.config.js --max-warnings 0 src/features/transportDepotMaintenanceTracker/ src/learn/routes/transport-depot-maintenance-tracker.js
npm run build
```
