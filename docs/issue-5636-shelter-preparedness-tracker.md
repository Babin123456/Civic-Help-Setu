# Public Government Shelter Facility Disaster Preparedness Inspection & Action Plan Tracker (`#5636`)

## Overview
- **Issue**: `#5636` — `[NSOC26][level3][feature] Public Government Shelter Facility Disaster Preparedness Inspection and Action Plan Tracker`
- **Route**: `/learn/shelter-preparedness-tracker` (auto-discovered via [`src/learn/routes/shelter-preparedness-tracker.js`](../src/learn/routes/shelter-preparedness-tracker.js); zero edits to `src/App.jsx`, `Navbar.jsx`, `Services.jsx`, or shared locale files)
- **Feature Module**: [`src/features/shelterPreparednessTracker/`](../src/features/shelterPreparednessTracker/)
- **Schema Version**: `1.0.0` (supports forward migration from `0.9.0`)

## Out-of-Scope & Non-Certification Guarantees
- This tracker provides **no** official facility readiness certification, **no** legal entitlement decision, and **no** automatic government transaction.
- **Recommendations ≠ Agency Self-Reports ≠ Verified Closure**: `recommendationStatus` and `verificationStatus` are stored and rendered separately. An action item cannot transition to `verified_closed` without at least one linked `followUpDocumentId` and a valid `verifiedClosedAt` timestamp.
- Missing, unavailable, withdrawn, stale, and conflicting official disclosures are explicitly surfaced and never silently resolved or inferred.

## Normalized Data Models (`schemas.js`, v1.0.0)
Every entity stores `schemaVersion`, explicit `dataLayer` (`official`, `derived`, or `community_submitted`), and structured `provenance` (`sourceName`, `sourceUrl`, `publishedAt`, `retrievedAt`, `lastVerifiedAt`, `documentVersion`, `retrievalStatus`, `supersededBy`, `checksum`):

| Entity | Role |
| --- | --- |
| `authority` | State/district disaster management authorities, municipal corporations, public works, and fire safety agencies with `.gov.in` / `.nic.in` portal URLs |
| `location` | State, district, sub-district/block, ward/GP, administrative code, and official `geographicBasisDocumentId` citation (no household/occupant locations) |
| `reportingPeriod` | Seasonal or annual preparedness cycle (`pre_monsoon`, `monsoon`, `post_monsoon_cyclone`, `heatwave`, `winter`, `annual`) with valid ISO boundaries |
| `facility` | Shelter facility asset/programme linked to managing authority, location, reporting jurisdiction code, and optional non-live design capacity range |
| `document` | Inspection summaries, corrective action plans, follow-up verification memos, agency completion memos, corrigenda, and withdrawal notices with `sha256` checksums and `archivedHistory` |
| `actionItem` | Recommended corrective action linked to facility, inspection document, responsible authority, reporting period, target date, and follow-up documents, separating `recommendationStatus` from `verificationStatus` |
| `status` | Derived summary node (`isOfficialFinding: false`) |

### Checksums, Version History & Schema Migration
- **SHA-256 checksums**: `computeSha256Checksum()` implements deterministic FIPS 180-4 SHA-256 (`sha256:<64 hex>`) synchronously across Node, SSR, jsdom, and browsers. `verifyDocumentChecksum()` flags `verified`, `mismatch`, `invalid_format`, `missing`, or `recorded_unverified_bytes`.
- **Version history**: `ingestRecordBatch()` preserves superseded active revisions inside `archivedHistory` (`retrievalStatus: 'archived'`, `supersededBy`) and computes nested field-level diffs via `diffRecordVersions()`. Reusing an existing `documentVersion` with mutated payload is rejected.
- **Migration**: `migrateRecordToCurrentVersion()` upgrades `0.9.0` records to `1.0.0`, mapping legacy combined statuses like `"closed"` to `recommendationStatus: 'agency_reported_complete'` and `verificationStatus: 'unverified'` so verified closure is never inferred.

## Data Layer Separation
1. **`official`**: Government disclosures referencing HTTPS `.gov.in` / `.nic.in` portals with publication/retrieval/verification dates, semantic version, and checksum metadata.
2. **`derived`**: Conflict alerts, source-health classifications, action staleness flags, timelines, jurisdiction checks, version diffs, and factual KPI counts (`isOfficialFinding: false`).
3. **`community_submitted`**: Sanitized public correction submissions and sensitive-disclosure reports queued for editorial review (`isOfficialFinding: false`, `verifiedFinding: false`); never modifies official records directly.

