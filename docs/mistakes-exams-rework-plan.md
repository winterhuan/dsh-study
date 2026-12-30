---
description: "Current relational ownership for textbook questions, workbook practice, papers, answers and mistakes."
---

# Question, answer and mistake records

English | [中文](mistakes-exams-rework-plan.zh.md)

## Summary

Study keeps reusable question content separate from papers, practice sections, attempts and answer evidence. A confirmed mistake points to one reviewed answer. This page describes the current record relationships; user workflows are documented in the [exam specification](exams-spec.md) and [workbook specification](workbooks-spec.md).

## Table of Contents

- [Record relationships](#record-relationships)
- [Paper and attempt behavior](#paper-and-attempt-behavior)
- [Migration](#migration)
- [Dev Note](#dev-note)

<a id="record-relationships"></a>
## Record relationships

```mermaid
erDiagram
    textbooks ||--o{ lessons : contains
    lessons ||--o{ lesson_knowledge_points : teaches
    knowledge_points ||--o{ lesson_knowledge_points : links
    questions ||--o{ question_knowledge_points : maps
    knowledge_points ||--o{ question_knowledge_points : assesses
    papers ||--o{ paper_questions : orders
    questions ||--o{ paper_questions : uses
    attempts ||--o{ answers : records
    questions ||--o{ answers : identifies
    answers ||--o| mistakes : supports
```

The question bank owns reusable question content. Papers own ordered question slots and paper-specific scoring rules. Workbook sections own practice organization. Attempts identify one answering activity; answer rows retain the slot, response, judgment, score and observed question revision. Knowledge links are explicit and may remain pending when a source cannot be identified with confidence.

<a id="paper-and-attempt-behavior"></a>
## Paper and attempt behavior

Papers remain editable. Starting an attempt records its answer slots and maximum points. Editing the current paper does not replace saved answers or correction history. When a question revision or point value changes before submission, the Host requires parent review instead of applying an automatic score. Each confirmed wrong or partial answer can support its own mistake record; repeated errors on one question remain separate evidence.

<a id="migration"></a>
## Migration

The Host migrates supported schema versions 2 through 5 to schema v6 in one immediate SQLite transaction. It validates foreign keys and database integrity before commit. A failed migration rolls back without advancing `user_version`; opening v6 again does not repeat the migration. Unsupported versions are rejected without modifying their records.

<a id="dev-note"></a>
## Dev Note

The record schema and migration are owned by `src/student/records/` and `src/student/exams/`.
