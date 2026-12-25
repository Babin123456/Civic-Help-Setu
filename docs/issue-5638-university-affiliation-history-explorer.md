# Public State Public University Affiliation Renewal and Course Approval History Explorer (`#5638`)

## Overview
- **Issue**: `#5638` — `[NSOC26][level3][feature] Public State Public University Affiliation Renewal and Course Approval History Explorer`
- **Route**: `/learn/university-affiliation-history-explorer` (auto-discovered via [`src/learn/routes/university-affiliation-history-explorer.js`](../src/learn/routes/university-affiliation-history-explorer.js); zero edits to `src/App.jsx`, `Navbar.jsx`, `Services.jsx`, or locale files)
- **Feature Module**: [`src/features/universityAffiliationExplorer/`](../src/features/universityAffiliationExplorer/)
- **Schema Version**: `1.0.0` (supports forward migration from `0.9.0`)

## Out-of-Scope & Non-Accreditation Guarantees
- Provides **no** official accreditation, compliance certification, legal decision, or automatic government transaction.
- Tracks **university affiliation**, **statutory regulator approval (where applicable)**, and **official correction notices** separately so one order never implies another.
- Retains historical prior-year affiliation orders inside `archivedHistory` so renewal amendments and prior approvals remain visible.
- Missing or unreachable official notices are explicitly marked `unavailable` rather than inferred or fabricated.

## Versioned Schemas (`schemas.js`, v1.0.0)
All six required entity types share `schemaVersion`, explicit `dataLayer` (`official`, `derived`, or `public_submission`), and structured `provenance` (`sourceName`, `sourceUrl`, `publishedAt`, `retrievedAt`, `reviewedAt`, `documentVersion`, `retrievalStatus`, `supersededBy`):

| Entity | Purpose |
| --- | --- |
| `authority` | State public universities and statutory regulators (e.g., PCI, AICTE, NCTE) with HTTPS official portal and verification URLs |
| `service` | Program affiliation and regulator approval category indicating whether a statutory regulator applies |
| `project` | Institution–course series keeping `affiliationStage`, `regulatorApprovalStage`, and `correctionNoticeStage` strictly distinct, with effective period, renewal due date, `logicalSeriesId`, and `archivedHistory` |
| `location` | Public college name, public institution code, district, state, and public address (zero student/faculty/submitter PII) |
| `document` | University affiliation orders, renewal notifications, regulator EoAs, intake amendments, corrigenda, withdrawal orders, and archived historical orders |
| `status` | Derived linked institution-course status record referencing supporting official `documentIds` and `availabilityBasis` (`isOfficialFinding: false`) |

### Schema Evolution
- `migrateRecordToCurrentVersion()` upgrades legacy `0.9.0` records to `1.0.0`, splitting collapsed `approvalStatus` into distinct `affiliationStage`, `regulatorApprovalStage`, and `correctionNoticeStage`, wrapping flat provenance fields into `provenance`, normalizing `layer` → `dataLayer`, and stamping `migratedFromVersion: '0.9.0'`.
- `diffRecordVersions()` computes deterministic field-level diffs (including nested `provenance.*`) between archived and active revisions.

## Data Layer Separation
1. **`official`**: Published orders citing HTTPS `.gov.in`, `.nic.in`, `.ac.in`, `.edu.in`, or verified public university / statutory regulator hosts (`aicte-india.org`, `annauniv.edu`) with publication date, retrieval timestamp, review date, and semantic document version.
2. **`derived`**: Cross-source conflict alerts, source-health checks, chronological timelines, version diffs, factual counts, and linked status summaries (`isOfficialFinding: false`).
3. **`public_submission`**: Sanitized citizen/student correction notices queued for role-based editorial review (`isOfficialFinding: false`, `verifiedFinding: false`); never mutates official records directly.