## Ingestion Validation, Duplicate Detection & Source Health (`ingestion.js`)
- Validates schema fields, ISO-8601 dates/timestamps, chronological ordering (`retrievedAt >= publishedAt`, `lastVerifiedAt >= publishedAt`, `endsAt >= startsAt`), semantic version strings, and HTTPS `.gov.in`/`.nic.in` URLs for `official` records.
- Blocks layer spoofing, forbidden PII keys, and out-of-scope certification/readiness keys.
- Prevents premature closure (`verified_closed` requires `followUpDocumentIds` and `verifiedClosedAt`).
- Detects exact duplicates via `computeRecordDedupeKey()` and canonical SHA-256 content fingerprint.
- **Source-health classification** (reference window):
  - `checksum_mismatch` → declared SHA-256 checksum fails verification
  - `missing_provenance` → missing/invalid required URL, retrieval timestamp, or semver
  - `conflicting` → multiple active official documents disagree on status or target date (shown side-by-side without auto-resolution)
  - `unavailable` → source withdrawn or unavailable (metadata retained without inference)
  - `stale` → last verified more than 180 days ago
  - `review_due_soon` → last verified 121–180 days ago (or future-date anomaly)
  - `healthy` → verified within 120 days
- **Action staleness flags**:
  - `conflicting_follow_up`, `reopened`, `unavailable_source`, `agency_claim_unverified`, `overdue_unverified`, `stale_action_state` (>90 days without verification update), `missing_follow_up_doc`, `verified_closed_with_doc`, `on_track`.

## Privacy, Security & Data Retention
### Privacy Safeguards
- Do **not** store evacuee, resident, occupant, beneficiary, complainant, or vulnerable-individual names, medical/disability details, household addresses, Aadhaar, PAN, IFSC, phone numbers, or emails.
- `redactSensitiveText()` automatically masks Aadhaar numbers, PANs, IFSC codes, emails, Indian phone numbers, API tokens/keys, labeled personal identities (`Evacuee:`, `Resident:`, `Patient:`, etc.), honorific-prefixed names, medical notes, and long numeric IDs.
- Submissions containing detected sensitive patterns or tagged `sensitive_disclosure` are automatically placed in `redacted_hold` for editorial privacy review.

### Security Controls
- Least-privilege role matrix (`public_viewer`, `contributor`, `reviewer`, `editor`, `maintainer`); unknown roles fail closed to `public_viewer`.
- **Production requirement**: The UI role selector is strictly a client-side preview. Production deployments must enforce RBAC via server-verified identity claims and signed audit logs.
- JSON exports exclude unverified community submissions by default (opt-in restricted to `editor`/`maintainer`) and recursively strip forbidden PII/certification keys.
- CSV exports neutralize formula-injection prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`).
- Zero `dangerouslySetInnerHTML`, `innerHTML`, `eval`, or `javascript:` URLs; external links enforce `https:` and `rel="noopener noreferrer"`.

### Data Retention Policy
- **Published official metadata & archived versions**: Retained indefinitely for historical auditability, with superseded revisions marked `archived` and linked via `supersededBy`.
- **Withdrawn official documents**: Metadata and withdrawal notice retained permanently; inferred operational claims prohibited.
- **Community correction submissions**: Active triage queue retained until resolution; `redacted_hold` raw sensitive fragments are scrubbed prior to storage. Resolved unverified submissions should be archived/pruned on a 12-month review cycle in production.
- **Editorial audit log**: Append-only role/timestamp/status-transition history (minimum 24-month retention in production; zero personal identifiers of reviewers).
- **Browser sandbox state**: Stored locally in `localStorage` (`chs_shelter_preparedness_tracker_v1`, with automatic in-memory fallback) and resettable at any time. Nothing is transmitted remotely.

## Correction Workflow & Editorial Review
1. **Submit**: Any viewer submits a target record/action ID, category (`stale_action_status`, `conflicting_disclosure`, `broken_or_moved_url`, `missing_follow_up_document`, `jurisdiction_mismatch`, `checksum_mismatch`, `sensitive_disclosure`, `other_metadata_error`), summary, optional details, and optional HTTPS evidence URL.
2. **Automatic sanitization**: `createCorrectionSubmission()` redacts sensitive text and routes sensitive reports straight to `redacted_hold`.
3. **Triage (`reviewer`+)**: Reviewers transition items across `submitted`, `under_review`, `needs_evidence`, `verified_for_draft`, `redacted_hold`, or `rejected`, recording sanitized notes and an audit-log entry.
4. **Update (`editor`+)**: Verified updates enter via `ingestRecordBatch()` with an incremented `documentVersion`, valid official HTTPS URL, and SHA-256 checksum so previous versions remain preserved in `archivedHistory`.

## Maintainer Ownership & Update Cadence
- **Primary Maintainers**: Civic-Help-Setu Disaster Preparedness Working Group
- **Editorial Review Role**: Designated Shelter Record Editorial Reviewer
- **Schema Steward**: Civic Data Schema Working Group
- **Escalation**: Repository Issue Tracker (referencing public record IDs only — never personal data)
- **Cadence**: Pre-monsoon and post-monsoon inspection reconciliation (bi-annual minimum), weekly source-link/checksum check, 7-working-day target triage for correction submissions, and quarterly privacy/schema audit.

## Verification Commands
```bash
npx vitest run src/features/shelterPreparednessTracker/
npx vitest run src/learn/LearnRoutes.test.jsx
npx eslint src/features/shelterPreparednessTracker/ src/learn/routes/shelter-preparedness-tracker.js
npx eslint -c eslint.security.config.js --max-warnings 0 src/features/shelterPreparednessTracker/ src/learn/routes/shelter-preparedness-tracker.js
npm run build
```
