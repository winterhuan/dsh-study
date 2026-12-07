# Integrated knowledge base

English | [中文](knowledge-library.zh.md)

The bookshelf opens each textbook's units, whole-lesson reading and concept map. The `student-knowledge` primary entry reuses the native main slot, Session authorization and resource lifecycle. The **Manage textbooks** tab contains textbook import, proofreading, phone pairing and learner settings. Interactive course progress appears in the learning sidebar.

## Primary library navigation

The DSH primary **Knowledge library** menu keeps **Textbook shelf**, **Mistake shelf** and **Manage textbooks** as peer tabs. The B layout puts search, subject filters and refresh in one toolbar, with two columns of textbook cards on desktop and one in narrow windows. Search follows the subject filter and covers textbooks, units, lessons and concepts. Cards show index status and proofreading progress: confirmed pages with text divided by the larger of expected pages and imported active pages. This does not measure index review progress or learner mastery. Opening a textbook continues into the existing catalog, whole-lesson reader and knowledge map. The mistake shelf keeps subject notebooks and their review flow; Manage textbooks keeps import, proofreading, phone pairing and workspace settings.

## Index contract

Each imported textbook stores a `format: 1` index at `.study/textbooks/<bookId>/knowledge.json`. `src/knowledge/schema.ts` owns the complete types and constraints:

- `pages`: every valid source page's ID, original-image SHA-256, text SHA-256, text path and original order.
- `lessons`: stable ID, unit, title, continuous ordered `pageIds` and a `supplemental` flag. Each source page belongs to exactly one lesson.
- `concepts`: stable ID, name, definition, example, foundations, related concept IDs and valid lesson/source-page references.
- `review`: Jev model, review time, exact request digests, minimum score and threshold (at least 0.7). `candidateSha256` is the SHA-256 of `JSON.stringify({ bookId, pages, lessons, concepts })`.

The Host validates structure, the candidate digest and current source content. Missing, unreviewed, stale and invalid indices have distinct states; these states disable lesson groupings and concept relationships while preserving access to original pages. Original-image reads also verify the actual byte digest. Digests detect content drift; they are not cryptographic signatures for writable local files. Workspace files remain the trust boundary.

Directory enumeration reads record paths without expanding processing and review documents; opening a specific record still validates its content. Images and text are fetched separately at exact revisions; the book catalog contains no image data. Illustrations load progressively. Failures preserve displayed text and illustrations and offer retry. Cancellation discards late responses; switching workspaces creates a new selection state. The existing textbook store and native filesystem constrain paths, and child Sessions cannot use the main Session's read entry.

## Jev integration

Student exposes whole-book processing in textbook management; the phone can queue requests offline. Jobs, per-page generation checkpoints and review reports live in the book directory; cumulative workspace costs and successful responses live in `.study/textbooks/.review/ledger.json`. The server reserves a full request through CAS before dispatching Jev; identical successful requests reuse results, while interrupted or invalid responses never silently replay. Legacy project scripts in the parent repository's `phone/scripts/textbooks/` have a separate project ledger and budget. Keys remain in server environment variables.

The Agent reads one page and adjacent context at a time and submits section labels and concepts; consecutive identical labels form whole lessons. Jev first passes supported/unrelated controls, then reviews text, titles, boundaries, concept coverage, evidence and relations. Code requires concepts in every teaching section and exactly one assignment per page, publishing only when every judgment reaches 0.7 and sources remain unchanged. Page text is limited to 24000 characters; larger pages need correction. Replaced jobs, source edits, unanswered requests and budget exhaustion retain distinct states. Candidates never change learner mastery.

Manual processing requires a server key and positive `textbooks.reviewBudgetUsd`; `autoProcess` defaults to false. When enabled, complete parsed books can process automatically and changed published sources can rebuild. Failed jobs require an explicit retry; new jobs regenerate candidates and reuse successful review caches. Runtime Jev budgets and generation costs are separate; reading never calls models. Deterministic workflow tests do not establish recognition accuracy for real textbooks.

## Development acceptance

Run `pnpm run typecheck`, `pnpm run build:client` and `pnpm test`. Backend tests cover missing indices, insufficient review, changed source text, altered candidates, page order, replaced originals, path traversal, excluded pages and cold Sessions. Client tests cover whole lessons, sources, search, no relationships, stale indices, illustration retry and late responses.

Real DSH acceptance uses `STUDENT_TEST_PORT=13092 STUDENT_TEST_TEXTBOOKS=<workspace>/.study/textbooks node tests/student/textbook-web.mjs`. This command copies the textbooks into an isolated temporary profile with a deterministic model. Startup prints the temporary root; its `server.log` contains the authenticated entry. Do not replace the daily profile's remote installation with a development package.

Type checking, Host/Client builds, 537 plugin tests and 5 review-script tests passed. Isolated DSH checks covered the bookshelf, whole-lesson text, every illustration, exercise tables, expanded pronunciation, cross-book unit search, empty results, lesson/appendix boundaries, concept navigation, exact original pages and existing progress controls; reads also worked after restart. Desktop, 1120px and 390px layouts and light/dark display were checked. Native resource integration tests cover content retention on failure, retry and cancellation; a physical phone and the full visual sequence under induced network failure were not checked.
