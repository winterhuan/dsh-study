---
description: "Study's editable papers, online and paper attempts, parent verification, mistakes and learning evidence."
---

# Study exams and quizzes

English | [中文](exams-spec.zh.md)

## Summary

Generate and edit a paper from a confirmed textbook directory, then use it online or on paper. A paper attempt returns through the paired Phone app; a parent checks every answer before the Host records its score, mistake links and learning evidence.

See the [question, answer and mistake record model](mistakes-exams-rework-plan.md#record-relationships).

## Table of Contents

- [Create and edit papers](#entry-and-paper-versions)
- [Attempts](#attempts)
- [Online answers](#online-answers)
- [Printed papers and Phone return](#printed-papers-and-phone-return)
- [Parent review and confirmation](#parent-review-and-confirmation)
- [Answer matching rules](#answer-rules)
- [Mistakes and learning profile](#mistakes-and-learning-profile)
- [External papers](#external-papers)
- [Acceptance](#acceptance)
- [Dev Note](#dev-note)

<a id="entry-and-paper-versions"></a>
## Entry and paper versions

Open Exams and quizzes from the DSH global navigation (`student-exams`) or the right-side Learning Workbench. The workflow opens in the main panel so paper editing and answer review have room to show the complete question set.

Study generates papers from a confirmed textbook directory. The parent chooses a learner's subject, book, chapter or concepts, quiz or exam rules, question kinds, count, total score and first attempt mode. Study supports single choice, true or false, fill-in and simple calculation, but not essays, drawings or complex step-by-step scoring. For completed school papers, see [External papers](#external-papers).

Each generated question has a stable ID, prompt, maximum score, accepted answers, scoring guide and explicit textbook concept references. The parent reviews the student paper and separate answer guide, then saves the editable paper. Starting an attempt records its question slots and maximum points. Editing the paper does not replace saved answers or correction history. If a question or its scoring basis changes before submission, the Host sends the affected answers to parent review instead of scoring them automatically.

A quiz may offer hints and per-question feedback; the Host records hint use with the attempt. An exam offers no hint before submission and gives feedback after submission. Both use the same question and scoring rules across online and paper modes.

<a id="attempts"></a>
## Attempts

A paper can be reused. Starting an online sitting, printing for a sitting, or explicitly retaking creates one attempt. Reprinting the same sitting reuses its attempt ID; it does not create another result. A retake creates a new ID and preserves earlier answers and corrections.

Recent attempts offer Continue answering, Review manually, View returned pages or View result according to state. Opening a record keeps its attempt ID. Starting an online or paper attempt or a retake requires confirmation; before confirming, you can cancel or resume an in-progress attempt for the same version and mode.

The attempt records its learner, term, paper, mode, start and submit times, and the source session. Paper attempts also record the actual date and duration when the parent supplies them. Upload time is never substituted for the time the learner answered.

An attempt progresses through draft or in-progress, submitted or awaiting pages, review, and confirmed. A paper attempt with a missing page cannot reach confirmed. Repeated uploads and confirmation requests with the same identity and content return the original outcome.

<a id="online-answers"></a>
## Online answers

The online form saves answers to the current attempt and resumes that attempt after navigation or refresh. Submission evaluates the current paper rules only when the attempt's question revisions and points still match. Otherwise, affected answers require parent review. Deterministic objective answers may be scored automatically; no model-produced score is final. The result preserves every answer slot, including unanswered items.

The Host timestamps writes and counts each hinted question once per attempt. Resuming restores revealed hints, and a retake starts with none. The browser keeps unsaved answers by workspace and attempt until the Host saves them. Recovery requires an online attempt still in progress with the same row revision. Exam mode makes no hint available before submission. The online result is stored as one assessment source, separate from OpenMAIC's official classroom result.

<a id="printed-papers-and-phone-return"></a>
## Printed papers and Phone return

Print preview contains only the student paper. The answer guide is rendered separately and is not embedded in the student paper document. The browser opens the system print dialog; opening it does not assert that a printer produced pages.

Printed A4 pages show the paper ID, attempt ID, page number and a QR locator. The QR contains no answer, pairing secret or device grant. The parent may select the paper and enter the short attempt ID when a QR is unreadable. The paired Phone app must still hold an active exam-upload grant for the same workspace.

Phone saves captured photos locally before upload. It orders pages by printed page identity, offers alternative photos for a repeated page, and reports missing pages. Retaking one page replaces the selected page image for the same attempt; it does not add a second answer. Offline photos remain queued until the paired Host acknowledges them.

The Host uses the attempt's question slots to identify question regions and transcribe visible answers. It does not infer a zero from a missing or unreadable page. The photo, selected page and extracted answer remain linked to the attempt for parent review.

<a id="parent-review-and-confirmation"></a>
## Parent review and confirmation

Review shows accepted answers, scoring guides, the source image, editable transcription, suggested score and scoring reason together. The parent can correct transcription and score every item, including items the system suggests are correct. Editing an answer invalidates any score suggestion based on the old answer.

Each item is correct, incorrect, partially correct, confirmed blank, unreadable or pending judgment. Only a visible blank answer area can be confirmed as unanswered and receive zero. Unreadable and pending items have no score; the review shows verified points and unresolved item count instead of a final total.

One confirmation writes the current full result, confirmation receipt and mistake associations in one SQLite transaction. A repeated confirmation is idempotent. Any unresolved item blocks confirmation. A later regrade appends a correction record, updates the current total and mistake associations, and causes the profile to be derived from the corrected result.

<a id="answer-rules"></a>
## Answer matching rules

The paper stores matching rules for each question: whether to ignore case, spaces, punctuation, hyphens and contractions. The review page shows and edits these rules. Case and spaces are ignored by default; punctuation, hyphens and contractions are not. If a question revision or point value changes during an attempt, the Host requires parent review.

Matching only compares normalized text and does not interpret synonyms or grammar; a parent still verifies the result. When generating questions, the model may supply common variants, which enter the paper only after the parent reviews and saves them.

<a id="mistakes-and-learning-profile"></a>
## Mistakes and learning profile

The confirmed result retains every question, response, status, score, reason, reviewer, source image and attempt ID. Incorrect, partial and unanswered items link into the mistake book once per attempt and question. Structured online questions reference their paper and question directly; they do not require a fabricated photo. Correcting an item to correct removes the active mistake association while retaining the correction record.

The learning profile reads confirmed, current assessment results as one Study-owned evidence source. A question updates only the concept IDs explicitly attached to that question. The profile does not convert a total score to a mastery percentage, assume independent work when help is unknown, or count re-upload and re-confirmation as new learning evidence. A later retake is a distinct evidence event; a correction changes the original event.

Study assessment results remain separate from OpenMAIC course answers and official grades. Profile and mistake views keep the owning attempt and question links so a parent can reopen the source.

<a id="external-papers"></a>
## External papers

In **Exams and quizzes**, a parent imports photos of a completed school paper in page order, checks the transcription against each original and adds missed questions manually. To save a page, keep every transcribed question and mark each one correct, wrong, partial or blank. Wrong and partial answers enter the mistake book. Changing a judgment to correct or blank removes the corresponding mistake link but retains the review history. Study does not calculate a total score for school papers.

Paper transcriptions distinguish the visible answer from evidence of a correction. Record the first response only when it is legible in the original. If only a correction is visible, mark the first response as missing or unclear. Teacher marks, the visible answer and the parent's judgment remain separate. A correction matching the reference answer does not automatically reverse an error. Confirmed errors enter the mistake book with a link to their source.

When a mistake has no reliable concept link, a paper built from it leaves the question unlinked. The paper's textbook does not imply a link to any of its concepts.

<a id="acceptance"></a>
## Acceptance

- Online and paper attempts against the same unchanged paper produce the same score for identical answers.
- Missing pages and unreadable answers block final confirmation and never become zero by default.
- A duplicate upload, retry or confirmation does not create another attempt, score, mistake or profile event.
- An offline Phone return resumes the same attempt after reconnection; repeated page photos remain alternatives for one page.
- Confirming a paper result updates its full result, mistake associations and profile evidence from one Host transaction.
- A correction changes the original attempt's current score, mistake associations and derived profile state while preserving its correction history.
- A retake creates a new attempt and keeps the original attempt unchanged.
- A structured online mistake enters the mistake book without a fabricated source image.
- The printed student paper excludes the answer guide; the QR locator grants no Phone access.
- Editing a paper after an attempt starts preserves the attempt's answer slots and points; changed questions require parent review before confirmation.

<a id="dev-note"></a>
## Dev Note

Exam logic lives in `src/student/exams/`. The Web client imports school papers in `src/student/client/school-papers-view.tsx`. The paired `phone/` app returns printed Study papers.
