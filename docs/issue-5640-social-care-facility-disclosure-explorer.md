# Public Government Social Care Facility Service Standard and Complaint Outcome Disclosure Explorer (`#5640`)

## Overview
- **Issue**: `#5640` — `[NSOC26][level3][feature] Public Government Social Care Facility Service Standard and Complaint Outcome Disclosure Explorer`
- **Route**: `/learn/social-care-facility-disclosure-explorer` (auto-discovered via [`src/learn/routes/social-care-facility-disclosure-explorer.js`](../src/learn/routes/social-care-facility-disclosure-explorer.js); zero edits to `src/App.jsx`, `Navbar.jsx`, `Services.jsx`, or locale files)
- **Feature Module**: [`src/features/socialCareFacilityExplorer/`](../src/features/socialCareFacilityExplorer/)
- **Schema Version**: `1.0.0` (supports forward migration from `0.9.0`)

## Out-of-Scope & Non-Certification Guarantees
- Provides **no** official accreditation, compliance certification, legal decision, or automatic government transaction.
- Assigns **no** unsupported facility rating, star grade, score, or comparative ranking.
- **Standard ≠ Inspection ≠ Complaint Process ≠ Corrective Action**: each stage is tracked separately so one published notice never implies another.
- Missing or unreachable documents are explicitly marked `unavailable` rather than inferred or fabricated.

## Versioned Schemas (`schemas.js`, v1.0.0)
All six required entity types share `schemaVersion`, explicit `dataLayer` (`official`, `derived`, or `public_submission`), and structured `provenance` (`sourceName`, `sourceUrl`, `publishedAt`, `retrievedAt`, `reviewedAt`, `documentVersion`, `retrievalStatus`, `supersededBy`):

