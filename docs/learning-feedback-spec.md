---
description: "Evidence-guided practice, short reading comparisons and a seven-day parent review."
---

# Learning feedback and weekly review specification

English | [中文](learning-feedback-spec.zh.md)

## Summary

This specification defines behavior, data boundaries and acceptance for three extensions using the existing workbench, native answers and protected records.

## Contents

- [Evidence-guided practice](#practice)
- [Reading comparison](#reading)
- [Seven-day review](#weekly)
- [Acceptance](#acceptance)

<a id="practice"></a>
## Evidence-guided practice

The Host reads up to three recent answers matching the learner, term, source revision and explicit concept, checking each session permission. Missing sources and unknown or future times are excluded. The model receives bounded questions, answers, help, judgments, reasons and source identities with explicit truncation. History is reference material, never current answers or instructions.

The tutor asks one diagnostic question, waits for an actual answer, offers minimal help, then checks with a new question without inferring causes from old errors alone. Independent practice remains available without history; partial reads are labeled and changed materials block admission.


<a id="reading"></a>
## Reading comparison

Reviewed segments offer an explicit reading-text check. The Host validates the original message, audio and transcript revision and uses local speech only, with two-minute and 6 MB limits and existing recording/upload formats. Missing models or FFmpeg preserve the recording with recovery guidance; there is no external fallback.

Show reference text, recognition and possible text differences with reference, current and previous recording playback. The learner edits and explicitly confirms recognition; a recording or sentence change invalidates confirmation. Recognition never fills the listening answer or creates pronunciation scores. Submission retains audio, recognition and reviewed text as self-review annotations; audio-only outcomes remain unknown.

Cancellation, timeout, unmount and shutdown cancel checks and clean decoder files. Unsubmitted audio and review drafts are not persisted in the browser and require recording/upload after refresh; only explicit submission creates learning answers.


<a id="weekly"></a>
## Seven-day review

The profile reviews authorized evidence over seven rolling 24-hour days on demand, without model calls or external grade synchronization. Missing/future times and missing materials are excluded. Show answer count, up to three improvements from difficulty/help to independent success on a new question, three recurring difficulties and one practice suggestion, each linked to original evidence.

Group matching source revisions and explicit concepts; lesson evidence stays lesson-level. Repeated submissions of one question do not establish recurring difficulty or new-question progress; unknown help is not independent. Stale sources retain history but disable practice. Distinguish empty, insufficient and partial evidence without invented duration, mastery rates or daily plans.


<a id="acceptance"></a>
## Acceptance

Tests cover history bounds, truncation, different error contexts and authorization; reading formats, decoded-duration limits, local selection, stale segments, failure/cancellation and confirmation invalidation; seven-day boundaries, question deduplication, unknown help, revisions and partial results. Native-message tests check model-visible history and self-review.

Run Study type checks, build, tests and documentation/copy checks; use Ego in an isolated DSH profile to verify entry points, light/dark themes and a narrow sidebar. Record real speech quality separately from deterministic tests.


<a id="dev-note"></a>
## Dev note

2026-12-10: Study type checks, build, the full test suite and subsequent focused regressions were executed successfully. Ego in an isolated DSH verified historical model input, review source links, local English audio recognition and self-review submission, including light/dark themes and a narrow sidebar. Real child-speech accuracy and teaching effectiveness remain unverified. All sixteen documentation checks passed after fixing the parent repository reference scan and Markdown type dependencies.
