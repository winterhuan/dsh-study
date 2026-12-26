# Mistake Notebook, Exams, and Synchronized Practice Rework Plan

English | [中文](mistakes-exams-rework-plan.zh.md)

## Goal

Clarify ownership and workflows across school papers, the mistake notebook, and synchronized practice, with the notebook as the main refactoring focus. A completed school paper is imported and reviewed once. The complete paper remains available, and each mistake points to its question and answer evidence on that paper. Synchronized practice remains organized around textbook pages and exercise progress, then uses the shared mistake entry point.

## Confirmed product decisions

- A school paper is an exam record. It owns the complete material, questions, answers, and review results.
- School-paper intake and mistake review share one import, transcription, and review flow. Parents do not re-enter mistakes after recording the full paper.
- The notebook owns confirmed error events and their later correction, redo, and consolidation records. A mistake links to its source question by stable identity. Automatic merging requires the same source identity and never relies on similar wording.
- First response, corrected response, and the currently visible answer are distinct facts. If the first response was not recorded or cannot be verified in the source image, it is saved as unknown or unrecorded. It is never inferred from the corrected response or red marks.
- A later correct correction does not erase evidence of an earlier error. Marking can support that an error occurred, but cannot supply a missing first response.
- In synchronized practice, an empty answer usually means not attempted and does not automatically become a mistake. Only a reviewed error creates a mistake association.
- When no textbook concept can be reliably linked, the item remains unlinked. It does not fall back to an arbitrary first concept.

## Current boundaries and problems

Mistake records currently center on a prompt, one answer, a reference answer, and a confirmation state. Workbook and exam flows create or update mistakes in their own storage paths, while photo-based entry has a separate intake batch. Source identity, learner answers, grading evidence, and later practice history therefore have inconsistent representations.

In workbook recognition, `response` means the answer currently visible. If a learner corrected an answer after teacher marking and the first response was never retained, this field cannot be treated as the first response. The current mistake schema has no explicit meaning for “first response unknown, corrected response visible, marking evidence present.”

Exam records already hold answers and regrade history, but school-paper import is still documented as unsupported. Mistake writes are split across exam, workbook, and mistake services, leaving unclear ownership for collection, withdrawal, duplicate recognition, and regrading.

## Proposed domain model

```text
ExamPaper
  └── ExamQuestion
       └── ExamAttempt
            ├── AnswerEvidence
            ├── CorrectionEvidence (explicitly unknown when absent)
            └── Review
                 └── MistakeLink
                      └── MistakePractice

WorkbookPage
  └── WorkbookQuestion / WorkbookAttempt
       └── Review ── MistakeLink
```

At the concept level, question sources, answer evidence, review results, and mistake collection are shared. Implementation first reuses the existing exam attempt/review and workbook page models. It does not immediately create a system-wide question bank or require every existing record to move into new tables.

A mistake is an association to a reviewed error event and its stable source. The notebook may group repeated errors on one question in its list, while its detail retains every attempt and review event. When a parent regrades one event as correct, that event's active mistake association is withdrawn and its correction history remains. Other attempts are unchanged.

## Intake and review flow

```text
Upload school-paper photos
  → Create one paper and its page order
  → Transcribe questions, currently visible answers, marking, and corrections
  → Parent checks transcription and judgment against the source
  → Save the complete paper attempt result
  → Create mistake links for confirmed errors to the paper question and attempt
```

Question-level records distinguish:

- Prompt and structured subquestions or blanks.
- Student answers verifiable in the current source image. An unreadable area or missing first response stays unknown.
- Visible corrected answers, when distinguishable from the first response.
- Teacher marks and their image regions.
- Final parent review and regrade history.
- Reference answer and textbook concept association. Unsupported values remain empty.

Equality between the currently visible answer and the reference answer alone cannot remove a mistake. If the paper shows a correction or an explicit incorrect mark, retain the error event and mark the first response unavailable. If the marking itself is uncertain, keep the item pending review and do not collect it automatically.

