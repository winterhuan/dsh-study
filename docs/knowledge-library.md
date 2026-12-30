---
description: "Primary knowledge library navigation, SQLite index contract and Jev review pipeline."
---

# Integrated knowledge base

English | [中文](knowledge-library.zh.md)

## Summary

Browse imported textbooks, whole-lesson text, concept maps and subject mistake shelves from the `student-knowledge` primary panel, and manage textbook import, proofreading, phone pairing and Jev review from **Manage textbooks**. Interactive course progress stays in the learning sidebar.

The [question and answer record model](mistakes-exams-rework-plan.md#record-relationships) describes how the knowledge graph connects questions, lessons and learner-owned points.

## Table of Contents

- [Primary library navigation](#navigation)
- [Index contract](#index-contract)
- [Jev integration](#jev-integration)
- [Acceptance](#acceptance)
- [Further Exploration](#further-exploration)
- [Dev Note](#dev-note)

<a id="navigation"></a>
## Primary library navigation

The `student-knowledge` primary entry reuses the native main slot, Session authorization and resource lifecycle. The DSH primary **Knowledge library** menu keeps **Textbook shelf**, **Mistake shelf** and **Manage textbooks** as peer tabs.

The textbook shelf uses layout B: search, subject filters and refresh share one toolbar, with two columns of textbook cards on desktop and one in narrow windows. Search follows the subject filter and covers textbooks, units, lessons and concepts. Cards show index status and proofreading progress: confirmed pages with text divided by the larger of expected pages and imported active pages. This does not measure index review progress or learner mastery. Opening a textbook continues into the catalog, whole-lesson reader and knowledge map. **Mistake shelf** keeps subject notebooks and their review flow; **Manage textbooks** keeps import, proofreading, phone pairing and workspace settings.

<a id="index-contract"></a>
## Index contract

The reviewed directory at `.study/textbooks/<bookId>/knowledge.json` defines textbook pages, lessons and concepts. The Host validates it against current page content. SQLite stores normalized textbook records, learner-owned knowledge points, source mappings and reviewed links; it does not replace the directory file as the reviewed catalog.

- `pages`: every valid source page's ID, original-image SHA-256, text SHA-256, text path and original order.
- `lessons`: stable ID, unit, title, continuous ordered `pageIds` and a `supplemental` flag. Each source page belongs to exactly one lesson.
- `concepts`: stable ID, name, definition, example, foundations, related concept IDs and valid lesson/source-page references.
- `review`: Jev model, review time, exact request digests, minimum score and threshold (at least 0.7). `candidateSha256` is the SHA-256 of `JSON.stringify({ bookId, pages, lessons, concepts })`.

The Host validates structure, the candidate digest and current source content. Missing, unreviewed, stale and invalid indices have distinct states; these states disable lesson groupings and concept relationships while preserving access to original pages. Original-image reads also verify the actual byte digest. Digests detect content drift; they are not cryptographic signatures for writable local files. Workspace files remain the trust boundary.

Directory enumeration reads record paths without expanding processing and review documents; opening a specific record still validates its content. Images and text are fetched separately at exact revisions; the book catalog contains no image data. Illustrations load progressively. Failures preserve displayed text and illustrations and offer retry. Cancellation discards late responses; switching workspaces creates a new selection state. The existing textbook store and native filesystem constrain paths, and child Sessions cannot use the main Session's read entry.

Rebuilds must retain reviewed skills by name, known alias or a unique match on source and explanation on pages whose text is unchanged. Concepts with identical names and definitions in the same lesson merge. Math also uses an explicit list of equivalent skills across lessons. The merged catalog retains source pages and redirects related concepts before review. Missing skills block publication.

Textbook updates and changes to workbook and confirmed mistake links commit together. Lesson matches must be unique in both directions by source page. Knowledge points on the same lesson and page must also match by equivalent name or identical definition, example and foundation. Renaming or reordering can preserve IDs. Ambiguous references await review. Link edits leave attempt counts unchanged.

Lessons and [workbook questions](workbooks-spec.md#skills) share `knowledge_points`. The `textbook_knowledge_points` table connects textbook descriptions to points for a learner and term. The `textbook_concept_sources` table identifies lessons and pages. Review digests detect content changes. Confirmed links survive missing photos.

<a id="jev-integration"></a>
## Jev integration

Student exposes whole-book processing in textbook management; the phone can queue requests offline. Jobs, per-page generation checkpoints and review reports live in the book directory; cumulative workspace costs and successful responses live in `.study/textbooks/.review/ledger.json`. The server reserves a full request through CAS before dispatching Jev; identical successful requests reuse results, while interrupted or invalid responses never silently replay. Legacy project scripts in the parent repository's `phone/scripts/textbooks/` have a separate project ledger and budget. Keys stay in plugin secret settings or server environment variables (`TYPESAFE_API_KEY`).

The Agent reads one page and adjacent context at a time and submits section labels and concepts; consecutive identical labels form whole lessons. Jev first passes supported/unrelated controls, then reviews text, titles, boundaries, concept coverage, evidence and relations. When all confirmed sources and prior evidence remain valid, unchanged text and navigation checks are reused. Scores below 0.7 require independent findings; original scores are preserved. Disputed aliases remain separate and rejected relations are omitted individually. Every teaching section needs concepts and every page exactly one assignment. Sources are checked again before publication. Page text is limited to 24000 characters; larger pages need correction. Replaced jobs, source edits, unanswered requests and budget exhaustion retain distinct states. Candidates never change learner mastery.

Processing requires a configured Jev key (`textbooks.jevApiKey` or `TYPESAFE_API_KEY`) and positive `textbooks.reviewBudgetUsd` (default `1`); `textbooks.autoProcess` defaults to `true`. When enabled, complete parsed books process automatically and changed published sources can rebuild. Failed jobs require an explicit retry; new jobs regenerate candidates and reuse successful review caches. Runtime Jev budgets and generation costs are separate; reading never calls models. Deterministic workflow tests do not establish recognition accuracy for real textbooks.

Textbook and workbook reviews use `textbooks.jevProxyUrl`, then `TYPESAFE_PROXY_URL` (HTTP(S) origins without credentials). Without a dedicated proxy the official endpoint honors `HTTPS_PROXY` and `NO_PROXY` (lowercase first). Proxy failures never trigger a direct retry.

<a id="acceptance"></a>
## Acceptance

Run `pnpm run typecheck`, `pnpm run build:client` and `pnpm test`. Backend tests cover missing indices, insufficient review, changed source text, altered candidates, page order, replaced originals, path traversal, excluded pages and cold Sessions. Client tests cover whole lessons, sources, search, no relationships, stale indices, illustration retry and late responses.

Real DSH acceptance uses `STUDENT_TEST_PORT=13092 STUDENT_TEST_TEXTBOOKS=<workspace>/.study/textbooks node tests/student/textbook-web.mjs`. This command copies the textbooks into an isolated temporary profile with a deterministic model. Startup prints the temporary root; its `server.log` contains the authenticated entry. Check desktop, narrow layouts and light/dark themes without replacing the daily profile's remote installation.

<a id="further-exploration"></a>
## Further Exploration

- [Package guide](../README.md) — textbook import, Jev configuration and mistake entry.
- [Storage](storage-v2.md) — record database and `.study/textbooks/` file ownership.

<a id="dev-note"></a>
## Dev Note

None.
