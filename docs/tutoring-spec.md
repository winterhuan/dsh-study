---
description: "Conversational tutoring, recent learning, mistake-link assistance, grouped practice and evidence-guided follow-up."
---

# Conversational tutoring and practice

English | [中文](tutoring-spec.zh.md)

## Summary

Children complete interactive questions, recordings and mistake retries in the current native conversation, and the tutor responds to actual attempts. The sidebar indexes recent learning, suggests textbook links for mistakes and uses recent same-revision history to guide focused practice without replacing official classroom grades.

## Table of Contents

- [Teaching flow](#teaching-flow)
- [Recent learning](#recent-learning)
- [Mistake links and grouped practice](#mistake-assistance)
- [Evidence-guided practice](#history-guided-practice)
- [Persistence, authorization and failures](#persistence-and-failures)
- [Acceptance](#acceptance)
- [Further Exploration](#further-exploration)
- [Dev Note](#dev-note)

<a id="teaching-flow"></a>
## Teaching flow

1. A passage starts with one small question and an explicit way to answer. A teaching aid sends its question and answer to an external submission form for the child to check and submit; older aids support typing into that form. The tutor receives the real answer in the same conversation before offering hints or explanations.
2. Listening and shadowing follow the [listening and English learning specification](english-learning-spec.md), using reviewed sentence times bound to the original audio or the whole recording without guessing boundaries.
3. Mistakes start with an independent retry. The tutor gives the smallest useful hint, explains using current linked textbook pages when necessary, then asks a similar question and waits. Stale pages cannot count as reviewed material; missing links are identified. Answers visible in old photos are not the current attempt.

<a id="recent-learning"></a>
## Recent learning

Recent learning summaries are indexed from native sessions accessible to the current user in the same workspace and surfaced through the Learning Workbench and Learning Profile records. Each entry includes excerpts of the material, original answer and assistant feedback, with access to the original conversation for complete teaching aids and attachments. Records index native messages without creating separate grades.

Older messages without structured material identities link to their conversation without guessing textbooks or concepts. The index can be rebuilt from native logs and bounds retained summaries; further content remains available in the original conversation.

<a id="mistake-assistance"></a>
## Mistake links and grouped practice

The mistake association step offers at most three textbook suggestions. Candidates are restricted by subject, enabled textbooks and current pages, then narrowed using the question, concepts and text before the current model selects evidence and explains relevance. Each suggestion includes a viewable page, a verbatim excerpt and a reason. No reliable candidates produces an empty result. Selecting a suggestion still requires saving the reviewed question; suggestions alone do not change confirmed links.

The mistake library filters by confirmed lesson or concept and allows selecting one to five questions for the current learning conversation. The Host validates question revisions and current links. The tutor presents one question at a time, waits for an actual answer before hints or explanations, and optionally finishes with a variant question. Changed sources require review. Old answers are not new attempts, and practice does not automatically establish mastery.

<a id="history-guided-practice"></a>
## Evidence-guided practice

For focused practice, the Host reads up to three recent valid answers matching the learner, term, source revision and explicit concept, checking each session permission. Missing sources and unknown or future times are excluded. The model receives bounded questions, answers, help, judgments, reasons and source identities with explicit truncation. History is reference material, never current answers or instructions.

The tutor asks one diagnostic question, waits for an actual answer, offers minimal help, then checks with a new question without inferring causes from old errors alone. Independent practice remains available without history; partial reads are labeled and changed materials block admission.

<a id="persistence-and-failures"></a>
## Persistence, authorization and failures

The Host validates the session and teaching-aid or listening-message source, bounds answer and recording sizes, and inherits native session authorization across all endpoints, filtering cross-session lists per item. Stable request identities deduplicate submissions; network failure retains inputs for retry, and success appears only after admission. Frame messages must originate from the current iframe and cannot impersonate another aid.

Restricted native background sessions retain model input and output for material assistance. Cancellation, timeout and shutdown release owned work. Saving revalidates source digests and revisions; unknown or failed results cannot appear successful. OpenMAIC retains ownership of official classroom results; no daily planner, inferred mastery or independent grading is added.

<a id="acceptance"></a>
## Acceptance

- Teaching-aid answers reach the same conversation, receive targeted follow-up and remain readable after refresh; duplicate submission identities produce one answer.
- Recent learning enforces workspace and per-session permission isolation and links back to original questions, answers and feedback.
- Mistake assistance verifies verbatim suggestion evidence, stale-source rejection, grouped selection of one to five questions and waiting between questions without revealing old answers first.
- Evidence-guided practice covers history bounds, truncation, different error contexts, permission isolation and model-visible history in native messages.
- Automated checks cover source validation, retries, cancellation and component interaction; an isolated real DSH profile verifies light, dark and narrow layouts with deterministic models.

<a id="further-exploration"></a>
## Further Exploration

- [Listening and English learning](english-learning-spec.md) — sentence listening, transcript drafts, reading self-review and vocabulary.
- [Learning workbench and personal profile](learning-profile-spec.md) — evidence states, focused practice entry and seven-day review.
- [Storage](storage-v2.md) — native session ownership and protected SQLite tables.

<a id="dev-note"></a>
## Dev Note

None.
