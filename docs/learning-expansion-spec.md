---
description: "Interaction and acceptance specification for recent learning, sentence drafts, and linked mistake practice."
---

# Learning continuity and material assistance specification

English | [中文](learning-expansion-spec.zh.md)

## Summary

Scope covers the Study sidebar, audio transcript editor, and desktop mistake library. Learners can revisit actual answers, resume listening, generate transcript drafts, and select practice questions after confirming textbook links.

## Contents

- [Recent learning](#recent)
- [Transcript drafts](#transcript)
- [Mistake links and practice](#mistakes)
- [Consistency and acceptance](#acceptance)

<a id="recent"></a>
## Recent learning

The sidebar orders recent learning records from the same workspace and sessions accessible to the current user. Each entry includes excerpts of the material, original answer, and assistant feedback, with access to the original conversation for complete teaching aids and attachments. Records index native messages without creating separate grades. Older messages without structured material identities link to their conversation without guessing textbooks or concepts. The index can be rebuilt from native logs and bounds retained summaries; further content remains available in the original conversation.

Listening saves the current sentence and text draft in this browser, isolated by session, source message, recording, and transcript revision. Refresh restores them; failed submissions reuse their request identity. The Host conversation confirms submitted status. Changed transcripts retain old text for copying and require sentence reselection. Unsubmitted audio is not persisted in browser storage; leaving warns the learner. Submitted recordings remain playable in the original conversation.

<a id="transcript"></a>
## Transcript drafts

The audio editor offers Generate sentence draft. The Host sends the original recording and confirmed textbook vocabulary to a user-configured OpenAI-compatible speech transcription endpoint that returns actual segment timestamps; it does not estimate timing from text length. Every sentence requires review. Missing configuration or invalid timestamps produce an error while manual editing remains available. Generation may incur service charges and runs only on an explicit click.

Configuration uses `speech.baseUrl` (empty by default, disabled), `speech.apiKeyRef` (default `STUDY_SPEECH_API_KEY`), and `speech.model` (default `whisper-1`). The endpoint must support `/audio/transcriptions` with `verbose_json` and `timestamp_granularities[]=segment`, over HTTPS or loopback HTTP. `assistanceTimeoutMs` defaults to 120000 milliseconds. DSH resolves credentials without writing them to task history.

Generated output is saved only as a draft. Each sentence supports preview, setting start and end from the player position, and text editing; publication requires review. Times must be ordered, non-overlapping, and within the recording duration. Generation cannot overwrite concurrent manual edits; failure preserves the existing draft. Repeating a successful request returns its saved result without another model call.

<a id="mistakes"></a>
## Mistake links and practice

The association step offers at most three suggestions. Candidates are restricted by subject, enabled textbooks, and current pages, then narrowed using the question, concepts, and text before the current model selects evidence and explains relevance. Each suggestion includes a viewable page, a verbatim excerpt, and a reason. No reliable candidates produces an empty result. Selecting a suggestion still requires saving the reviewed question; suggestions alone do not change confirmed links.

The mistake library filters by confirmed lesson or concept and allows selecting one to five questions for the current learning conversation. The Host validates question revisions and current links. The tutor presents one question at a time, waits for an actual answer before hints or explanations, and optionally finishes with a variant question. Changed sources require review. Old answers are not new attempts, and practice does not automatically establish mastery.

<a id="acceptance"></a>
## Consistency and acceptance

New endpoints inherit native session authorization and filter cross-session lists per item. Restricted native background sessions retain model input and output. Cancellation, timeout, and shutdown release owned work. Saving revalidates source digests and revisions; unknown or failed results cannot appear successful. OpenMAIC retains ownership of official classroom results; no daily planner, inferred mastery, or independent grading is added.

Acceptance covers restoring sentence three and its draft after refresh, one answer per retry identity, workspace and permission isolation, question-answer-feedback review, manual correction and confirmation of generated drafts, missing speech configuration or valid timestamps, cancellation and concurrent edits, verbatim suggestion evidence, stale-source rejection, grouped question selection, and waiting between questions. An isolated real DSH checks light, dark, and narrow layouts. Deterministic models verify behavior; real speech alignment quality is recorded separately.

## Dev note

This document defines acceptance targets for this implementation; completion is established by executed tests and browser evidence.
