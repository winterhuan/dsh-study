---
description: "Answer identity and assessment reliability, per-item attribution, activity-stream separation, cross-session continuity, school-progress alignment, mistake consolidation lifecycle and parent overview specification."
---

# Learning reliability, cross-session continuity and parent companionship specification

English | [中文](learning-continuity-spec.zh.md)

## Summary

This specification closes the major continuity gaps across Study's tutoring, exams, mistakes, subject notebooks and companion surfaces in five areas: resilient material binding and assessment reliability, explicit per-item attribution with activity-stream separation, cross-session continuation and clear home prioritization, session closure with school-progress alignment and derived mistake consolidation states, and a consolidated parent overview. All behavior builds on the existing protected SQLite store, native session projection, workbench, knowledge library and exams surfaces without introducing forced daily plans, silent background model calls, automatic external classroom syncing or fabricated mastery scores.

## Table of Contents

- [Material binding and assessment reliability](#assessment-reliability)
- [Per-item attribution and activity streams](#attribution-and-streams)
- [Cross-session continuity and home prioritization](#continuity-and-home)
- [Session closure, school progress and mistake consolidation](#closure-and-consolidation)
- [Parent overview](#parent-overview)
- [Constraints and boundaries](#constraints)
- [Acceptance](#acceptance)
- [Further Exploration](#further-exploration)
- [Dev Note](#dev-note)

<a id="assessment-reliability"></a>
## Material binding and assessment reliability

Ordinary chat ends feedback collection for the previous answer and preserves the active material. Each teaching aid and plain-text turn keeps its source when the learner switches lessons. The Host rejects a plain-text submission if its turn or binding is missing. Unbound teaching-aid answers carry no feedback request and produce no recovery task.

Source-bound conversation answers carry an `assessed` flag. The Host filters unsaved assessments separately from recorded `unknown` outcomes before pagination. Recovery waits for the original session to open and fills its composer with an editable draft containing the `attemptId`. Only the user can send it.

`study_learning_feedback` no longer blocks assessing a historical actual attempt when the textbook index has since changed, falling back to an empty concept list. Both `openmaic-teach` and the tool contract document the inspect-first workflow, the audio-only `unknown` rule and per-item target attribution. When a conversation has an active learning material and an assistant turn asks a follow-up question in plain text without rendering a teaching aid, the turn tail offers a collapsed explicit "Write my answer or observation" form while preserving the rule that ordinary chat messages never become structured grades automatically.

<a id="attribution-and-streams"></a>
## Per-item attribution and activity streams

Both `TutoringAnswer` and `LearningAssessment` validate an optional `targetId` against the selected mistake or notebook entry IDs. `study_learning_feedback` returns `targets` and `submittedTargetId`. A judgment must respect the submitted target. Deleted entries retain their IDs for historical assessment and drop out of future batches.

When a grouped mistake answer carries a matching `targetId`, profile derivation attributes it to the corresponding single-mistake topic with an actionable single-mistake selection and includes it in both single-mistake and grouped practice history. Without a `targetId`, grouped mistake answers aggregate under their lesson/concept mistake group (checking current question revisions) instead of fragmenting into unselectable per-answer topics.

All three notebooks use the selected `targetId` to attribute evidence to one entry. Legacy records with missing or invalid IDs fall back to single-entry or text matching.

Specialized activities without an explicit `conceptId` (demonstration-audio listening, recitation, role-play, writing coaching and the three subject notebooks) derive into separate activity-stream topics keyed by `activityKind` while retaining their original `selection`. Audio-only attempts therefore never pull an already-correct lesson topic back into "Needs verification", and focused practice preserves the original activity mode instead of collapsing into generic passage practice. Confirmed supplemental lessons (word lists, chants, appendices) likewise produce actionable activity topics. Home recommendations prioritize weak, assisted, non-audio-only uncertain and review topics ahead of recorded audio-only uncertain items.

<a id="continuity-and-home"></a>
## Cross-session continuity and home prioritization

Listening and recitation restore the position and completed segments from the current session, then from the same workspace. Recitation also restores the mask mode. Legacy positions without a workspace stay in their original session. Completion clears the matching position across the workspace and updates the workbench and companion. Opening a previous recitation alone creates no position.

Profile reads reuse the existing cross-session native projection and exam store under per-session authorization to return recent conversational activities (with direct original-session links), in-progress and awaiting-review exam summaries, and classroom open versus result-sync timestamps. Workbench home surfaces active exams, listening or recitation resume, active classrooms with a non-automatic "results pending review" reminder when opened after the last result read, recent conversational activities and focused practice with clear primary actions.

Companion idle guidance places onboarding and active learning tasks ahead of pending reward claims: cold-start textbook import ranks first, followed by in-progress exams, listening or recitation resume, classrooms marked in progress, focused practice and finally pending growth marks.

The knowledge library and sidebar listening list aggregate workspace audio files missing reviewed transcripts (none, draft or stale), and the library provides a consolidated pending-transcripts list that jumps straight to the target lesson and expands the transcript editor directly.

<a id="closure-and-consolidation"></a>
## Session closure, school progress and mistake consolidation

The workbench provides a link to learning records and summarizes all authorized answers in the current session before pagination. Every answer counts once as independently correct, correct with help, difficult or pending. Correct answers with unknown assistance count as pending. The summary runs locally. `openmaic-teach` guides the tutor through session closure.

Personal profile `progress` (school progress) and `goal` (learning goal) inform deterministic recommendation tie-breaking and tutoring context: among topics of equal priority, those matching progress or goal keywords rank first; when no urgent focus topic exists, workbench home offers a gentle "Continue along school progress" suggestion labeled as coming from profile details; and tutoring prompts pass non-empty progress and goal fields as read-only background context explicitly excluded from grading.

Profile reads derive a deterministic consolidation stage for each confirmed mistake from authorized single and attributed grouped attempts: `unknown` maps to "Needs redo", `weak`/`assisted`/`uncertain` map to "Needs correction", `progress`/`review` map to "Due for cross-day check", and `stable` maps to "Consolidated across days". The mistake bookshelf displays these derived badges and filters by stage without offering manual "mastered" checkboxes.

<a id="parent-overview"></a>
## Parent overview

The learning profile adds a "Parent overview" tab collecting read-only parent action items and direct links in one place: Study exams awaiting review or missing pages (jumping to exam review), open mistake intake batches and unconfirmed candidates (jumping to the mistake bookshelf), unconfirmed textbook pages and demonstration audio missing reviewed transcripts (jumping to textbook management or the target audio), conversation attempts with unsaved assessments (jumping to original session draft recovery), plus quick links to the seven-day review, parent observations and family reward agreements. All counts are deterministic and respect per-session authorization.

<a id="constraints"></a>
## Constraints and boundaries

Recommendation ranking, session summaries, mistake consolidation stages and the parent overview are purely deterministic; they never trigger background model calls, automatic OpenMAIC result polling or mandatory daily plans.

Ordinary chat messages continue not to become structured attempts automatically; audio-only attempts retain `unknown` outcomes without pronunciation scores; and existing tutor assessments remain immutable, permitting explicit recovery only when no assessment was saved.

<a id="acceptance"></a>
## Acceptance

Acceptance covers: retaining bound material across ordinary chat follow-ups so subsequent teaching-aid submissions succeed in `study_learning_feedback`; omitting feedback instructions for genuinely unbound free-form chat; distinguishing "Assessment not saved" from "Recorded · needs verification" with explicit draft recovery in the original session; providing a collapsed formal-answer form on plain-text follow-up turns; attributing grouped mistakes and batch notebook reviews via `targetId` across review states, practice context and recommendations; separating specialized activity streams from lesson topics including supplemental pages so audio-only practice does not regress lesson status; cross-session listening and recitation resume, home exam todos, recent activities, classroom result reminders, session summaries and school-progress suggestions; companion guidance ordering learning tasks ahead of pending rewards; consolidated pending-transcript review entry in the library; derived mistake consolidation badges and filters; and the consolidated parent overview tab.

Verification runs the plugin `typecheck`, `build` and `vitest` suite alongside repository `hygiene` and `doc-sync` checks.

<a id="further-exploration"></a>
## Further Exploration

- [Learning flow onboarding, mode hierarchy and lightweight listening specification](learning-flow-spec.md) — cold-start onboarding, mode hierarchy and lightweight listening cards.
- [Learning workbench and personal profile specification](learning-profile-spec.md) — workbench navigation, evidence derivation and seven-day review.
- [Conversational tutoring and practice specification](tutoring-spec.md) — native answer submission, grouped mistakes and history-guided practice.
- [Listening and English learning specification](english-learning-spec.md) — sentence listening, transcript drafts and vocabulary notebook.
- [Exams and quizzes specification](exams-spec.md) — sealed exam versions and parent review transactions.

<a id="dev-note"></a>
## Dev Note

`src/student/tutoring/` and `src/student/remote-service.ts` bind submissions. `src/student/profile/` aggregates the three notebooks, `src/student/records/courses.ts`, `src/student/exams/store.ts` and `src/student/mistakes/store.ts`. `src/client/shell.ts` carries teaching-aid targets. `src/student/client/` owns the views and `assets/openmaic-teach.md` guides tutoring.
