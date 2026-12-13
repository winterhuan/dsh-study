---
description: "Primary English textbook reading, sentence listening and text-backed recitation, three-mode vocabulary notebook with phonics, four-line dictation papers, guided sentence writing, mistake attribution and grade adaptation."
---

# Study listening and English learning

English | [中文](english-learning-spec.zh.md)

## Summary

This specification defines Study's primary English learning capabilities (grades 1–6): structured English textbook parsing and reading, sentence-by-sentence audio listening plus text-backed four-tier masked recitation, local speech self-review, granular phonics highlighting and same-lesson phonics families, three-mode vocabulary review with status filters, zero-LLM four-line/lined English dictation papers with a hands-free English broadcaster, letter-level spelling verification with automatic wordbook status feedback, English role-play and two-stage guided writing, anti-correction handwriting transcription with mistake attribution and redo/variant papers, and grade-adapted defaults and profile totals. Learning records remain strictly grounded in real answers and human confirmation, with no pronunciation scores, essay scores or mastery percentages.

## Table of Contents

- [Scope and phases](#scope-and-phases)
- [Entry and readiness](#entry-and-readiness)
- [Sentence practice, text-backed recitation and reading self-review](#listening-practice)
- [Resume](#resume)
- [Transcript drafts, language and word timing](#transcripts-and-language)
- [Textbook parsing and English reading](#english-reading)
- [Vocabulary notebook and phonics](#vocabulary)
- [English dictation sheets, mistakes and exams](#exams-and-mistakes)
- [Grade adaptation, role-play, writing and profile](#course-and-workbench)
- [Acceptance](#acceptance)
- [Further Exploration](#further-exploration)
- [Dev Note](#dev-note)

<a id="scope-and-phases"></a>
## Scope and phases

- **v1 foundations**: Structured English textbook section parsing, anti-correction handwriting transcription for English mistakes and paper exams, tutoring guidance and profile aggregation for the five English error tags, aligned English exam kinds (removing calculation, enabling short-answer and shared reading `passages`), unambiguous English contraction equivalence rules, and four-category phonics (`vowel-team`, `digraph`, `r-controlled`, `magic-e`) with multi-word phrase support.
- **v1.1 closed-loop practice**: Zero-LLM English vocabulary and mistake dictation drafts (`listen-spell`, `meaning-spell`, `context-cloze`), four-line handwriting and lined A4 print layouts, generalized hands-free English dictation broadcaster, letter-level spelling diff verification and automatic vocabulary status feedback; text-backed English reading/recitation with four-tier word masking; three-mode vocabulary review, status filtering, same-lesson phonics families, `note` editing and one-click word capture from listening cards.
- **v1.2 grade adaptation and expression**: Grade-band adaptation (grades 1–2 lower, 3–4 middle, 5–6 upper) across reading layout, vocabulary review mode, handwriting grid style, dictation cadence, role-play depth and exam guidance (always manually overridable); two-stage English sentence/paragraph writing guidance with a read-only English writing portfolio; English mistake redo (zero-LLM) and transfer-variant papers; playlist lesson grouping, saved playback speed and jump-to-listening actions.

<a id="entry-and-readiness"></a>
## Entry and readiness

The workbench's self-study view lists saved demonstration audio under Listen. Each item shows its textbook, lesson, duration and transcript state: not generated, draft awaiting review, n reviewed sentences, or needs re-review. Supplementary pages such as word lists, chants and appendices can also hold audio and be practiced.

After Listen is chosen, the Host sends the material as one native user message and the client loads the original audio and reviewed sentences automatically, expanding the practice card without another click. If no sentences are reviewed, the card offers Practice the whole recording or Review sentences; the latter opens the library at the matching lesson. When the textbook or lesson has changed, it opens the library without jumping to the lesson.

<a id="listening-practice"></a>
## Sentence practice, text-backed recitation and reading self-review

The practice card shows Sentence n / N, the number of submitted sentences and the recording title at the top. The player supports 0.5–2× speed, loop and sentence loop. The learner can move to the previous or next sentence; switching sentences clears the current unsubmitted text and recording but keeps completion marks for other sentences. When sentences are reviewed, the learner can switch between Sentence and Whole recording; without reviewed sentences only the whole recording is offered. Revealed English sentences offer pure client-side four-tier progressive masking (full text, keyword blanks, first-letter clues, blind/dictate) and clicking a word reads it aloud with one-click capture into the lesson's vocabulary notebook.

When an English lesson has no uploaded demonstration audio, the reader and self-study sidebar provide Reading and recitation, deterministically segmenting English dialogue lines and sentences (excluding folded tables and Chinese-only translations). Learners can listen via host `en` TTS at normal or slow speed, use four-tier word masking (preserving dialogue speaker labels), and peek at hidden words with honest peek counts recorded on submission.

Recording requires an explicit click, releases the microphone when leaving the control and supports audio upload when microphone permission fails. Recordings are saved as native attachments with their sentence and source identified in text, limited to two minutes and 6 MB. After submission the card shows reference text, learner dictation and word-level diff with an optional Ignore punctuation toggle, labelled Self-check comparison, not a score; differences support replay only and never fill answers or produce grades.

Both reviewed audio segments and text-backed English recitation offer explicit local reading-text checks (or automatic checks after recording ends). The Host validates the original message and revisions and invokes local speech only (`en` for English); missing models or FFmpeg keep the recording with recovery instructions without cloud fallback. Recognition never fills answers or generates pronunciation scores; cancellation, timeout, unmount and shutdown cancel work and clean temporary decoder files.

<a id="resume"></a>
## Resume

The browser stores the current sentence, text draft and completed-sentence marks per session, original message, audio and transcript revision. Refresh restores them, and failed submissions reuse their request identity; the Host conversation confirms submitted status. The workbench offers Continue last listening · sentence n, which starts a new message with the same audio and transcript revision. The resume point only changes the interface position and creates no attempt.

When sentences change, the old text is retained for copying and the learner must choose a sentence again. Unsubmitted recordings are not restored after a refresh and the interface warns before leaving; submitted recordings remain playable in the original conversation.

<a id="transcripts-and-language"></a>
## Transcript drafts, language and word timing

The library audio panel shows each recording's transcript state and allows sentence generation, editing and review on supplementary pages. Generate sentence draft uses the prepared DSH host-local speech provider by default: host FFmpeg decodes WAV/MP3/M4A to 16 kHz mono PCM, splits on 400 ms pauses with 160 ms padding (20 ms frames, 0.008 RMS threshold) and splits continuous speech at 30 seconds, up to 10 minutes per recording. Quiet speech and background music can distort boundaries, so every segment requires review; timing is never estimated from text length. Missing providers, unprepared models, missing FFmpeg, empty recognition or failures leave existing transcripts intact without cloud fallback; cancellation waits for decoder and provider settlement and cleans temporary files.

Defaults are `speech.mode: local`, `speech.providerId: sensevoice-local`, `speech.language: auto` and `speech.ffmpegPath: ffmpeg`. English textbooks use `en`, Chinese uses `zh`, and other subjects keep `speech.language`. Study does not download models; DSH voice-input settings own preparation. External uploads require `speech.mode: external` plus `speech.baseUrl`, `speech.apiKeyRef` (default `STUDY_SPEECH_API_KEY`) and `speech.model` (default `whisper-1`), targeting `/audio/transcriptions` with `verbose_json` and `timestamp_granularities[]=segment` over HTTPS or loopback HTTP. External mode sends original audio and confirmed textbook vocabulary and may incur charges. `assistanceTimeoutMs` defaults to 120000 milliseconds; credentials never enter task history.

Generated output saves only as a draft. Each sentence supports preview, adjusting start and end from the player position and editing text; publication requires review, with ordered, non-overlapping times inside the recording duration. When an external service returns word timing, the transcript stores optional word times; the practice card highlights words and supports word replay while text is visible, and manual sentence edits clear old word times.

<a id="english-reading"></a>
## Textbook parsing and English reading

English textbook transcription instructs the parser to preserve printed structure using standard level-two headings only when printed: `## Let's talk`, `## Let's learn`, `## Let's spell`, `## Story time`, `## Read and write`, `## Sound time`, `## Let's chant`, `## Song time`, `## Vocabulary`, `## 单词表`, `## 原页注音` and `## IPA`. Comic speech bubbles are transcribed in reading order with visible speaker labels, blank lines stay verbatim without filled answers, and unprinted IPA or Chinese glosses are never invented.

English textbook pages offer a Spacious layout toggle (enabled by default in lower grades and manually overridable) and fold `## 原页注音`, `## 词汇`, `## 单词表`, `## Vocabulary` and `## IPA` as collapsible annotations. The book-wide listening playlist groups tracks by lesson, remembers playback speed in local browser storage, and provides a jump-to-listening shortcut when a recording already has reviewed segments; casual listening stays separate from learning evidence.

<a id="vocabulary"></a>
## Vocabulary notebook and phonics

Words and 1–4 word phrases can be captured after human confirmation from English reading selection, listening-card word taps, or conservative textbook extraction (recognizing `Let's learn`, `Let's spell`, `Words in each unit`, bracketed IPA and common part-of-speech labels). The Host verifies textbook, page revision and content digest, keeping one normalized entry per learner and appending additional sources.

The workbench vocabulary notebook displays term, meaning, reading, note (part of speech, inflections or usage), source lesson and capture time, with search and filters by textbook, lesson and review status (needs focus, unpracticed, steady). Phonics chips support 1–4 word English phrases and distinguish `vowel-team`, `digraph`, `r-controlled` and `magic-e` (excluding common non-long-vowel exceptions such as `come`, `have`, `love`, `live` and `give`), paired with deterministic same-lesson phonics-family peers.

Selecting 1–10 words from one lesson (or using the daily recommended batch) starts native conversational review in one of three modes: `listen-phonics` (listening and phonics), `spell` (meaning-to-spelling with target spelling hidden) and `context` (contextual sentence completion and sentence making). Entries stay in protected SQLite table `vocabulary_entries` (up to 2000 per learner), and Host status derivation aggregates both authorized conversational answers and confirmed dictation-paper results linked via `wordbookEntryId`.

<a id="exams-and-mistakes"></a>
## English dictation sheets, mistakes and exams

- **English exams and scoring**: Standard English papers support single-choice, true-false, fill-in and short-answer (excluding calculation); reading dialogues and short passages use shared top-level `passages` linked to multiple sub-questions, and short-answer items supply manual `rubricSteps`. When `contractionInsensitive` is enabled, unambiguous English contractions (such as `don't`/`do not`, `I'm`/`I am`, `can't`/`cannot`) normalize deterministically while ambiguous forms (`he's`, `she's`, `it's`) are not blindly expanded.
- **Zero-LLM English dictation papers and broadcaster**: Parents can generate fixed-version English dictation/spelling drafts from vocabulary entries or confirmed English mistakes without calling a model, choosing listen-and-spell, meaning-to-spelling or context-cloze formats and four-line handwriting or lined A4 print styles. The generalized hands-free dictation broadcaster reads English prompts sequentially in `en`. Parent review renders letter-level spelling diffs with a default `spelling` error-tag cue and updates linked vocabulary states in the confirmation transaction.
- **Anti-correction transcription and mistake papers**: Vision transcription for English mistakes and paper exams explicitly forbids auto-correcting handwritten misspellings, letter cases or grammatical inflections. The five parent-confirmed error tags (`spelling`, `grammar`, `vocabulary`, `comprehension`, `listening`) guide mistake tutoring, and the English mistake notebook supports zero-LLM redo papers and constrained transfer-variant papers.

<a id="course-and-workbench"></a>
## Grade adaptation, role-play, writing and profile

The learner's profile grade maps to lower (grades 1–2), middle (3–4) and upper (5–6) English bands that automatically adapt reading spacing, default vocabulary review mode, dictation grid style (four-line vs lined), broadcast cadence, role-play turn depth, writing guidance stage and exam difficulty while always allowing manual overrides.

English reading pages and self-study provide Role-play (with script / from memory), Reading and recitation, and two-stage Sentence / writing guidance (pre-writing sentence frames and unit vocabulary cues without ghostwriting paragraphs; post-writing feedback focused on 1–2 concrete edits such as capitalization, punctuation, spelling or tense, without essay scores).

The learning profile displays descriptive English totals: listening/recitation attempts, total English practice and exam attempts across distinct lessons, role-play and vocabulary review counts, vocabulary total, confirmed counts across the five English mistake categories, and a read-only English writing portfolio showing first-draft to revised-draft diffs; it never outputs mastery percentages, study time, pronunciation scores or essay grades.

<a id="acceptance"></a>
## Acceptance

Coverage includes structured English textbook parsing and anti-correction transcription; five English error-tag tutoring hints and full English profile totals with mistake breakdown; English exam kinds, shared reading `passages` and unambiguous contraction matching; four-category phonics chips for phrases, phonics-family peers, three-mode vocabulary review, status filter, `note` editing and listening-card capture; zero-LLM English dictation papers, four-line/lined A4 printing, English hands-free broadcasting, letter-level review diffs and vocabulary status feedback; text-backed English four-tier recitation and local `en` speech checks; grade-band adaptation, two-stage English writing with read-only portfolio, English mistake redo/variant papers and playlist speed persistence. Verified via `typecheck`, `build`, `vitest` and isolated real DSH UI checks; real child English speech and handwriting recognition quality are recorded separately.

<a id="further-exploration"></a>
## Further Exploration

- [Conversational tutoring and practice](tutoring-spec.md) — teaching-aid submissions, recent learning and mistake practice.
- [Learning workbench and personal profile](learning-profile-spec.md) — profile evidence and seven-day review.
- [Exams and quizzes](exams-spec.md) — fixed paper versions, answer matching rules and parent confirmation transactions.
- [Storage](storage-v2.md) — protected SQLite database and vocabulary tables.

<a id="dev-note"></a>
## Dev Note

v1, v1.1 and v1.2 capabilities are implemented in `src/student/vocabulary/` (`grade-band.ts`, `phonics.ts`, `extract.ts`, `review-state.ts`), `src/student/exams/english-dictation.ts`, `src/student/exams/mistake-paper.ts`, `src/student/tutoring/recitation.ts`, `src/student/tutoring/material.ts`, `src/student/client/dictation-player.tsx`, `src/student/client/recitation-practice.tsx`, `src/student/client/listening-practice.tsx`, `src/student/client/vocabulary-panel.tsx`, `src/student/client/phonics-chips.tsx`, and the corresponding exam, mistake and profile modules. Real child English speech recognition quality, handwritten spelling transcription accuracy and vocabulary review effectiveness remain unverified by automated tests and must be recorded through real-world testing.