## Responsibility by module

| Module | Owns | Does not own |
| --- | --- | --- |
| Exams | Complete paper material, question order, versions, one attempt, answer evidence, parent review, and regrades | A separate mistake lifecycle |
| Mistake notebook | Grouping confirmed errors, source navigation, error categories, corrections, original-question redo, and consolidation history | Overwriting original answer evidence or merging by similar wording |
| Synchronized practice | Workbooks, logical pages, textbook lesson links, not-started/resume/redo progress | Treating blank answers as mistakes or copying source-less mistakes |
| Mistake service | Idempotent creation, update, and withdrawal of source associations, plus notebook projection | Replacing paper or workbook source facts |

## Implementation phases

### Phase 1: Unify the mistake write boundary

- Add source keys and idempotent collect/withdraw operations to the mistake service.
- Route exam and synchronized-practice mistake associations through that service instead of assembling and persisting independent records.
- Keep photo-batch intake compatible and retain source type and location.
- Make regrades, repeated confirmations, and retries idempotent for the same source event.

### Phase 2: Preserve answer and correction meaning

- Extend source evidence so first response, corrected response, visible marking, and unknown status are distinct.
- Make workbook intake distinguish “currently visible transcribed answer” from “first response.” If sequence cannot be established, do not label it as the first response.
- Preserve original transcription and correction history across exam transcription and manual edits.
- Store each blank or subquestion's answer separately instead of joining multiple answers with slashes.

### Phase 3: Import school papers as exams

- Support external school-paper creation, page images, complete questions, and one paper attempt in Exams.
- Reuse paper-attempt transcription, per-question parent review, and regrade behavior.
- Allow source paper and verified answers to be retained without a complete scoring guide. Do not calculate a paper total when the evidence is insufficient.
- Create mistake links in the same confirmation transaction, with navigation back to the paper question and image region.

### Phase 4: Complete the notebook learning loop

- Group list items by stable question source and show each error and subsequent practice event in detail.
- Link correction, original-question redo, variants, and review records to the original mistake.
- Reuse existing learning evidence and derived mastery states instead of adding a parallel mastery system.
- When an error judgment is regraded, withdraw its active association while retaining auditable history.

### Phase 5: Compatibility and cleanup

- Inventory photo batches, exam mistakes, and workbook mistakes, including available source evidence.
- Migrate only fields supported by evidence. Keep missing first responses unknown and retain original images and human edits.
- Keep old mistakes without stable source identity as separate records. Do not merge them by text similarity.
- Remove duplicate module-specific write logic and update obsolete documentation.

## Acceptance criteria

- A school paper creates one set of source images, questions, and attempt records. Confirmed mistakes from it appear in the notebook and link back to the exact question and region.
- When a learner corrected an answer and the first response was never recorded, the record can express “first response unknown, corrected response visible, marking evidence present” without fabricating the first response.
- Regrading an event as correct withdraws that event's active mistake association and retains regrade history. Other attempts on the question remain unchanged.
- Retrying, confirming twice, or recognizing the same source question and attempt again does not create duplicate mistakes.
- An unanswered synchronized-practice question does not become a mistake. A reviewed error can be collected through the shared service.
- Each blank in a multi-part question can store its own prompt, response, reference, and review status.
- An unknown concept remains unlinked.
- Existing source images, human-reviewed content, intake batches, and mistake records remain accessible through compatibility handling.

## Risks and items to verify

- School papers may have no official answer guide or point values. The system must support review of selected questions without inventing a total score.
- A teacher's mark may show that an error was identified without proving the learner's exact first response. Data and interface must not overstate the evidence.
- Transaction boundaries, shared database ownership, and compatibility behavior across the current mistake service need confirmation against the implementation.
- This plan does not authorize automatic edits to existing user mistake records. Any historical repair requires separate source-image and audit-evidence review.