## Validated Ingestion, Deduplication & Source Health (`ingestion.js`)
- Validates required fields across all 6 entity types, calendar ISO-8601 dates/timestamps, ordering (`retrievedAt >= publishedAt`, `effectiveUntil >= effectiveFrom`), semantic versions, HTTPS official domains, forbidden PII keys, and forbidden accreditation/decision keys.
- Deduplicates exact duplicates via `computeRecordDedupeKey()` and deterministic FNV-1a `computeContentFingerprint()`.
- Preserves prior active revisions inside `archivedHistory` (`retrievalStatus: 'archived'`, `supersededBy`) when a newer semver revision arrives; rejects mutated payloads that reuse an existing version string.
- Priority-ordered source-health checks:
  - `missing_provenance` → missing/invalid official URL, dates, or semantic version
  - `conflicting` → active official orders disagree on affiliation stage, regulator stage, or reported seat intake (shown side-by-side without auto-resolution)
  - `unavailable` → official order link unavailable or withdrawn; prior snapshot retained
  - `stale` → last reviewed more than 180 days ago OR effective period expired without a newer renewal order
  - `review_due_soon` → last reviewed 121–180 days ago (or future review date anomaly)
  - `healthy` → verified within the 120-day review window with active official links

## Role-Based Editorial Review & Privacy Safeguards (`privacy.js`)
- Least-privilege role matrix (unknown roles fail closed to `public_viewer`):
  - `public_viewer`: Read public disclosures, compare versions, export official/derived references, submit sanitized correction requests.
  - `contributor`: Above + view correction queue.
  - `reviewer`: Above + triage (`under_review`, `needs_evidence`, `rejected`), verify (`verified_for_draft`), and view editorial audit log.
  - `editor`: Above + `run_ingestion_batch`, `supersede_version`, and opt-in export of unverified public submissions.
  - `maintainer`: Full permissions including `archive_record`.
- **Production note**: The UI role selector is strictly a client-side permission-boundary preview. Production deployments must enforce authorization with server-verified identity claims.
- **Privacy redaction**: `redactSensitiveText()` automatically masks emails, Aadhaar, PAN, IFSC, Indian phone numbers, tokens, student roll/PRN/enrollment IDs, long numeric IDs, labeled identities, and honorific-prefixed names.
- **Export safety**: JSON exports exclude unverified public submissions by default and recursively strip forbidden PII/accreditation keys; CSV exports neutralize spreadsheet formula-injection prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`).

## Update Frequency
- **Annual University Affiliation Renewals**: Weekly check during peak affiliation cycles (May–September) and monthly off-cycle.
- **Statutory Regulator Approvals / EoAs**: Bi-weekly reconciliation against published regulator portals (PCI, AICTE, NCTE, etc.).
- **Official Corrigenda & Withdrawal Orders**: Event-driven within 5 working days of official publication.
- **Source-Health & Link Availability Audit**: Weekly automated + editorial check.
- **Public Correction Queue Triage**: Target 7 working days for submissions citing verifiable public notices.

## Source Limitations
- State universities and statutory regulators publish orders on independent portals and timelines; one record never establishes another.
- Illustrative catalog entries demonstrate the versioned public-record schema using authentic public university and regulator portal domains; always verify live status directly on the official portal.
- Missing or unavailable records indicate retrieval or linkage gaps, not institutional closure or loss of recognition.
- Conflicting official orders remain visibly flagged side-by-side without automatic resolution.
- Browser preview stores queued corrections and sandbox ingestions locally (`localStorage` with automatic in-memory fallback); no data is transmitted remotely.

## Maintenance Ownership
- **Primary Maintainers**: Civic-Help-Setu Higher Education Records Working Group
- **Editorial Review Role**: Designated Public Record Editorial Reviewer
- **Schema Steward**: Civic Data Schema Working Group
- **Escalation Channel**: Repository Issue Tracker referencing public record IDs only (no personal student or complainant data)
- **Audit Cadence**: Quarterly schema-version, privacy-redaction, and access-boundary audit

## Verification
```bash
npx vitest run src/features/universityAffiliationExplorer/
npx vitest run src/learn/LearnRoutes.test.jsx
npx eslint src/features/universityAffiliationExplorer/ src/learn/routes/university-affiliation-history-explorer.js
npx eslint -c eslint.security.config.js --max-warnings 0 src/features/universityAffiliationExplorer/ src/learn/routes/university-affiliation-history-explorer.js
npm run build
```
