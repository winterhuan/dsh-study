---
description: "Sentence listening, local reading self-review, transcript drafts, English reading presentation and vocabulary notebook."
---

# Study listening and English learning

English | [中文](english-learning-spec.zh.md)

## Summary

Open listening practice from the workbench in one step, check transcript readiness, then listen, write, shadow and self-check sentence by sentence. Generate transcript drafts with local or explicit external speech, adjust English reading spacing, and capture and practice vocabulary by lesson. Learning records still require actual answers and human confirmation; no pronunciation score or mastery rate is generated.

## Table of Contents

- [Entry and readiness](#entry-and-readiness)
- [Sentence practice and reading self-review](#listening-practice)
- [Resume](#resume)
- [Transcript drafts, language and word timing](#transcripts-and-language)
- [English reading](#english-reading)
- [Vocabulary notebook](#vocabulary)
- [Courses, workbench and profile](#course-and-workbench)
- [Acceptance](#acceptance)
- [Further Exploration](#further-exploration)
- [Dev Note](#dev-note)

<a id="entry-and-readiness"></a>
## Entry and readiness

The workbench's self-study view lists saved demonstration audio under Listen. Each item shows its textbook, lesson, duration and transcript state: not generated, draft awaiting review, n reviewed sentences, or needs re-review. Supplementary pages such as word lists, chants and appendices can also hold audio and be practiced.

After Listen is chosen, the Host sends the material as one native user message and the client loads the original audio and reviewed sentences automatically, expanding the practice card without another click. If no sentences are reviewed, the card offers Practice the whole recording or Review sentences; the latter opens the library at the matching lesson. When the textbook or lesson has changed, it opens the library without jumping to the lesson.

<a id="listening-practice"></a>
## Sentence practice and reading self-review

The practice card shows Sentence n / N, the number of submitted sentences and the recording title at the top. The player supports 0.5–2× speed, loop and sentence loop. The learner can move to the previous or next sentence; switching sentences clears the current unsubmitted text and recording but keeps completion marks for other sentences. When sentences are reviewed, the learner can switch between Sentence and Whole recording; without reviewed sentences only the whole recording is offered. Whole-recording submissions use an empty sentence identity and still create one real attempt.

Recording requires an explicit click, releases the microphone when leaving the control and supports audio upload when microphone permission fails. Recordings are saved as native attachments with their sentence and demonstration source identified in text, limited to two minutes and 6 MB. After submission the card shows the reference text, the learner's dictation and a word-level difference, labelled Self-check comparison, not a score; the difference supports replay only and never fills the answer or produces a judgment.

Reviewed segments also offer an explicit reading-text check (or automatic local recognition after recording ends when enabled). The Host validates the original message, audio and transcript revision and uses local speech only; missing models or FFmpeg preserve the recording with recovery guidance and never fall back to external services. The card shows reference text, recognition draft and possible differences with reference, current and previous recording playback. The learner edits and explicitly confirms the draft; changing the recording or sentence invalidates confirmation. Recognition never fills the listening answer or creates pronunciation scores; submission retains audio, recognition and confirmed text as self-review annotations, while audio-only outcomes remain unknown. Cancellation, timeout, unmount and shutdown cancel checks and clean decoder files; unsubmitted audio and review drafts are not persisted in the browser.

<a id="resume"></a>
## Resume

The browser stores the current sentence, text draft and completed-sentence marks per session, original message, audio and transcript revision. Refresh restores them, and failed submissions reuse their request identity; the Host conversation confirms submitted status. The workbench offers Continue last listening · sentence n, which starts a new message with the same audio and transcript revision. The resume point only changes the interface position and creates no attempt.

When sentences change, the old text is retained for copying and the learner must choose a sentence again. Unsubmitted recordings are not restored after a refresh and the interface warns before leaving; submitted recordings remain playable in the original conversation.

<a id="transcripts-and-language"></a>
## Transcript drafts, language and word timing

The library audio panel shows each recording's transcript state and allows sentence generation, editing and review on supplementary pages. Generate sentence draft uses the prepared DSH host-local speech provider by default: host FFmpeg decodes WAV/MP3/M4A to 16 kHz mono PCM, splits on 400 ms pauses with 160 ms padding (20 ms frames, 0.008 RMS threshold) and splits continuous speech at 30 seconds, up to 10 minutes per recording. Quiet speech and background music can distort boundaries, so every segment requires review; timing is never estimated from text length. Missing providers, unprepared models, missing FFmpeg, empty recognition or failures leave existing transcripts intact without cloud fallback; cancellation waits for decoder and provider settlement and cleans temporary files.

Defaults are `speech.mode: local`, `speech.providerId: sensevoice-local`, `speech.language: auto` and `speech.ffmpegPath: ffmpeg`. English textbooks use `en`, Chinese uses `zh`, and other subjects keep `speech.language`. Study does not download models; DSH voice-input settings own preparation. External uploads require `speech.mode: external` plus `speech.baseUrl`, `speech.apiKeyRef` (default `STUDY_SPEECH_API_KEY`) and `speech.model` (default `whisper-1`), targeting `/audio/transcriptions` with `verbose_json` and `timestamp_granularities[]=segment` over HTTPS or loopback HTTP. External mode sends original audio and confirmed textbook vocabulary and may incur charges. `assistanceTimeoutMs` defaults to 120000 milliseconds; credentials never enter task history.

Generated output saves only as a draft. Each sentence supports preview, adjusting start and end from the player position and editing text; publication requires review, with ordered, non-overlapping times inside the recording duration. Generation cannot overwrite concurrent manual edits, and repeating a successful request returns its saved result. When an external service returns word timing, the transcript stores optional word times; local mode has none. The practice card highlights words and supports word replay while text is visible; manual sentence edits clear old word times. Word timing only positions playback and never scores pronunciation or fluency.

<a id="english-reading"></a>
## English reading

English textbook pages offer a Spacious layout toggle that increases line, word and paragraph spacing; the toggle only affects the current browser. The reader also treats `## 原页注音`, `## 词汇`, `## 单词表`, `## Vocabulary` and `## IPA` as collapsible annotations.

<a id="vocabulary"></a>
## Vocabulary notebook

An English reading page allows selecting one to four English words or a short phrase and choosing Add to vocabulary. The Host verifies the textbook, page revision and content digest before saving the term, normalized form, optional reading and meaning, surrounding sentence and source. Each learner keeps one entry per normalized term; capturing it again appends a source instead of creating a duplicate.

The workbench vocabulary notebook shows each term, meaning, reading, source lesson and capture time, supporting search, filtering by textbook or lesson, editing meaning and reading, and deletion. An empty meaning shows Needs meaning and is never generated automatically; a parent can fill it in or keep only the source sentence. Choosing one to ten entries from the same lesson and starting review sends the terms and meanings as material in the current conversation. The tutor asks one word at a time by sound, meaning or spelling and waits for an actual answer before hinting; each answer is stored as a native message attributed to that lesson for profile and reward evidence, while opening the notebook or reading meanings never counts as a correct answer.

Entries live in `vocabulary_entries` and request receipts in `vocabulary_receipts` inside the protected workspace database; see [Student storage](storage-v2.md). Each learner keeps at most 2000 entries; each term is 1–80 characters, a meaning 1000, a reading 120, a source sentence 500, and each entry keeps at most 20 sources. Deletion is permanent. When the source textbook or page changes, the entry remains and is marked Source changed; review requires checking it again.

The Host computes vocabulary states from all authorized answers, independently of evidence pagination and subject ordering; a missing summary means unknown. For a multi-word review, an answer belongs to an entry only when its question or answer mentions the whole term, ignoring case; a single-word review can be attributed directly. Unattributed answers leave the state unknown. Reference prefilling removes Chinese glosses and parenthetical spans containing Chinese, keeping the first occurrence of each sentence. Successful teaching-aid submissions clear their recording before the next question. English speakers interrupt each other. Playlist pause retains the current track and position; stop and the sleep timer reset playback.

<a id="course-and-workbench"></a>
## Courses, workbench and profile

Interactive courses store their subject and show a subject badge, textbook and the number of attached demonstration recordings; the course list filters by subject, and the workbench Continue learning card shows the same information. The listening entry uses the neutral label Listen instead of hard-coding English; the English course-design skill adds vocabulary warm-up, sentence-pattern practice, listening discrimination and role-play guidance.

The learning profile shows descriptive English totals by subject: listening attempts, distinct lessons and vocabulary entries. It does not compute mastery, study time or pronunciation level. The weekly review keeps using actual answers and same-revision judgments.

<a id="acceptance"></a>
## Acceptance

Coverage includes transcript status badges and supplementary-page listening; automatic loading and deep links; sentence/whole switching, playback boundaries, microphone release or upload fallback, post-submit word differences and local reading self-review (formats, decoded duration limit, stale segments, cancellation and confirmation invalidation); browser resume and transcript invalidation; draft generation, manual edits, concurrent-edit protection, English/Chinese language selection, external word timing and fallback without it; spacious layout and annotation folding; vocabulary capture, deduplication, revision conflicts, 2000-entry cap, changed sources, review messages and permission isolation; course subject filtering and profile totals. Real interfaces are checked in an isolated DSH profile in light, dark and narrow layouts; real speech quality is recorded separately.

<a id="further-exploration"></a>
## Further Exploration

- [Conversational tutoring and practice](tutoring-spec.md) — teaching-aid submissions, recent learning and mistake practice.
- [Learning workbench and personal profile](learning-profile-spec.md) — profile evidence and seven-day review.
- [Exams and quizzes](exams-spec.md) — answer matching rules.
- [Storage](storage-v2.md) — protected SQLite database and vocabulary tables.

<a id="dev-note"></a>
## Dev Note

Real child speech recognition quality, word-timing accuracy and vocabulary review effectiveness remain unverified by automated tests.
