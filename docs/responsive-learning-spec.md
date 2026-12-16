---
description: "Three-tier learning responsiveness, single-step feedback, local deterministic practice runner, fast/main model routing, and multi-step practice packs."
---

# Responsive Learning Flow Spec

English | [中文](responsive-learning-spec.zh.md)

## Summary

Learning interactions are split into three tiers based on whether deep model reasoning is genuinely needed: zero-wait local deterministic practice, reduced-round-trip conversational tutoring with background prefetching, and on-demand escalation for deep diagnosis. Every optimization preserves actual learner evidence, independent-attempt-first scaffolding, and no fabricated mastery, reducing latency while improving focus and tutoring precision.

## Contents

- [Quality Guardrails and Three Tiers](#tiers)
- [Eliminating Hidden Dialogue Round Trips](#dialogue-latency)
- [Local Deterministic Practice Runner and Direct Evidence](#local-practice)
- [Background Prefetch and Fast/Main Model Routing](#fast-model-prefetch)
- [Multi-Step Practice Packs](#practice-pack)
- [Acceptance](#acceptance)
- [Further Exploration](#further-exploration)
- [Dev Note](#dev-note)

<a id="tiers"></a>
## Quality Guardrails and Three Tiers

All latency optimizations enforce four non-negotiable learning guardrails:

- Only actual learner submissions (text, expressions, scratchpad work images, or recordings) become learning evidence; audio-only submissions always remain `outcome: 'unknown'`, and pronunciation, handwriting, or mastery scores are never fabricated.
- Scaffolding follows independent attempt → minimal hint → explanation → transfer consolidation; any correct answer after opening a hint records `hint: 'assisted'`, while only unassisted correct answers record `hint: 'independent'`.
- Open-ended diagnosis and Socratic reasoning are never downgraded: handwritten work diagnosis, complex math word problems, root-cause error analysis, writing revision, reading synthesis, and role-play continue to run on the model.
- Existing listening and recitation cards embedded in historical chat messages stay readable, and all added storage and settings remain backward-compatible.

The twelve `TutoringSelection` activities map to three tiers:

- **Tier A (zero-model startup and sentence self-review)**: `audio` (listening) and `recitation` (Chinese/English reading and tiered recitation) open directly in the local workbench practice view without sending an opening message to the model; learners can escalate any sentence to the tutor on demand.
- **Tier B (local deterministic practice runner + on-demand AI escalation)**: English vocabulary (`listen-phonics`, `spell`), Chinese wordbook (`recognize`, `dictate`), math notebook (`recall`), and first-attempt mistake redos (`mistake`, `mistakes`) open instantaneously with progressive local hints, deterministic checking, and direct evidence persistence. Open-ended modes (`context` sentences, Chinese `sentence` writing, math `flaw`/`apply`) plus wrong answers, handwritten work images, or explicit "Ask tutor" clicks escalate into the main conversation with full context.
- **Tier C (low-latency model tutoring)**: `passage`, `math-example`, `math-variant`, `roleplay`, and `writing` remain conversational, accelerated by removing serial round trips, attaching images on demand, optional fast-model routing, and multi-step practice packs.

<a id="dialogue-latency"></a>
## Eliminating Hidden Dialogue Round Trips

1. **Single-step formative feedback**: When `answerTutoring` admits a learner submission, the Host directly inlines the allowed `concepts`, `targets`, `submittedTargetId`, and `audioOnly` bounds into the prompt context. After responding, the model records the assessment in one `study_learning_feedback` call instead of inspecting first and writing second. All server-side validations remain strict, and inspect-only calls remain supported for older turns.
2. **Removing first-turn double skill loading**: Core Socratic teaching rules, answer-submission contracts, and single-step feedback rules are embedded concisely in the `student` preset system prompt so tutoring starts immediately without two serial skill-loading turns. The `openmaic-teach` and `openmaic-render` skills remain available for deeper reference.
3. **On-demand page images**: Text-centric Chinese and English `passage` turns send confirmed Markdown without attaching up to eight full-page images by default; math lessons, examples, variants, role-play illustrations, picture-based writing, and mistake crops retain image attachments. Grouped mistakes attach the active first-item crop to prevent context bloat.

<a id="local-practice"></a>
## Local Deterministic Practice Runner and Direct Evidence

The Host adds a `practice_attempts` SQLite table under `studentRecords` and a scoped Remote method `student.practice` supporting three actions:

- `prepare`: Validates observed textbook, notebook, mistake, or audio revisions and returns all structured items, normalized answer rules, progressive local clues, and audio/segment metadata in one call without invoking any model.
- `record`: Accepts an idempotent `requestId` and actual learner submission, re-validates source revisions, runs server-side deterministic verification on objective items (reusing `exams/scoring.ts`, `exams/math-check.ts`, and text diffing), forces audio-only entries to `outcome: 'unknown'`, and persists the attempt.
- `prefetch-variant`: While the learner is independently redoing a mistake locally, optionally generates one transfer variant in a background isolated session cached in memory without persisting any formal record until the learner actually submits an attempt; cancels and discards immediately if abandoned.

Persisted `practice_attempts` rows feed into `StudentProfile.evidence()` with `source: 'practice'`, automatically updating profile statistics, topic recommendations, vocabulary/wordbook/math-notebook/mistake review states, and growth rewards; the profile filter adds a "Quick practice" source label.

The client workbench adds a local `PracticeRunner` view:

- Reuses existing `ListeningPractice` and `RecitationPractice` components directly for listening and recitation;
- Provides local TTS playback, hidden-term spelling input, three-tier progressive clues (phonics families → first/last letters → textbook sentence cloze), and character-level diff feedback for English vocabulary;
- Provides textbook sentence context audio, recognition self-check, dictation diffing, and the typing-is-not-handwriting reminder for Chinese wordbook items;
- Provides hidden-conclusion self-recall and rational expression equivalence checking for math notebook items;
- Shows confirmed stems, on-demand crops, column-arithmetic inputs, and work-image capture for mistake redos; objective correct answers advance immediately or offer the prefetched transfer variant, while mistakes, open items, or work images escalate into the main conversation with the learner's attempt attached; batch completion summarizes missed items for one-click tutor follow-up.

<a id="fast-model-prefetch"></a>
## Background Prefetch and Fast/Main Model Routing

The Study built-in plugin settings page adds an optional hot-reloaded "Fast interaction model" configuration (`fastModel.provider` and `fastModel.model`, reusing existing DSH providers and credentials without introducing external review services). Leaving either field blank automatically falls back to the active session's main model with no restart required.

The fast model is restricted to low-latency lightweight tasks: background mistake-variant prefetching and lightweight quick checks or hints. Handwritten work diagnosis, complex math derivations, writing revision, exam generation, and paper recognition continue to use the session's main model.

<a id="practice-pack"></a>
## Multi-Step Practice Packs

To avoid rewriting full inline HTML on every simple turn, the OpenMAIC tool set adds a declarative `study_practice_pack` tool delivering 1–5 structured sub-questions (choice, fill, or calculation) with optional normalized answers, up to three progressive local hints, and optional `MathDiagramSvg` parameters.

The client renders practice packs natively without iframes and unlocks one question at a time so later items are never revealed early: clicking "Hint" opens the next local hint in 0 ms and records `assisted`; for objective items, the Client submits source identity and the learner's answer (never grading rules), and the Host rebuilds the question and deterministic check from current materials or the successful practice-pack result in the same session before persisting to `practice_attempts` and returning the verified outcome. Exact retries return the stored receipt before re-reading source material. Confirmed correct answers unlock the next item immediately, while repeated misses or open questions escalate to the main conversation with the learner's attempt. Dynamic visual manipulatives (ten-frames, number lines, geometric dissections) continue to use `openmaic_render` and `openmaic_widget`.

<a id="acceptance"></a>
## Acceptance

- Submit an answer in conversational tutoring and verify the admitted message inlines allowed `concepts` and `targets`, enabling single-call `study_learning_feedback` recording while retaining inspect-only compatibility for legacy turns.
- Open listening, recitation, English vocabulary (listen/spell), Chinese wordbook (recognize/dictate), math notebook (recall), and mistake redo from the workbench; verify zero-model startup and item stepping, persisted `practice` evidence in Profile ("Quick practice") and Rewards, `hint: 'assisted'` after viewing a hint, and `outcome: 'unknown'` for audio-only submissions.
- Miss a local mistake redo or click "Ask tutor" and verify the main conversation receives the confirmed stem, learner attempt, and linked textbook context; verify prefetched transfer variants open immediately after an independent correct redo.
- Save and clear `fastModel` settings in the Study settings page and verify hot-reload and main-model fallback.
- Render a `study_practice_pack` tool call and verify sequential unlock without spoiler leakage, zero-wait local hints, deterministic checking, and evidence persistence.
- Run `pnpm run typecheck`, `pnpm run build`, and `pnpm test` in `plugins/dsh-study`, plus `pnpm run doc-sync` and `pnpm run hygiene` in the parent repository.

<a id="further-exploration"></a>
## Further Exploration

- [Conversational Tutoring Spec](tutoring-spec.md) — teaching-aid answers, recent learning, and history-guided practice.
- [Learning Workbench and Profile Spec](learning-profile-spec.md) — right sidebar layout and real evidence aggregation.
- [Learning Flow Spec](learning-flow-spec.md) — cold-start guidance, mode tiers, and lightweight listening.
- [Learning Companion Spec](learning-companion-spec.md) — companion voice synthesis and contextual guidance.

<a id="dev-note"></a>
## Dev Note

Host implementation lives in `src/student/practice/`, `src/student/fast-model/`, `src/student/remote-service.ts`, `src/student/profile/`, and `src/practice-pack.ts`; client implementation lives in `src/student/client/practice-runner.tsx`, `src/student/client/fast-model-settings.tsx`, `src/student/client/workbench.tsx`, and `src/client/PracticePackCard.tsx`.
