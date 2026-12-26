---
description: "Cold-start onboarding, learning-mode hierarchy, classroom result return and lightweight sentence listening."
---

# Learning flow onboarding, mode hierarchy and lightweight listening specification

English | [中文](learning-flow-spec.zh.md)

## Summary

This specification removes three remaining points of friction in Study's everyday learning flow: missing cold-start guidance and direct empty-state actions, ambiguity between in-conversation interactive learning and standalone OpenMAIC course generation along with deep classroom result return paths, and heavy visual density in sentence listening cards for younger learners. All improvements live inside the existing workbench, library, exam and conversation surfaces without introducing automatic daily plans, automatic model calls or fabricated scores.

## Table of Contents

- [Cold-start onboarding and empty-state recovery](#onboarding)
- [Learning-mode hierarchy and classroom return](#mode-hierarchy)
- [Lightweight sentence listening](#lightweight-listening)
- [Constraints and boundaries](#constraints)
- [Acceptance](#acceptance)
- [Further Exploration](#further-exploration)
- [Dev Note](#dev-note)

<a id="onboarding"></a>
## Cold-start onboarding and empty-state recovery

When the workspace has no published, enabled textbook index and no existing courses or recommended profile topics, the right learning workbench home displays a "Get started" card. It summarizes the three preparation steps (import pages and publish the index, pick a lesson or ask directly in chat, optionally add English demonstration audio) and provides a primary button that opens the knowledge library directly on the Manage textbooks tab.

Once at least one enabled textbook has a current index, or an existing course or profile recommendation is present, the onboarding card disappears so everyday learning stays uncluttered. The catalog check runs only while home has no courses or recommendations and stops whenever the workbench is hidden.

Material-dependent empty states provide direct recovery actions rather than dead-end notices: an empty bookshelf offers a button to open Manage textbooks; the sidebar material picker offers a direct action to open Manage textbooks or the knowledge library when no confirmed materials exist outside active search filters; and exam setup offers a direct button to open Manage textbooks when no confirmed textbook index is available.

<a id="mode-hierarchy"></a>
## Learning-mode hierarchy and classroom return

The sidebar's Choose how to learn step clearly distinguishes everyday conversational tutoring from standalone course generation. Interactive learning appears first with a "Recommended · start right away" label explaining that practice begins immediately inside the current conversation. Generate interactive course appears second, explaining that it builds a standalone classroom in a new tab over a few minutes for structured preview.

The knowledge library's lesson inspector mirrors this hierarchy: Learn this lesson is the single primary button with concise recommendation copy, while OpenMAIC course generation sits in a clearly labeled secondary block ("Or generate a full classroom (OpenMAIC)") that retains page selection, demonstration audio selection and optional teaching instructions.

Ready courses marked in progress in the workbench home's Continue learning card provide direct result return controls: alongside the primary Continue classroom button, the card exposes View learning results and Discuss this course. Selecting View learning results loads and renders official results directly in place—preserving cached-result notices, ungraded versus empty states, per-question Discuss actions and profile evidence links—without navigating into the All courses subview first.

<a id="lightweight-listening"></a>
## Lightweight sentence listening

Sentence listening retains both dictation and read-aloud recording as real submission paths while lowering cognitive load for younger learners. A concise prompt states that completing either dictation or a read-aloud recording is sufficient to submit, preventing the impression that both fields are mandatory; the browser-draft retention note sits below the controls instead of crowding the top of the card.

Dictation and read-aloud sections are each labeled optional in distinct containers. Active microphone capture shows a live timer (`Recording mm:ss / 02:00 — click to stop`), stopping cleanly at two minutes and releasing the device. The audio file input resets after each selection so removing a recording allows re-uploading the same file. Switching sentences or toggling between Sentence and Whole mode while unsubmitted text or audio exists shows an inline confirmation bar instead of silently clearing the draft.

Once the current sentence is submitted and more sentences remain, Next sentence upgrades to a primary button to guide smooth progression. Post-submission dictation diffs use the explicit heading "Dictation self-check" to stay distinct from local read-aloud text checks; neither comparison produces a pronunciation score or official grade.

<a id="constraints"></a>
## Constraints and boundaries

Onboarding cards and mode labels are purely presentational and deterministic; they never trigger model calls, course generation or external result polling automatically. Cross-panel jumps reuse the existing reactive route intents while preserving workspace and session authorization boundaries.

Textbook indexes, audio transcripts, sealed exam versions and learning profiles retain all existing human-confirmation and real-answer rules. Suspended or stale indexes cannot start new learning while historical evidence remains readable.

<a id="acceptance"></a>
## Acceptance

Acceptance covers: showing the onboarding card on an empty workspace with one-click navigation to Manage textbooks and hiding it once confirmed textbooks exist; direct recovery buttons from empty bookshelf, sidebar material picker and exam setup; placing interactive learning ahead of OpenMAIC generation in both sidebar and lesson reader; reading official results and launching question discussion directly from the workbench home course card; and sentence listening with either-method guidance, live recording elapsed timer, unsubmitted draft switch protection, primary Next sentence focus after submission, and distinct dictation versus reading self-check labels.

Verification runs the plugin `typecheck`, `build` and `vitest` suite alongside repository `hygiene` and `doc-sync` checks.

<a id="further-exploration"></a>
## Further Exploration

- [Learning workbench and personal profile specification](learning-profile-spec.md) — workbench layout, evidence records and seven-day review.
- [Listening and English learning specification](english-learning-spec.md) — sentence listening, reading checks, vocabulary and English summaries.
- [Conversational tutoring and practice specification](tutoring-spec.md) — teaching-aid answers, mistake practice and history-guided tutoring.
- [Exams and quizzes specification](exams-spec.md) — versioned papers, online attempts and parent review.
- [Knowledge library specification](knowledge-library.md) — bookshelf, guided reading and concept maps.

<a id="dev-note"></a>
## Dev Note

Implementation resides in the workbench, material picker, knowledge library, exam setup and listening components under `src/student/client/`; delivery status follows the source and client tests.
