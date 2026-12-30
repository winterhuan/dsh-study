---
description: "Learning workbench navigation, personal profile, evidence-based judgments and seven-day parent review."
---

# Learning workbench and personal profile specification

English | [中文](learning-profile-spec.zh.md)

## Summary

This specification covers the conversation's right learning workbench, personal profile, evidence-based focused practice and seven-day parent review. Home centers on Continue learning, Focused practice and Choose what to learn, alongside compact entries to growth rewards, exams and the vocabulary notebook. Existing OpenMAIC classrooms and interactive learning in the current conversation remain available.

See the current [question, answer and mistake record model](mistakes-exams-rework-plan.md#record-relationships).

## Table of Contents

- [Entry points and navigation](#navigation)
- [Personal profile](#profile)
- [Evidence and judgments](#evidence)
- [Seven-day review](#weekly-review)
- [Data and authorization](#storage)
- [Acceptance](#acceptance)
- [Further Exploration](#further-exploration)
- [Dev Note](#dev-note)

<a id="navigation"></a>
## Entry points and navigation

Today shows unfinished exams and resumable listening, recitation and classrooms first. Suggested lessons, workbook practice, mistake review and focused practice appear when applicable. All courses retains generation status, retries, classroom access and original results. Its count covers the current learner and term, up to 80 catalog entries.

Continue learning shows the most recently opened unfinished classroom. Below it, Interactive courses lists unstarted classrooms newest first. Check progress during generation or retry a failed step when allowed. Choose Start learning to open a classroom. Once the Host verifies the learner and term and returns the link, the classroom moves to In progress. Finish classroom removes it from Today. Replay and result checks in All courses preserve completion. Clear an accidental completion to restore progress from prior opens.

Under Learning profile → Personal details → Textbook progress, select a current lesson per subject, mark it complete or clear its mark. The workspace stores each learner and term separately. A lesson belongs to a subject, textbook, reviewed index revision and lesson ID. Finish lesson updates only that lesson. Classrooms, listening, recitation and practice keep separate progress. Manual marks never contribute grades or evidence of mastery.

Each subject prioritizes the selected lesson, then an unpracticed match for school progress or goals, then the next eligible lesson in the same textbook revision after the most recent completion. Automatic suggestions skip completed lessons, listening or recitation positions and lessons with marked classrooms. Only enabled books with current indexes and confirmed lesson pages qualify. A catalog alone produces no assignment.

Workbook practice picks one lesson per subject with outstanding questions, starting with today’s lesson, a saved position, the last completed lesson or a lesson with recorded activity. Counts cover unsettled questions in the current round of matching ready or draft pages, excluding archived material. Select the entry to open the lesson workbook. Mistake review counts unfinished items in the daily list of up to 12, including matching revisions due from earlier days. Focused practice uses answer evidence independently.

Focused practice recommends one item with its descriptive state and original evidence. Practice sends the reviewed material and a focused objective to the current conversation, where the tutor uses recent same-revision history (see [Conversational tutoring and practice](tutoring-spec.md#history-guided-practice)) to ask a diagnostic question and wait for an actual answer. Choose what to learn opens the sidebar library: textbook → lesson → Generate interactive course / Interactive learning. Listening and mistakes open their corresponding conversational learning flow directly. Home also provides compact entries for the [growth adventure](learning-rewards-spec.md), [exams and quizzes](exams-spec.md) and the [vocabulary notebook](english-learning-spec.md#vocabulary). Material management uses the existing full library.

Back navigation retains the textbook selection, filters and form drafts; the top control returns home. Generation failures, changed material and network errors retain loaded content and offer recovery. Suspended knowledge indexes cannot start new learning; historical courses and evidence remain readable.

<a id="profile"></a>
## Personal profile

The profile has Knowledge, Learning records, Seven-day review and Personal details tabs. Personal details stores a name, grade, school progress, recent goal and parent observations. Observations have a separate label and never become grades; each learner and term can store up to 500. Data is isolated by the workspace's existing learner and term. Saves check a revision; conflicts retain the draft and require explicit review before using the latest revision.

Knowledge entries show the subject, related lesson, state and answer evidence. Only answers with an explicit source association contribute to that concept. Lesson-only evidence stays at lesson level rather than becoming a result for every concept. Old records without a source can still open their original conversation; the system does not guess an association.

<a id="evidence"></a>
## Evidence and judgments

Interactive answers submitted through teaching aids or listening controls retain the original question, actual answer, help information, time, original conversation and material revision. A dedicated tool lets the tutor add a correct / incorrect / unknown formative judgment with a reason to an actual answer in the current conversation, optionally assigning an existing concept from that lesson. The tool cannot fabricate answers or replace an existing judgment; reassessment requires a new actual answer. Unknown help cannot count as independent performance. Ordinary chat text is not automatically recognized as a structured answer; prose feedback, hearing an explanation, opening a classroom and parent observations do not create accuracy scores.

Official classroom results retain original answers, official correctness, original scores and feedback. Missing help information stays unknown. Result synchronization uses the existing OpenMAIC read flow; offline reads can show synchronized records with the cached-result notice. Missing answer times stay unknown. Official results, Study exam results and tutor judgments have separate labels.

The most recent difficulty takes recommendation priority, followed by completion with help, uncertain evidence and review due. One independent correct answer shows improvement only. Consistent performance requires the latest three answers to be independently correct, cover distinct questions and span at least a day. Consistent performance becomes due for review after seven days; other independent success becomes due after one day. Dates use actual elapsed time; repeated submissions or immediate retries of one question do not count as consolidation across days. States are recomputed from original evidence and never claim an unsupported mastery percentage.

<a id="weekly-review"></a>
## Seven-day review

The profile reviews authorized evidence over seven rolling 24-hour days on demand, without model calls or external grade synchronization. Missing or future times and missing materials are excluded. The review shows the answer count, up to three improvements from difficulty or help to independent success on a new question, up to three recurring difficulties and one practice suggestion, each linked to original evidence.

Evidence groups by matching source revision and explicit concept; lesson evidence stays lesson-level. Repeated submissions of one question do not establish recurring difficulty or new-question progress, and unknown help is not independent. Stale sources retain history but disable practice. Empty, insufficient and partial evidence states are distinguished without invented study duration, mastery rates or automatic daily plans.

<a id="storage"></a>
## Data and authorization

Profile fields, parent observations, tutor assessments and the continuation course use the existing protected SQLite store. Original answers remain in native sessions; official results remain attached to courses. Access uses existing Remote authorization. Every cross-session source in the same workspace receives a session permission check. Hidden or inaccessible records cannot contribute to aggregate judgments.

Profile reads do not call a model, generate a course or synchronize external results. The sidebar follows the existing resource stream, stops reading when hidden and clears the old view when switching sessions. Evidence is paginated; read failures identify partial data. New material actions revalidate the index and source. Invalid sources retain historical evidence but cannot start practice.

<a id="acceptance"></a>
## Acceptance

Acceptance covers workbench navigation, existing courses, both lesson modes, listening and mistakes; profile saves and recovery after restart, duplicate submission handling, actual-answer evidence, unknown help, cross-day consistency and review, seven-day review boundaries and question deduplication, classroom result synchronization, empty states, permission isolation, invalid material, conflicts and failure recovery. Run the plugin's type checks, build and tests, then check light and dark themes and narrow sidebars in an isolated real DSH client.

The native projection retains each actual submission and its material identity. Feedback excerpts are capped at 3,000 characters; recent learning returns only the last 20 entries. Persisted projection and aggregation space grow linearly with historical submissions and teaching aids. Each aggregation scans accessible session projections and cached classroom results; it does not add full history to model context. Evidence pages contain 30 entries; the course home limit of 80 cards does not truncate historical evidence.

<a id="further-exploration"></a>
## Further Exploration

- [Conversational tutoring and practice](tutoring-spec.md) — history-guided practice and native submissions.
- [Learning rewards](learning-rewards-spec.md) — growth adventure entries and deduplicated awards.
- [Exams and quizzes](exams-spec.md) — Study paper evidence and correction rules.
- [Listening and English learning](english-learning-spec.md) — listening resume, vocabulary notebook and English profile totals.
- [Storage](storage-v2.md) — protected SQLite tables and ownership.

<a id="dev-note"></a>
## Dev Note

Implementation and verification status comes from source, tests and actual browser acceptance. Publishing and updating daily profiles are outside this specification.
