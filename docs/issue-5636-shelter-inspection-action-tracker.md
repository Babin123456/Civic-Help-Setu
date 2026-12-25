# Public Government Shelter Facility Disaster Preparedness Inspection & Action Plan Tracker (`#5636`)

## Overview
- **Issue**: `#5636` — `[NSOC26][level3][feature] Public Government Shelter Facility Disaster Preparedness Inspection and Action Plan Tracker`
- **Route**: `/learn/shelter-inspection-tracker` (auto-discovered via [`src/learn/routes/shelter-inspection-tracker.js`](../src/learn/routes/shelter-inspection-tracker.js); zero edits to `src/App.jsx`, `Navbar.jsx`, `Services.jsx`, or locale files)
- **Feature Module**: [`src/features/shelterInspectionTracker/`](../src/features/shelterInspectionTracker/)
- **Schema Version**: `1.0.0` (supports forward migration from `0.9.0`)

## Out-of-Scope & Non-Certification Guarantees
- This tool provides **no** official certification of facility readiness, **no** legal entitlement decision, and **no** automatic government transaction.
- **Recommendations ≠ Agency Self-Reports ≠ Verified Closure**: `recommendationState` and `verificationState` are stored, validated, and displayed separately. An action cannot transition to `verified_closed` without at least one linked `followUpDocumentId` and a valid `verifiedClosedAt` timestamp.
- Missing, stale, withdrawn, and conflicting official disclosures are explicitly surfaced and never silently inferred or auto-resolved.

## Normalized Data Models (`models.js`, v1.0.0)
Every entity includes `schemaVersion`, explicit `dataOrigin` (`official`, `derived`, or `community_submitted`), `revisionHistory`, and structured `provenance` (`sourceName`, `sourceUrl`, `publishedAt`, `retrievedAt`, `lastVerifiedAt`, `documentVersion`, `retrievalStatus`, `supersededBy`, `checksum`):

| Entity Kind | Purpose |
| --- | --- |
| `authority` | State/district disaster management authorities, public works, fire services, and relief offices with `.gov.in` / `.nic.in` portals |
| `location` | State, district, sub-district/block, ward/GP, administrative code, and official `geographicBasisDocumentId` citation (no household/occupant locations) |
| `reportingPeriod` | Seasonal/annual preparedness cycle (`pre_monsoon`, `monsoon`, `post_monsoon`, `heatwave`, `winter`, `annual`) with valid ISO start/end dates |
| `asset` | Public shelter facility or programme linked to managing authority, location, jurisdiction code, and static design capacity range (never live occupancy) |
| `document` | Inspection records, corrective action plans, follow-up verification memos, agency completion reports, structural audit summaries, corrigenda, withdrawal notices, and jurisdiction orders with FIPS 180-4 SHA-256 checksums |
| `actionPlan` | Recommended corrective action linking facility, inspection document, responsible authority, reporting period, target date, follow-up documents, and separate `recommendationState` / `verificationState` |
| `statusSummary` | Derived factual summary node (`isOfficialFinding: false`) |

### Checksums, Version History & Schema Migration
- **SHA-256 Checksums**: `computeSha256Checksum()` computes deterministic FIPS 180-4 SHA-256 (`sha256:<64 hex>`) synchronously in Node, SSR, jsdom, and browsers. `checkDocumentChecksum()` flags `verified`, `mismatch`, `invalid_format`, `missing`, or `unverified_bytes`.
- **Version History**: `ingestRecordBatch()` retains superseded revisions inside `revisionHistory` (`retrievalStatus: 'archived'`, `supersededBy`) and computes nested diffs with `computeRevisionDiff()`. Mutated payloads reusing an existing `documentVersion` are rejected.
- **Migration**: `migrateLegacyRecord()` upgrades legacy `0.9.0` records to `1.0.0`, mapping collapsed statuses like `"closed"` to `recommendationState: 'agency_reported_complete'` and `verificationState: 'unverified'` so verified closure is never inferred.

## Data Origin Separation
1. **`official`**: Government portal disclosures (HTTPS `.gov.in` / `.nic.in`) with publication/retrieval/verification timestamps, semver version, and checksum metadata.
2. **`derived`**: Conflict alerts, source-health classifications, action staleness flags, jurisdiction checks, timelines, diffs, and factual counts (`isOfficialFinding: false`).
3. **`community_submitted`**: Sanitized correction submissions and sensitive-disclosure reports queued for editorial review (`isOfficialFinding: false`, `verifiedFinding: false`); never mutates official records directly.

