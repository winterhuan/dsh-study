---
description: "Primary math formula rendering and input, textbook reading, CPA conversational tutoring, mistake categorization, math exams and mental-math generation, formula notebook, and profile summaries."
---

# Study Math learning

English | [中文](math-learning-spec.zh.md)

## Summary

This specification defines Study's primary math (grades 1–6) learning capabilities: end-to-end KaTeX formula rendering across exams and teaching cards, a quick math symbol bar and scratchpad/work-photo answer submission, structured math textbook parsing, prerequisite concept indexing and worked-example solution masking, Concrete–Pictorial–Abstract (CPA) conversational tutoring and course-design rules, seven math mistake categories with anti-autocorrection recognition, sealed math answer-equivalence rules, a deterministic mental-math generator, compact multi-column/grid A4 exam printing and arithmetic draft verification, plus a dedicated math formula/method notebook and reusable manipulative widget templates. All records still require actual answers and human confirmation, with no mastery rates, calculation speed scores or automatic daily drill schedules.

## Table of Contents

- [Scope and phases](#scope-and-phases)
- [Formula rendering and math input foundations](#math-foundations)
- [Textbook parsing, indexing and math reading](#textbook-and-reading)
- [Conversational tutoring, manipulatives and course design](#tutoring-and-manipulatives)
- [Mistake categorization and anti-autocorrection recognition](#mistakes-and-recognition)
- [Math exams, mental-math generation and answer equivalence](#exams-and-mental-math)
- [Math formula/method notebook and learning profile](#notebook-and-profile)
- [Constraints and storage](#constraints-and-storage)
- [Acceptance](#acceptance)
- [Further Exploration](#further-exploration)
- [Dev Note](#dev-note)

<a id="scope-and-phases"></a>
## Scope and phases

Math learning serves primary school learners (grades 1–6) studying at home with parent review, supporting early number sense and calculation habits as well as upper-primary quantity-relationship modeling, fraction and decimal arithmetic, and geometric reasoning. It preserves the actual-answer and human-confirmation principles of the [listening and English learning](english-learning-spec.md), [Chinese learning](chinese-learning-spec.md), [conversational tutoring](tutoring-spec.md) and [exams and quizzes](exams-spec.md) specifications.

Implementation proceeds in three phases:

- **v1 core**: end-to-end KaTeX formula rendering across exam previews, online attempts, A4 printing and `openmaic_render` teaching cards, a quick math symbol bar and scratchpad/work-photo answer submission, structured math textbook parsing and prerequisite concept indexing, math reader section folding and worked-example solution masking, primary math CPA tutoring and course-design skills, seven math error tags with anti-autocorrection recognition, error-tag grouped practice, and descriptive math profile totals. Existing English/Chinese tables and the Phone app remain untouched in v1.
- **v1.1 math exams and calculation practice**: integration with [exams and quizzes](exams-spec.md) to seal explicit math answer-equivalence rules per paper version, add mental-math groups, written-calculation and step-checked word-problem question kinds, provide a textbook-bound deterministic mental-math generator (zero model cost, exact arithmetic), upgrade A4 layouts with multi-column mental-math sheets and alignment grids/work boxes (recording per-page question ranges in version metadata to preserve Phone positioning), and add arithmetic draft self-checks plus anti-autocorrection paper work transcription.
- **v1.2 formula/method notebook and math manipulative templates**: a dedicated math formula/method notebook inside the protected SQLite database (candidate extraction, selection capture, three conversational review modes and profile integration), plus primary math interactive manipulative templates in the `openmaic-widget` authoring system (number lines, fraction strips, place-value/column-arithmetic boards, bar models, area grids and clocks).
- **v2 advanced enhancements**: one-step math mistake redo papers (zero model cost) and transfer-variant consolidation papers from the math mistake notebook; a deterministic JSON-to-SVG primary math diagram engine (clocks, number lines, unit-square grids, labeled shapes, bar models, bar charts) plus textbook asset references; multi-source math notebook capture from reviewed `knowledge.json` concepts and mistake pitfall notes; an interactive column-arithmetic grid control (toggleable carry/borrow marks and deterministic step diagnosis) alongside 12 deterministic calculation templates (adding column add/sub, column multiplication, fill-the-box puzzles, comparisons and two-step mixed operations); reviewed prerequisite concept tracing with one-click prerequisite practice; and deterministic A4 grid per-question photo cropping during parent review.

<a id="math-foundations"></a>
## Formula rendering and math input foundations

Exam student previews, draft editing, online attempts, parent review and A4 printing share a KaTeX math rendering pipeline that typesets inline (`$...$`) and display (`$$...$$`) fractions, roots, exponents, operators and geometry symbols. Print documents embed rendered formula markup with offline styles and fonts rather than external CDN assets. Conversational teaching cards (`openmaic_render`) add a sandbox-CSP-compliant KaTeX rendering pass (matching `openmaic_widget`) so cards never expose raw LaTeX source; unparseable expressions fall back safely to literal text without blocking page rendering.

Math conversational answer forms and online math exam fill-in or calculation inputs display a pure client-side collapsible math symbol bar covering `× ÷ ＝ ≠ ＜ ＞ ≤ ≥ ≈ ( ) / …… ² ³ ° ∠ ⊥ ∥`, inserting symbols at the active cursor position without model calls.

The teaching-aid answer form adds work-image attachment support: alongside typed text, the learner may attach a PNG exported from a lightweight browser scratchpad canvas or upload/capture a local photo of written column arithmetic or bar models (at most 6 MB per image, PNG/JPEG/WebP only), saved as a native image attachment with the actual submission in the current conversation. Leaving the control releases canvas buffers, and unsubmitted scratchpads are not persisted in browser storage; the tutor uses the image to diagnose setup, carrying/borrowing or diagram steps without inventing neatness scores, handwriting grades or mastery rates.

<a id="textbook-and-reading"></a>
## Textbook parsing, indexing and math reading

For math textbooks, page transcription instructions retain printed structure using standardized level-two headings only when printed on the page: `## 例题` (worked examples), `## 试一试` (try it), `## 做一做` (practice), `## 练一练` (exercises), `## 整理和复习` (review and summary), `## 思考题` (challenge), `## 你知道吗` (did you know) and `## 概念与公式` (concepts and formulas). Printed blank placeholders (`□`, `（ ）`, `○`) must remain intact without filling in answers; fractions, column layouts, equations and units use standard LaTeX; geometry figures, number lines, square grids, clocks, tables and concrete illustrations must be cropped completely so no diagram-dependent question loses its figure.

Knowledge indexing for math prioritizes arithmetic rationale and algorithms, properties and formulas, units and conversion rates, quantity-relationship models and geometric properties, using existing `relatedNames` to record intra-lesson and cross-lesson prerequisite links supported strictly by the textbook without claiming mastery.

Math textbook reading pages enable Spacious layout and Hide worked-example solutions toggles (stored only in the current browser) and automatically fold supplementary practice and extension sections (`## 做一做`, `## 练一练`, `## 思考题`, `## 你知道吗`) into independent disclosures so core examples remain focused; when solution masking is enabled, learners think through examples before revealing textbook steps. Confirmed math reading pages and sidebar self-study also offer two native conversational entries: **Step through example** (masking textbook solutions for guided derivation) and **Variant practice** (preserving the core quantity relationship with fresh numbers or contexts).

<a id="tutoring-and-manipulatives"></a>
## Conversational tutoring, manipulatives and course design

The `openmaic-teach` and `study` skills add primary math lesson-type contracts following the **CPA (Concrete → Pictorial → Abstract)** progression, asking one small step per turn and waiting for actual submissions before offering minimal hints without spoiling solutions or computing on the learner's behalf:

- **Numbers and operations (rationale and algorithms)**: lead with `openmaic_widget` interactive manipulatives (ten-frames, bundled sticks, place-value counters, number-line hops, fraction strips) to build intuition before column arithmetic, order of operations and mental shortcuts; when an arithmetic slip occurs, probe the exact step (such as the remaining tens after borrowing or partial-product alignment) rather than revealing the final value;
- **Word problems (problem solving)**: follow a four-step Socratic scaffold — (1) identify knowns, hidden conditions, the target question and unit consistency; (2) draw a bar model, table or diagram to capture quantity relationships; (3) write step-by-step or combined equations and compute; (4) check units, the final statement and reverse verification;
- **Geometry and measurement**: pair textbook figures with manipulatives (grid counting, cut-and-rearrange transformations, net folding, protractor rotation) so learners observe properties, conjecture and derive formulas before memorizing perimeter or area rules;
- **Data, patterns and math exploration**: read tables and charts to extract facts, conjecture patterns, summarize them in the learner's own words and test them on new values.

In v1.2, the `openmaic-widget` authoring system adds reusable primary math manipulative template contracts (number lines and fraction strips, place-value and column carry/borrow boards, sum/difference/multiple bar models, grid area dissection, and clocks/angles) sharing theme variables, height reporting and the `window.openmaicSubmitAnswer` bridge to improve first-pass visual accuracy and interaction reliability.

<a id="mistakes-and-recognition"></a>
## Mistake categorization and anti-autocorrection recognition

**Seven math error tags (v1)**: error tags expand per subject while staying isolated from the five English and seven Chinese categories. Math defines seven parent-confirmed tags: `calculation` (arithmetic, carrying/borrowing or misread digits), `concept` (concept or property confusion), `reading-condition` (missed conditions or misread prompt), `modeling` (quantity-relationship or equation setup error), `unit-format` (unit conversion, missing unit, unsimplified result or missing answer statement), `geometry-visual` (diagram reading, drawing or spatial error) and `verification` (missing check or skipped logic step).

**Anti-autocorrection whole-paper recognition (v1)**: when a mistake intake batch has subject `math`, vision recognition instructions explicitly forbid auto-correcting handwritten wrong equations or results into mathematically valid answers. Models must transcribe intermediate steps, cross-outs and omitted units faithfully to distinguish right-setup/wrong-arithmetic from wrong-setup, mark illegible digits `[待核对]`, and include all referenced geometry figures, number lines and tables inside `regions` for parent visual review.

**Error-tag grouped practice (v1)**: the math mistake shelf supports filtering by confirmed error tags, lessons or concepts and selecting 1–5 mistakes for sequential practice in the current session. Tutoring material includes the confirmed error tags so the tutor adapts its first hint (for example, restating conditions for `reading-condition` or requesting a verification check for `calculation`).

<a id="exams-and-mental-math"></a>
## Math exams, mental-math generation and answer equivalence

**Sealed math answer-equivalence rules (v1.1)**: `answerRules` expands and seals per paper version after parent draft review. Matching stays strictly deterministic and produces only review suggestions; final results still require parent confirmation:

- **`normalizeMathOperators`**: normalizes full/half-width digits and common operators (`×`/`*`/`·`, `÷`/`/`, `∶`/`:`, `＝`/`=`);
- **`normalizeTrailingZeros`**: ignores insignificant trailing decimal zeros (`0.50` equals `0.5`, `4.0` equals `4`);
- **`normalizeRemainder`**: normalizes remainder notations (`2……1`, `2...1`, `2余1`, `2 R 1`);
- **`equivalentFractionDecimal`** (off by default, explicitly enabled per question): enables simple rational equivalence (`1/2`, `0.5`, `2/4`) only on items not testing simplification or fraction/decimal conversion;
- **`normalizeUnitAlias`** (optional): normalizes common Chinese and SI unit aliases (`cm`/`厘米`, `m`/`米`, `g`/`克`, `kg`/`千克`).

**Math question kinds and compact A4 printing (v1.1)**: preserving answer-sheet isolation, QR positioning and offline Phone upload queues, sealed paper versions record per-page question ranges instead of assuming three questions per page:

- **Mental-math groups (`mental-math`)**: one grouped item holds multiple mental-math sub-items rendered in compact 2–3 column A4 grids (15–24 items per page) without wasting paper;
- **Written calculation (`written-calculation`)**: A4 sheets provide dashed alignment grids or work boxes, while online mode supports step input and scratchpad work;
- **Word problems (`word-problem`)**: A4 sheets leave generous diagram and equation space, and fixed rubrics break down into Equation setup, Calculation and Unit/statement checklists to assist partial-credit parent review.

**Deterministic mental-math generator (v1.1)**: for high-frequency primary calculation targets (addition/subtraction within 20, multiplication/division facts, multi-digit operations, division with remainders, decimal/fraction arithmetic and standard unit conversions), parameterized deterministic templates bound to confirmed textbook concepts generate exact-arithmetic paper drafts at zero model cost for parent sealing, online attempts or A4 printing.

**Arithmetic draft self-check and anti-autocorrection paper transcription (v1.1)**: math paper generation constrains numbers to grade-appropriate ranges (preventing out-of-scope negatives or unrounded repeating decimals), avoids unillustrated figure questions and requires step-by-step verification in `rubric`. The Host runs deterministic expression checks on pure arithmetic items and highlights mismatches against `acceptedAnswers` during draft review. Paper math transcription strictly forbids arithmetic auto-correction, transcribing both written steps and final values verbatim while missing pages and unreadable areas continue blocking confirmation.

<a id="notebook-and-profile"></a>
## Math formula/method notebook and learning profile

**Math formula/method notebook (v1.2)**: uses dedicated SQLite tables, `math_notebook_entries` and `math_notebook_receipts`, inside the protected workspace database, remaining physically isolated from English `vocabulary_entries` and Chinese `chinese_wordbook_entries` with zero migration risk. Each learner stores up to 2000 math entries holding a stable ID, revision, normalized title, category, expression or key point, example or counterexample, note and source list.

Entries use four categories: `formula` (formulas and properties), `unit` (units and conversion rates), `method` (rationale and solving models) and `pitfall` (common traps). Field limits are 1–80 characters for title, 1000 for expression/key point, 1000 for example/counterexample, 1000 for note and at most 20 sources per entry. Capture supports conservative candidate extraction from `## 概念与公式` and `## 整理和复习` sections (confirmed by parents) plus reading-page selection; empty key points display Needs entry and are never auto-generated. Mutations enforce optimistic revision checks and idempotent `requestId`s, deletion is permanent, and changed textbook sources mark entries Source changed until re-checked.

Selecting 1–10 entries from the same lesson starts native conversational review in one of three modes: **Masked recall** (hiding the formula or rate for guided recall and derivation), **Spot the flaw** (judging common pitfalls with reasoning) and **Model application** (choosing a model and setting up equations for a fresh scenario). Each actual answer enters profile and reward evidence for that lesson; opening the notebook or reading key points never counts as correct. Workbench home keeps one compact multi-subject notebook entry switching between English vocabulary, Chinese wordbook and math notebook tabs according to enabled textbooks without crowding home.

**Descriptive math profile summary (from v1, adding notebook totals in v1.2)**: when filtering All or Math, the learning profile displays descriptive math totals: actual math practice and exam submission counts, distinct lessons/units covered, confirmed math mistake counts across the seven error tags, and (from v1.2) math notebook totals across its four categories. The profile never outputs math mastery percentages, calculation speed scores, aptitude ratings or study duration; seven-day reviews keep using same-revision, actual-answer and multi-day stability rules.

<a id="constraints-and-storage"></a>
## Constraints and storage

- **Data isolation and persistence**: native conversations store math tutoring, worked-example derivations, variant practice, scratchpad drawings and work-photo attachments. The protected workspace SQLite database (see [Student storage](storage-v2.md)) adds `math_notebook_entries` and `math_notebook_receipts` in v1.2 while keeping English and Chinese tables isolated; mistakes continue using `mistake_current`, and math/mental-math exams reuse the `exam_*` tables.
- **Determinism and authorization**: cross-session aggregation verifies session access per item; KaTeX rendering, math symbol insertion, worked-example masking, math answer-equivalence matching, deterministic mental-math generation, pure arithmetic draft checks, notebook state derivation and profile summaries are strictly deterministic and never trigger automatic model calls, require external network access to print, or generate automatic daily drill schedules.
- **Revision, safety and cancellation semantics**: textbook pages, notebook entries, exam versions and mistakes validate current revisions and content digests on every write or practice start; scratchpad and work images enforce MIME type and 6 MB limits; background recognition, generation and transcription support explicit cancellation with temporary-file cleanup, retaining user inputs, drafts and originals on failure.

<a id="acceptance"></a>
## Acceptance

- **v1 acceptance**: KaTeX formula rendering across exam previews, online attempts, offline A4 printing and `openmaic_render` cards with safe fallback for malformed TeX; math symbol bar cursor insertion and scratchpad/work-photo submission (MIME types, 6 MB cap, resource cleanup on exit, native attachment retention); math standard section headings, placeholder fidelity, complete diagram cropping, prerequisite concept links, reader section folding and worked-example masking; `openmaic-teach` and `study` CPA tutoring and course rules across the four lesson types without spoilers or proxy solving; seven math error tags, anti-autocorrection prompts, error-tag grouped practice and permission-isolated math profile summaries.
- **v1.1 acceptance**: deterministic unit tests and sealed immutability for the five math answer-equivalence rules (including `equivalentFractionDecimal` defaulting off); exact arithmetic across grade ranges for the deterministic mental-math generator; multi-column mental-math, alignment-grid and step-checked word-problem A4 overflow checks, answer-free printing and Phone page-range return mapping; arithmetic draft mismatch warnings and anti-autocorrection paper work transcription; atomic transaction updates across grades, math mistake links and re-judgments.
- **v1.2 acceptance**: math formula/method notebook extraction, selection capture, category deduplication, 2000-entry cap, idempotent receipts, revision conflicts, stale sources, three review modes and isolation from English/Chinese tables; compact multi-subject notebook navigation on workbench home; theme bridging, height reporting and `window.openmaicSubmitAnswer` delivery across the five primary math manipulative templates inside sandboxed iframes.
- **UI and real-environment checks**: run plugin `typecheck`, `build` and `vitest` tests, verify light, dark, narrow-sidebar and A4 print output in an isolated real DSH profile, and separately record real child handwritten column-arithmetic recognition fidelity and CPA tutoring effectiveness.

<a id="further-exploration"></a>
## Further Exploration

- [Listening and English learning](english-learning-spec.md) — sentence listening, local speech, English reading and vocabulary notebook.
- [Chinese learning](chinese-learning-spec.md) — Chinese reading, wordbook, tiered recitation and dictation self-review, writing guidance and grid-ruled dictation sheets.
- [Conversational tutoring and practice](tutoring-spec.md) — teaching-aid answers, grouped mistake practice and history-guided practice.
- [Learning workbench and personal profile](learning-profile-spec.md) — workbench navigation, evidence states and seven-day review.
- [Exams and quizzes](exams-spec.md) — sealed paper versions, A4 printing, Phone return and parent review transactions.
- [Knowledge library](knowledge-library.md) — textbook shelf, page parsing, reading and concept map.
- [Storage](storage-v2.md) — protected SQLite database and table ownership.

<a id="dev-note"></a>
## Dev Note

All phases of this specification (v1 core, v1.1 math exams/mental-math/equivalence, v1.2 math formula/method notebook and manipulative templates, and v2 advanced enhancements covering mistake redo/variant papers, deterministic SVG diagrams, concept/pitfall capture, interactive column arithmetic with 12 templates, prerequisite chains and per-question paper crops) are implemented in source with unit and client component tests. Real child handwritten column-arithmetic and diagram anti-autocorrection vision transcription fidelity, LLM math question boundary accuracy and CPA manipulative effectiveness are not verified by automated tests and require dedicated real-world checks in an isolated environment.
