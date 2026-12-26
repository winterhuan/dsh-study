---
description: "Textbook retention, protected SQLite tables, interactive-course persistence and one-time cutover."
---

# Student storage

English | [中文](storage-v2.zh.md)

## Summary

Student keeps imported textbooks in their existing workspace and database locations, and stores interactive courses, audio transcripts, mistakes, learning profiles, rewards, vocabulary and Study exams in one protected SQLite database per workspace. The Host removes superseded v1 learning history once and does not offer backup or restore operations.

## Table of Contents

- [Storage ownership](#ownership)
- [Course durability](#courses)
- [Learning records and exams](#learning-data)
- [Cutover](#cutover)
- [Further Exploration](#further-exploration)

<a id="ownership"></a>
## Storage ownership

The [record store](../src/student/records/store.ts) opens one SQLite database per canonical workspace at `$DSH_HOME/student-records/<workspace-hash>/records.sqlite`, defaulting to `~/.dsh`. Ordinary Agent writes cannot reach it. The Host checks workspace ownership, sandbox policy and observed record revisions. SQLite uses foreign keys, WAL and full synchronous commits.

Imported book, page, directory and file metadata retain their existing tables. Original images, confirmed Markdown and cropped assets remain under `.study/textbooks/`. Textbook correction uses a replacement journal and retained previous bytes to recover an interrupted write; this protects a single edit and is not a learning-backup feature.

<a id="courses"></a>
## Course durability

`interactive_courses` stores one admitted course per native session and request ID. Its admission records the selected index revision and pages; source text and converted page images are saved before any external submission. A retried request with a different input hash is rejected. A profile is optional; an unprofiled workspace has a stable default owner.

The saved job binds the original Student owner, official account and service origin. Accepted jobs resume by polling. A definite refusal permits an explicit retry on the same course. A lost submission response retains an unknown outcome and prevents another submission. Question captures preserve original classroom identity.

Results retain each provider response ID, question text and options, raw answer, official grade and feedback. Repeated reads merge by response ID and reject changed original answers. Later official feedback can fill an ungraded answer; a read without that review does not erase a saved grade. Student does not grade independently, compute mastery or create a separate retake record. The profile stores classroom and lesson progress separately. Older profiles recover active classrooms from opening timestamps and the last opened classroom. Completion takes precedence. Result synchronization leaves progress unchanged.

<a id="learning-data"></a>
## Learning records and exams

The native DSH session stores conversational tutoring messages, attached materials and teaching aids. Protected SQLite tables store the structured Study state owned by the Host:

- **Audio and transcripts**: `textbook_audio` stores lesson demonstration audio metadata; `learning_transcripts` binds sentence text and timing revisions to the audio digest; `learning_receipts` deduplicates assistance requests.
- **Mistakes**: `mistake_current` and `mistake_clock` store current confirmed mistake records, textbook links and monotonic revisions without retaining deleted history.
- **Profile and rewards**: `learning_profiles` and `learning_assessments` store learner details, parent observations and tutor judgments; `learning_rewards` and `learning_reward_receipts` store adventure theme progress, family agreements and deduplicated growth receipts.
- **Vocabulary, Chinese wordbook and math notebook**: `vocabulary_entries` and `vocabulary_receipts` store English vocabulary and retry receipts; `chinese_wordbook_entries` and `chinese_wordbook_receipts` separately store Chinese wordbook entries (category, optional pinyin, meaning, sources and revision) and retry receipts; `math_notebook_entries` and `math_notebook_receipts` separately store math formula/method notebook entries (category, expression/key point, example, note, sources and revision) and retry receipts. Changed source pages do not delete entries; deletion is permanent.
- **Study exams**: `exam_papers`, `exam_versions`, `exam_attempts`, `exam_photos`, `exam_transcriptions`, `exam_generations`, `exam_corrections`, `exam_hints` and `exam_operations` store versioned papers, online and paper attempts, uploaded photos, parent confirmations and correction history separately from OpenMAIC classroom grades.

<a id="cutover"></a>
## Cutover

When `interactive-course-cutover` is absent, the Host clears old course, question, study-attempt, submission, response, assessment and review-receipt rows. It retains learner settings and all textbook metadata and files. Legacy tables remain only to recognize the installed v2 schema; new classroom writes use `interactive_courses`.

The same cutover removes the database sibling `backups/` and the workspace’s `.study/backups`, `blocks`, `plans`, `worksheets`, `archives`, `requests`, `course-sources`, `activity-context`, `cleanup`, `state.json`, `v1-original.json`, `collections.json`, `openmaic-lessons.json`, legacy OpenMAIC cookie/header and generation-response files, and numbered `state.json.bak-*` files. It does not follow a symbolic `.study` directory or remove unrelated operational backups.

The marker is committed only after cleanup and integrity checks complete. An interrupted cleanup can run again. Subsequent startup preserves new courses and results. Earlier incompatible database versions are refused unchanged; in-place downgrade is unsupported.

<a id="further-exploration"></a>
## Further Exploration

- [Package guide](../README.md) — course creation, authorization and limits.
- [Textbook records](../src/student/records/textbooks.ts) — file metadata and chapter ownership.
- [Learning workbench and personal profile](learning-profile-spec.md) — evidence derivation and session permission checks.
- [Exams and quizzes](exams-spec.md) — sealed paper versions, confirmation transactions and corrections.

## Dev Note

None.