| Entity | Purpose |
| --- | --- |
| `authority` | Government ministry, state department, or statutory commission with HTTPS `.gov.in`/`.nic.in` portal and grievance channel URL |
| `service` | Public social care category (senior care, child protection, women's shelter, disability rehabilitation) and escalation office |
| `project` | Standards-to-action facility disclosure keeping `standardStage`, `inspectionStage`, `complaintProcessStage`, and `actionStage` strictly distinct, plus `logicalSeriesId` and `archivedHistory` |
| `location` | Public facility name, code, district, state, and public address metadata (zero resident or complainant PII) |
| `document` | Service charters, inspection report summaries, complaint process procedures, corrective action updates, follow-up memos, corrigenda, and withdrawal notices |
| `status` | Derived linked status record referencing supporting official `documentIds` and `availabilityBasis` (`isOfficialFinding: false`) |

### Schema Version Evolution
- `migrateRecordToCurrentVersion()` upgrades legacy `0.9.0` records to `1.0.0`, splitting collapsed `stage` into distinct standards/inspection/complaint-process/action stages, wrapping flat provenance fields into `provenance`, normalizing `layer` → `dataLayer`, and stamping `migratedFromVersion: '0.9.0'`.
- `diffRecordVersions()` computes deterministic field-level diffs (including nested `provenance.*`) between archived and active revisions.

## Data Layer Separation
1. **`official`**: Government disclosures citing HTTPS `.gov.in` / `.nic.in` portals with publication date, retrieval timestamp, review date, and semantic document version.
2. **`derived`**: Cross-source conflict alerts, source-health classifications, chronological timelines, version diffs, factual KPI counts, and traceability audits (`isOfficialFinding: false`).
3. **`public_submission`**: Sanitized citizen correction requests queued for role-based editorial review (`isOfficialFinding: false`, `verifiedFinding: false`); never mutates official records directly.

## Validated Ingestion, Deduplication & Source Health (`ingestion.js`)
- Validates required fields across all 6 entity types, ISO-8601 dates/timestamps, timestamp ordering (`retrievedAt >= publishedAt`), semantic version strings, HTTPS `.gov.in`/`.nic.in` URLs for `official` records, forbidden PII keys, and forbidden unsupported-rating/certification/legal-decision keys.
- Deduplicates exact duplicates using `computeRecordDedupeKey()` and deterministic FNV-1a `computeContentFingerprint()`.
- Preserves prior active revisions inside `archivedHistory` (`retrievalStatus: 'archived'`, `supersededBy`) when a newer document version arrives for the same `logicalSeriesId`; rejects mutated payloads reusing an existing version string.
- Priority-ordered source-health checks:
  - `missing_provenance` → missing/invalid required URL, dates, or semantic version
  - `conflicting` → active official documents disagree on `reportedActionStage` or `reportedOpenComplaints` (flagged side-by-side without auto-resolution)
  - `unavailable` → official link unavailable or withdrawn; prior snapshot metadata retained
  - `stale` → last reviewed more than 180 days ago
  - `review_due_soon` → last reviewed 121–180 days ago (or future date anomaly)
  - `healthy` → verified within the 120-day review window

## Role-Based Editorial Review & Privacy Safeguards (`privacy.js`)
- Least-privilege role matrix (unknown roles fail closed to `public_viewer`):
  - `public_viewer`: Read public disclosures, compare versions, export official/derived references, submit sanitized correction requests.
  - `contributor`: Above + view correction queue.
  - `reviewer`: Above + triage (`under_review`, `needs_evidence`, `rejected`), verify (`verified_for_draft`), and view editorial audit log.
  - `editor`: Above + `run_ingestion_batch`, `supersede_version`, and opt-in export of unverified public submissions.
  - `maintainer`: Full permissions including `archive_record`.
- **Production note**: The UI role selector is strictly a client-side permission-boundary preview. Production deployments must enforce authorization using server-verified identity claims.
- **Complainant & resident privacy**: `redactSensitiveText()` automatically masks emails, Aadhaar numbers, PANs, IFSC codes, Indian phone numbers, tokens, long numeric IDs, labeled identities (`Complainant:`, `Resident:`, etc.), and honorific-prefixed names.
- **Export safety**: JSON exports exclude unverified public submissions by default and recursively strip forbidden PII/rating keys; CSV exports neutralize formula-injection prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`).

## Update Frequency
- **Service Charters & Amendments**: Bi-weekly reconciliation against central/state department portals.
- **Inspection Report Summaries**: Weekly check of statutory commission and department disclosures.
- **Complaint Process Guides**: Monthly review for escalation channel or helpline updates.
- **Authority-Issued Corrective Action Updates**: Event-driven within 5 working days of official publication.
- **Source-Health & Link Integrity Audit**: Weekly HTTPS availability, date-order, and provenance verification.
- **Public Correction Queue Triage**: Target 7 working days for submissions citing verifiable public notices.

## Source Limitations
- Service charters, inspection summaries, complaint procedures, and corrective action memos are often published by separate offices on different schedules; one stage never establishes another.
- Illustrative catalog entries demonstrate the versioned public-record schema using authentic government portal references (`.gov.in` / `.nic.in`); always verify live records directly on the linked official portals.
- Missing or unavailable documents mean no verified official record is linked here — not that a facility, complaint, or action does or does not exist.
- Conflicting official disclosures remain visibly flagged side-by-side without automatic resolution.
- Browser preview stores queued corrections and sandbox ingestions locally (`localStorage` with automatic in-memory fallback); nothing is transmitted remotely.

## Maintenance Ownership
- **Primary Maintainers**: Civic-Help-Setu Social Care Disclosure Working Group
- **Editorial Review Role**: Designated Public Record Editorial Reviewer
- **Schema Steward**: Civic Data Schema Working Group
- **Escalation Channel**: Repository Issue Tracker (label: `social-care-facility-explorer`) referencing public record IDs only
- **Audit Cadence**: Quarterly schema-version, privacy-redaction, and access-boundary audit

## Verification
```bash
npx vitest run src/features/socialCareFacilityExplorer/
npx vitest run src/learn/LearnRoutes.test.jsx
npx eslint src/features/socialCareFacilityExplorer/ src/learn/routes/social-care-facility-disclosure-explorer.js
npx eslint -c eslint.security.config.js --max-warnings 0 src/features/socialCareFacilityExplorer/ src/learn/routes/social-care-facility-disclosure-explorer.js
npm run build
```
