---
description: "Import companion workbooks, organize batches, verify with Jev, practice by lesson, review past work and resume unanswered questions."
---

# Study companion workbooks

English | [中文](workbooks-spec.zh.md)

## Summary

Each Chinese, math or English textbook can have multiple workbooks. Parents can import blank, partly answered, completed and teacher-marked pages together, including whole-book photo batches. Local prechecks, whole-book organization and Jev visual verification automate routine numbering, deduplication and proofreading so parents only review exceptions and handwritten work. Learners open synced practice from any lesson and resume unanswered questions.

Workbook sections use textbook units and lessons. Page numbers locate source material. Practice progress belongs to attempts and answers, not to a copied paper version.

## Contents

- [Import and match](#import)
- [Question knowledge points and historical links](#skills)
- [Batch ingestion and anomaly handling](#batch)
- [Jev verification and release gate](#jev)
- [Answer and confirm](#review)
- [Acceptance](#acceptance)

<a id="import"></a>
## Import and match

In Knowledge, open textbook management, choose an enabled book with a reviewed index and add a workbook. Uploading photos creates immutable intake assets in an import batch; saving photos never claims that the workbook is already usable practice. The starting page number is only a capture hint. Every accepted upload retains its intake asset ID, batch ID, phone capture sequence, upload time, device request ID, SHA-256 digest and original bytes separately from logical workbook pages.

Existing workbooks that already have saved, unorganized photos can enter organization directly without re-uploading. Consistency checks—duplicates, gaps, page conflicts and ordering—operate across the whole workbook across batches, not only inside one upload batch. Any failed, paused or uncertain stage retains all originals and supports retry, targeted recapture or manual correction.

Each logical page retains its canonical original, alternate or replacement photos, section and printed page number, question numbers, prompts and shared passages, handwriting, teacher marks and linked reference answers separately. A page can link to one or more lessons; review exercises share progress across lessons. Midterm and final assessments with no reliable lesson match may remain unassigned, but still require a visible printed page number. Reference answer pages are first-class assets that can map by page range to multiple practice pages instead of requiring one-to-one re-uploads. Recheck lesson links whenever the textbook or reviewed index changes.

<a id="skills"></a>
## Question knowledge points and historical links

Open **Review knowledge points** on a saved page. Select one or more points per question, accept individual suggestions or enter a name. Untouched questions stay pending. Save **Confirm no matching knowledge point** to record a completed review with no links. The lesson scope locates the page and cannot establish what each question tests.

SQLite stores workbook sections, question rows and answer attempts as separate records. Questions link to learner-owned points through reviewed associations. A missing review time means pending; a completed review with no link means confirmed unmatched. Mistakes reference specific answers. Changing knowledge links does not add attempts or alter saved answer evidence.

**Reconcile historical links** checks subject, workbook title, page, question number and prompt or response. Rewritten questions also use the intake note and shared text. Only unique matches in both directions qualify. Deleted mistakes stay deleted. After transcription, original photos are optional for review, answering and recording mistakes. Unresolved references remain available for review without storing a copy of the old catalog.

<a id="batch"></a>
## Batch ingestion and anomaly handling

The product separates job execution state from page readiness. Background job state tracks active work (`uploading`, `organizing`, `recognizing`, `reviewing`, `idle`, `paused` or `failed`), while workbook and batch summaries always compute live counts from page and asset states: total uploads, included practice pages, lesson-linked pages, practice-ready pages, pending human review items and excluded assets with reasons.

Printed page number and capture sequence are distinct fields; capture sequence is never silently rewritten. Because real companion workbooks often restart numbering across sections, each page carries a section role (`practice`, `test`, `answer_key`, `cover`, `toc`, `blank`, `foreign` or `spread`) alongside its printed label, so main exercises page 1, unit test page 1 and answer key page 1 do not collide as false duplicate page numbers. Double-page spreads are flagged so the user can either split one original into left/right logical page regions or recapture single pages.

Whole-book processing runs in three explicit stages so local free checks never silently trigger billed model calls:

- **Stage 0 · Local precheck (free, immediate on upload)**: deduplicate exact SHA-256 matches (keeping each upload event linked to one canonical original), normalize EXIF orientation, flag severely blurred, overexposed or blank frames, and mark high-threshold adjacent near-duplicate hints.
- **Stage 1 · Whole-book organization (low-resolution multi-image scan with explicit cost confirmation)**: reuse the textbook organizer pattern (`keep`, `duplicate`, `blank`, `foreign`, `uncertain` with enlarged detail verification before exclusion or replacement) to classify page roles and sections, read visible printed page numbers, propose textbook lesson links, map answer-key page ranges, and report near duplicates, gaps, reversals, conflicts, spreads and low-quality photos.
- **Stage 2 · Question transcription (high-resolution, scoped and resumable)**: transcribe printed prompts, shared passages, handwriting, teacher marks and linked reference answers for accepted practice pages. Users can run a small sample trial (for example 5 pages), select a unit or page range, transcribe on demand when opening a lesson, or run in resumable batches with pause and cancel controls.

Before any billed stage starts, show the target page count, configured model and expected call scope. Once Stage 1 organization and lesson links are accepted, pages immediately appear under their matched lessons in synced practice (marked as pending transcription until Stage 2 runs), avoiding an upfront requirement to transcribe hundreds of unused pages.

Near duplicates are suggestions until confirmed: the user chooses the canonical photo and may keep the other as an alternate or replacement while all originals remain recoverable. Gaps are candidates rather than proof of missing pages; the review view displays adjacent numbers, suspected cause (such as cover, divider or answer section) and actions to accept the gap, change a page number, mark non-practice or create a recapture task. Flagged missing or unreadable pages can sync back to the phone app as targeted fill-in or retake slots so parents do not have to append replacements manually at the end of the book.

Single-page transcription or network failures isolate to that page as retryable errors without failing or blocking the rest of the batch. Optimistic revision checks operate per page or asset so editing one page does not discard background work on other pages. Transcription is idempotent per canonical photo hash, linked answer-key hash and recognition revision; late results may only update unchanged drafts and can never overwrite manual edits, page/section assignments, lesson links or review decisions.

<a id="jev"></a>
## Jev verification and release gate

To avoid manual page-by-page proofreading across hundreds of pages, workbook organization and transcription reuse the workspace Jev verification pipeline (`jev-1.14.0`, acceptance threshold at least `0.7`, shared `.study/textbooks/.review/ledger.json` CAS budget reservation, `textbooks.jevApiKey` or `TYPESAFE_API_KEY`, and `textbooks.reviewBudgetUsd`). Identical completed review requests reuse cached results; interrupted or invalid responses never silently replay without explicit retry. Each verification run begins with the supported/unsupported control check.

Jev evaluates candidates directly against original pixels:

- **Organization checks**: visible printed page numbers and sections match the original photos, excluded or duplicate actions do not drop unique practice content, and answer-key ranges and lesson links align with the reviewed textbook index.
- **Transcription checks**: no readable printed prompts, options, passages or teaching diagrams are omitted; printed characters, numbers, symbols and pinyin match literally; no answers or worked solutions are invented for blank areas; visible handwriting and explicit teacher marks are transcribed accurately or explicitly marked `unclear`; linked reference answers match the answer-key image.

When a Jev check scores below `0.7`, an independent visual adjudication session compares the rejected check against the original pixels to distinguish genuine defects from false rejections. Confirmed defects on untouched drafts may run bounded automatic repair (at most two attempts per page) followed by re-verification. Only unresolved failures or mandatory human-review cases enter the parent review queue.

Release follows a tiered gate:

- **Blank practice pages** (no handwriting, no teacher marks, no unresolved page/section/lesson ambiguity) that pass Stage 1 organization and Stage 2 Jev verification automatically become `ready` for synced lesson practice without manual page-by-page approval. Parents can still open the original photo and edit any question later.
- **Pages with handwriting, teacher marks, unclear items, answer-key conflicts, unresolved organization anomalies or Jev/adjudication failures** always require human confirmation before publishing confirmed results, learning evidence or mistakes. Models and Jev never confirm learner grading, write to the mistake notebook or alter mastery on their own.
- **Unconfigured key or exhausted budget** pauses automatic verification cleanly while keeping all saved photos, drafts and progress intact. Users can either top up the budget and resume Jev verification or switch selected pages to manual review; the system never silently bypasses verification to auto-publish.

The review queue groups remaining human work by issue and page range: duplicate candidates, missing/uncertain pages or spreads, low-quality photos, transcription or Jev failures, unresolved lesson links and handwritten work needing confirmation. Parents can batch-retry a group, skip confirmed non-practice assets, trigger phone recapture, edit numbers/links or confirm reviewed pages while unresolved items never block already-ready pages.

<a id="review"></a>
## Answer and confirm

The bookshelf and the practice view next to guided reading open the same material. Parents can compare the original photo with the transcript. Online questions hide past answers and marks. English listening can use the linked lesson recording. Learners can save online drafts or return paper work by photo. The actual answer date is optional. Upload time never substitutes for that date.

Parents correct the transcript against the original and confirm each response as right, wrong or unanswered. Review unclear handwriting, open responses and conflicting marks manually. Unanswered questions produce neither mistakes nor learning evidence. Confirmation preserves past responses and links mistakes to the subject notebook, textbook and source photo. Resume shows only unanswered items. Retakes keep earlier results.

<a id="acceptance"></a>
## Acceptance

- Import blank, partly answered, completed and teacher-marked pages in one workbook, reopen original photos and pending reviews, and open each confirmed or Jev-verified page from its linked lesson.
- Upload a multi-page batch from a phone (or import existing already-uploaded unorganized photos), close and reopen the app, and resume the same workbook workflow with its original capture sequence, live counts and pending issues intact.
- Include an exact duplicate, a near duplicate, an omitted page, an out-of-order page, a cover, an answer key covering multiple practice pages, a section-numbered unit test, a double-page spread and an unreadable photo. Detect each accurately across Stage 0 and Stage 1, retain every original, avoid false collisions across sections, and require explicit decisions before merge, exclusion or reassignment.
- Do not infer that pages 1..N exist merely because N photos were uploaded. Printed-page gaps, conflicts and unknown assignments remain visible until accepted, corrected, marked non-practice or filled via targeted phone recapture.
- Support sample trial runs, unit/range selection, pause/resume and isolated single-page retry without failing the batch or rebilling already completed pages.
- Run Jev verification with control checks, CAS budget reservation and cache reuse: clean blank pages that pass Jev automatically enter lesson practice, while handwritten, teacher-marked, conflicting or Jev-rejected pages (after bounded adjudication/repair) route to the grouped review queue without blocking ready pages. When Jev is unconfigured or out of budget, pause cleanly without silent auto-release.
- Answer three out of five questions with one error. Confirm one mistake. Answer the remaining two correctly for four correct and one incorrect overall.
- Repeated submissions, duplicate or late recognition/verification results, concurrent edits on other pages, stale revisions, term or workspace switches and changed textbook indices must never overwrite newer work or duplicate mistakes.

## Dev Note

Intake assets, logical pages, recognition candidates, Jev receipts, learner responses and parent confirmations stay separate. Imports, vision models and Jev never change learner mastery or publish mistakes by themselves.

A teacher-marked page may show only the learner's correction. Recognition separates the currently visible answer, evidence of the first response and the corrected answer. When the first response is uncertain, leave it unknown instead of inferring it from the correction. Only confirmed errors enter the mistake book.
