# School transfer and academic-record continuity planner (#5498)

## Existing feature and scope

Issue #5498 overlaps the multi-child continuity planner already integrated at
`/school-continuity-planner` for #5478. This work extends that workflow rather
than registering a duplicate route. It retains the per-child local drafts,
origin/destination board and state comparison, document checklist, subject and
calendar review, printable summary, privacy guardrails, and English/Hindi/
Bengali/Tamil translations.

## Source provenance

Each displayed requirement now records a source-review state, source title,
issuing authority, source scope, official URL where available, and source-page
check date. A direct primary document may also include publication/enactment and
effective dates. Generic official portals are identified as portal references;
they are not represented as a dated, verified rule. Individual school
admission, subject, attendance, and assessment policies have no fabricated
government link and are marked for direct confirmation.

The RTE Act source is linked to Section 5 of the official India Code copy. The
Act was enacted on 26 August 2009 and came into force on 1 April 2010. Section
5(3) covers immediate issue of the transfer certificate and says delay in
producing it is not a ground to delay or deny admission. The origin-school TC
summary was corrected to cite subsection 5(3), not 5(2). This is limited to the
Act's elementary-education scope; users are directed to verify school-type and
local application with the authority.

DigiLocker guidance distinguishes issuer-issued documents from user-uploaded
scans and preserves the official page's caveat for applicable law and issuer
requirements. Board portal links identify their board scope and do not imply
that a CBSE source controls another board.

## Privacy and outcome limits

- Drafts stay in consent-gated browser storage; no profile or academic record is
  sent to a server by this workflow.
- Users enter non-identifying aliases and short record labels, not uploaded
  identity documents, credentials, or student identifiers.
- The planner identifies missing/conflicting records and questions to ask. It
  does not guarantee admission, class placement, equivalence, or acceptance of
  subjects or documents.
- A school or board source gap is shown as a confirmation task rather than
  filled by an inferred rule.
- Printed summaries include applicable source status, authority, scope, dates,
  URL, and the relevant caveat.

## Verification and manual QA

Automated tests cover source status metadata, the RTE subsection citation,
primary-source dates, school-policy source gaps in UI and print, and existing
cases for mid-year transfers, board changes, name variations, missing
certificates, academic-calendar differences, child-profile isolation, and
local-storage deletion.

Manual QA:

1. Select a state/board transfer and confirm each rule is grouped by board,
   state, or school policy.
2. Confirm the RTE card links to Section 5 and displays enactment, effective,
   and source-check dates.
3. Check portal-only entries show that an exact current notice is not linked;
   school-specific entries show direct confirmation and no generic portal link.
4. Check the printable summary preserves source status and official links.
5. Test the workflow in English, Hindi, Bengali, and Tamil, with keyboard-only
   navigation and at narrow mobile widths.
6. Add a second child, enter separate draft details, switch between profiles,
   print the active profile, and revoke local storage consent.

## Official primary sources

- India Code, *Right of Children to Free and Compulsory Education Act, 2009*:
  <https://www.indiacode.nic.in/bitstream/123456789/15938/1/the_right_of_children_to_free_and_compulsory_education_act%2C_2009.pdf#page=5>
- India Code Act metadata and commencement notification:
  <https://www.indiacode.nic.in/handle/123456789/12911?sam_handle=&view_type=browse>
- CBSE Examination Bye-Laws and admission/transfer resource index:
  <https://www.cbse.gov.in/CBSENew/examinationbyelaws.html>
- DigiLocker official explanation of issued-document status and Rule 9A:
  <https://www.digilocker.gov.in/web/about/about-digilocker>
