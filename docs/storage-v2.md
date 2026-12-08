---
description: "Textbook retention, interactive-course persistence and one-time learning-data cutover."
---

# Student storage

English | [中文](storage-v2.zh.md)

## Summary

Student keeps imported textbooks in their existing workspace and database locations. New interactive courses retain the selected material, official generation job and original results. The Host removes superseded learning history once and does not offer backup or restore operations.

## Table of Contents

- [Storage ownership](#ownership)
- [Course durability](#courses)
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

Results retain each provider response ID, question text and options, raw answer, official grade and feedback. Repeated reads merge by response ID and reject changed original answers. Later official feedback can fill an ungraded answer; a read without that review does not erase a saved grade. There is no independent Student grading, mastery calculation, completion marker or separate retake record.

### Short learning activities

Short activities use separate `learning_*` tables in the same protected database. Admission retains exact text, image and audio bytes; checkpoints and immutable answer attempts have revision checks and retry receipts. An answer and its pending conversation delivery commit atomically. Recovery reconciles the delivery identity against the native session log before sending again. Tutoring feedback and explicit parent confirmation do not overwrite official course results or source mistakes.

Transcripts bind text and segment times to an audio hash. Editing creates a new draft revision; activities keep the admitted version. Suggestions derive from retained attempts and explicit listening events rather than a second mastery record. This addition does not rerun the legacy cutover or delete existing records.

<a id="cutover"></a>
## Cutover

When `interactive-course-cutover` is absent, the Host clears old course, question, study-attempt, submission, response, assessment and review-receipt rows. It retains learner settings and all textbook metadata and files. Legacy tables remain only to recognize the installed v2 schema; new classroom writes use `interactive_courses`.

The same cutover removes the database sibling `backups/` and the workspace’s `.study/backups`, `blocks`, `plans`, `worksheets`, `archives`, `requests`, `course-sources`, `activity-context`, `cleanup`, `state.json`, `v1-original.json`, `collections.json`, `openmaic-lessons.json`, legacy OpenMAIC cookie/header and generation-response files, and numbered `state.json.bak-*` files. It does not follow a symbolic `.study` directory or remove unrelated operational backups.

The marker is committed only after cleanup and integrity checks complete. An interrupted cleanup can run again. Subsequent startup preserves new courses and results. Earlier incompatible database versions are refused unchanged; in-place downgrade is unsupported.

<a id="further-exploration"></a>
## Further Exploration

- [Package guide](../README.md) — course creation, authorization and limits.
- [Textbook records](../src/student/records/textbooks.ts) — file metadata and chapter ownership.

## Dev Note

None.