## Ingestion Validation, Duplicate Detection & Source Health (`ingestion.js`)
- Validates required fields across all entity kinds, ISO-8601 dates and chronological ordering (`retrievedAt >= publishedAt`, `lastVerifiedAt >= publishedAt`, `endDate >= startDate`), semver format, HTTPS `.gov.in`/`.nic.in` URLs for `official` records, and SHA-256 checksum integrity.
- Rejects layer spoofing (`dataOrigin` vs `isOfficialFinding`), forbidden PII keys, and forbidden certification/ranking/entitlement keys.
- Blocks premature closure (`verified_closed` requires `followUpDocumentIds.length > 0` and valid `verifiedClosedAt`).
- Deduplicates exact duplicates via `buildDedupeKey()` + FNV-1a `computeFingerprint()`; archives superseded versions under `revisionHistory`.
- Priority-ordered **source health**: `checksum_mismatch` → `missing_provenance` → `conflicting` → `unavailable` → `stale` (>180d) → `due_soon` (121–180d or future anomaly) → `healthy` (≤120d).
- **Action staleness flags**: `conflicting_disclosure`, `reopened`, `source_unavailable`, `agency_claim_unverified`, `overdue_unverified`, `stale_action` (>90d without verification update), `missing_follow_up`, `verified_closed`, `on_track`.

## Privacy, Security & Data Retention (`governance.js`)
### Privacy Safeguards
- No evacuee, resident, occupant, beneficiary, complainant, or vulnerable-individual names, medical/disability details, household addresses, Aadhaar, PAN, IFSC, phone numbers, or emails are permitted.
- `redactSensitiveContent()` automatically masks Aadhaar numbers, PANs, IFSC codes, emails, Indian phone numbers, API tokens, labeled personal/medical references, and honorific-prefixed names.
- Submissions triggering sensitive patterns or tagged `sensitive_disclosure` are automatically placed in `redacted_hold`.

### Security Controls
- Least-privilege client-side RBAC preview (`public_viewer`, `contributor`, `reviewer`, `editor`, `maintainer`); unknown roles fail closed to `public_viewer`.
- **Production requirement**: Enforce authorization using server-verified identity claims and signed server-side audit logs. The UI role selector is strictly a preview.
- JSON exports strip forbidden PII/certification keys recursively and exclude unverified community submissions unless an `editor`/`maintainer` explicitly opts in.
- CSV exports neutralize formula-injection prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`).
- Zero `dangerouslySetInnerHTML`, `innerHTML`, `eval`, or `javascript:` URLs; external links enforce HTTPS and `rel="noopener noreferrer"`.

### Data Retention Policy
- **Published official metadata & archived revisions**: Retained indefinitely for historical auditability with `retrievalStatus: 'archived'` and `supersededBy` links.
- **Withdrawn official documents**: Metadata and withdrawal notice retained permanently; no operational readiness claims are inferred.
- **Community correction submissions**: Retained during active triage; sensitive text is redacted before storage. Resolved unverified items follow a 12-month archival/pruning cycle in production.
- **Editorial audit trail**: Append-only role/timestamp/status-transition log with zero reviewer personal identifiers (minimum 24-month retention in production).
- **Browser sandbox state**: Stored locally under `chs_shelter_inspection_tracker_v1` (with automatic in-memory fallback) and resettable at any time; nothing is transmitted remotely.

## Correction Workflow & Editorial Review
1. **Submit**: Any viewer submits a target record/action ID, category, summary, optional details, and optional HTTPS evidence URL.
2. **Automatic sanitization**: `createCorrectionReport()` redacts sensitive content and routes sensitive reports to `redacted_hold`.
3. **Editorial triage (`reviewer`+)**: Transition reports across `submitted`, `under_review`, `needs_evidence`, `verified_for_update`, `redacted_hold`, or `rejected`, and record contradiction dispositions (`pending_triage`, `under_review`, `dual_source_preserved`, `corrigendum_requested`, `escalated_to_authority`).
4. **Update (`editor`+)**: Verified updates enter via `ingestRecordBatch()` with incremented `documentVersion`, official HTTPS URL, and SHA-256 checksum so prior revisions stay preserved in `revisionHistory`.

## Maintainer Ownership & Update Cadence
- **Primary Maintainers**: Civic-Help-Setu Disaster Preparedness Working Group
- **Editorial Review Role**: Designated Shelter Disclosure Reviewer
- **Schema Steward**: Civic Data Schema Working Group
- **Escalation Channel**: Repository Issue Tracker (reference public record IDs only — never personal data)
- **Cadence**: Pre-monsoon and post-monsoon inspection reconciliation (bi-annual minimum), weekly source-link/checksum check, 7-working-day triage target for correction submissions, and quarterly schema/privacy audit.

## Verification Commands
```bash
npx vitest run src/features/shelterInspectionTracker/
npx vitest run src/learn/LearnRoutes.test.jsx
npx eslint src/features/shelterInspectionTracker/ src/learn/routes/shelter-inspection-tracker.js
npx eslint -c eslint.security.config.js --max-warnings 0 src/features/shelterInspectionTracker/ src/learn/routes/shelter-inspection-tracker.js
npm run build
```
