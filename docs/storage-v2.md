---
description: "Protected per-workspace SQLite ownership, relational learning records and transactional migration to schema v6."
---

# Student storage

English | [中文](storage-v2.zh.md)

## Summary

Study stores structured learning records in one protected SQLite database per canonical workspace. Textbook media and confirmed lesson content remain in the workspace, and conversations and teaching aids remain in native DSH sessions. The database uses schema version 6.

## Table of Contents

- [Storage ownership](#ownership)
- [Record model](#records)
- [Migration to v6](#migration)
- [Backup and downgrade](#backup)
- [Further Exploration](#further-exploration)

<a id="ownership"></a>
## Storage ownership

The [record store](../src/student/records/store.ts) opens `$DSH_HOME/student-records/<workspace-hash>/records.sqlite` for a canonical workspace; the default home is `~/.dsh`. Normal Agent writes cannot reach this path. The Host checks workspace ownership, sandbox policy and observed record revisions. SQLite uses foreign keys, WAL and full synchronous commits.

Textbook metadata, reviewed directories, lessons, knowledge relations, page content and file identities are stored in SQLite. Original images, confirmed Markdown and other media remain under `.study/textbooks/`. Textbook replacement journals recover interrupted single-file edits; they are not database backups.

Native DSH sessions own conversation messages, attached materials and teaching aids. Study does not copy those messages into its learning tables.

<a id="records"></a>
## Record model

The Host stores each durable fact with its owning domain and relationships. Textbook audio references shared file records; transcript segments and word timings reference an audio revision. Interactive courses reference selected textbook pages and audio while retaining external job identity and official classroom results.

Questions are shared by the question bank, workbook practice and papers. Papers and workbooks store ordered question references. Attempts and answers preserve activity identity, answer state, observed question revision and maximum points. Mistakes reference individual answers, so separate wrong attempts remain separate evidence. Correction history, knowledge-point links and sync revisions remain independently queryable.

Learning profiles, lesson and course progress, assessments, daily and periodic check-ins, reading entries, notebook entries and reward receipts are stored separately. Derived mastery summaries, due queues and dashboard suggestions are computed from evidence rather than saved as duplicate aggregates.

<a id="migration"></a>
## Migration to v6

Opening an empty database initializes schema v6. Opening a supported schema version 2, 3, 4 or 5 runs the migration from the Host inside one immediate SQLite transaction. Migration preserves supported textbook, course, workbook, question, attempt, answer, mistake, profile and review data while moving it to relational records. Stable paper identities keep old attempt and receipt references resolvable.

The Host verifies foreign keys and SQLite integrity before setting `user_version` to 6 and committing. If decoding, validation or a constraint fails, the transaction rolls back and the database version remains unchanged. Reopening a v6 database does not repeat the migration. Unsupported versions are rejected without modifying their records; downgrade is not supported.

<a id="backup"></a>
## Backup and downgrade

Study has no in-app backup, restore or downgrade workflow. Keep an external backup of the database and its workspace-owned textbook files before deploying a build that performs the migration. A successful migration changes the database forward to v6; do not use an older package against it.

<a id="further-exploration"></a>
## Further Exploration

- [Package reference](../README.md) — installation, model interaction and package limitations.
- [Textbook records](../src/student/records/textbooks.ts) — textbook file metadata and content ownership.
- [Learning profile](learning-profile-spec.md) — evidence-derived states and authorization.
- [Exams and quizzes](exams-spec.md) — editable papers, attempts, Phone return and parent review.

## Dev Note

Schema creation and migration are owned by `src/student/records/` and the domain stores under `src/student/`.
