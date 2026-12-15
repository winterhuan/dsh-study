# Study

English | [中文](GLOSSARY.zh.md)

Study organizes confirmed textbooks, fixed exam papers, learner attempts, mistake notebooks and learning evidence. These terms distinguish immutable paper content, independent attempts and local unsaved input.

## Exams and attempts

**Paper version**: A complete snapshot of a paper's questions, points, answer matching rules and scoring guide. Once sealed by a parent, a **Paper version** is immutable and later edits create a new version.

_Avoid_: Paper draft, attempt

**Attempt**: One independent online or paper sitting bound to a sealed **Paper version** with its own identifier, answers, **Hint use**, review and confirmed learning evidence.

_Avoid_: Paper, session

**Resume attempt**: Reopening an existing unfinished **Attempt** under its original identifier, restoring its saved answers and previously viewed **Hint use** without creating a new record.

_Avoid_: Retake, new attempt

**Retake**: Explicitly starting a new **Attempt** against a sealed **Paper version** under a new identifier, beginning with empty answers and zero **Hint use** while preserving earlier attempts and corrections.

_Avoid_: Resume attempt, regrade, reprint

**Hint use**: The recorded fact that the learner viewed a question's hint during a specific **Attempt** when hints are allowed, scoped to that attempt and question for learning-profile independence tracking.

_Avoid_: Shared hint state, question property

**Answer draft**: Unsaved per-question input held locally in the browser for a specific **Attempt** until confirmed by the Host. It protects against interruption and is never an official learning record.

_Avoid_: Confirmed answer, learning evidence

**Notebook-based dictation question**: A dictation question generated from a notebook entry. Its learning evidence is attributed to a current textbook concept linked to the page and lesson of the entry's selected current source. Questions generated from other materials keep the selected lesson's concept. A sealed version preserves each attribution as a snapshot.

_Avoid_: One lesson concept for every question, inferred mastery

## Listening practice

**Listening scope**: Whether a listening draft or submission targets one reviewed sentence or the entire recording. Whole-recording submissions stay separate from per-sentence completion counts and checkmarks.

_Avoid_: Audio player state, sentence completion

**Listening draft**: Browser-local unsaved text, **Listening scope**, sentence checkmarks and submission receipt bound to one listening message and transcript revision. It protects against reload and is never an official learning record.

_Avoid_: Native answer, listening resume

**Listening resume**: Browser-local sentence position used to continue unfinished sentence-by-sentence listening across reloads or sessions in the same workspace. It updates only on active practice and never creates learning evidence.

_Avoid_: Listening draft, completed session

## Study notebooks

**Notebook entry**: One learner-owned item in the English vocabulary notebook, Chinese wordbook or math notebook, carrying its notes and one or more captured **Entry source** records.

_Avoid_: Textbook concept, learning evidence

**Entry source**: A historical pointer to the textbook, lesson, confirmed page digest, optional index digest and optional excerpt from which a **Notebook entry** was captured.

_Avoid_: Current source, live textbook link

**Current entry source**: An **Entry source** that still matches an enabled, subject-aligned textbook's current index and confirmed page digest. Only a **Current entry source** may authorize new review tutoring, profile recommendations or dictation excerpts.

_Avoid_: First source, stale source

## Learning sessions

**Readable learning session**: A primary session in the active learning workspace that is not a child, subagent or Study background task and is currently authorized for the caller to read. Eligibility does not depend on the session's agent preset.

_Avoid_: Every workspace session, Student-preset-only session

**Learning activity**: A persisted event from Study learning tools, such as opening learning material or submitting an answer. A session title alone is not a learning activity, and an activity is not necessarily submitted-answer evidence.

_Avoid_: Session title, learning evidence
