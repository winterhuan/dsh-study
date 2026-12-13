---
description: "Primary Chinese textbook reading, Chinese wordbook, reading and tiered recitation self-review, tutoring and writing guidance, mistake categorization, and grid-ruled paper dictation sheets."
---

# Study Chinese learning

English | [中文](chinese-learning-spec.zh.md)

## Summary

This specification defines Study's primary Chinese (grades 1–6) learning capabilities: character-level mixed Chinese/English comparison and bilingual read-aloud, structured Chinese textbook annotations with `<ruby>` pinyin / pinyin-free toggling and lesson playlists, a dedicated Chinese wordbook with offline character structure/stroke/look-alike/polyphone reference cards, sentence and whole-passage four-tier recitation and dictation self-review, grade-band-adaptive Chinese tutoring, writing guidance and read-only writing portfolio, Chinese mistake categorization, profile summaries, grid-ruled dictation/mistake-retest sheets, hands-free dictation broadcasting, reading passage groups and rubric-step short-answer questions. All records still require actual answers and human confirmation, with no mastery rates, recitation scores or essay grades; v1, v1.1 and v1.2 are implemented.

## Table of Contents

- [Scope and phases](#scope-and-phases)
- [Chinese baseline alignment](#chinese-foundations)
- [Textbook parsing and Chinese reading](#textbook-and-reading)
- [Chinese wordbook](#chinese-wordbook)
- [Reading, tiered recitation and dictation self-review](#recitation-and-dictation)
- [Conversational tutoring, courses and writing guidance](#tutoring-and-writing)
- [Mistake categorization and paper dictation sheets](#mistakes-and-paper-dictation)
- [Workbench and learning profile](#workbench-and-profile)
- [Constraints and storage](#constraints-and-storage)
- [Acceptance](#acceptance)
- [Further Exploration](#further-exploration)
- [Dev Note](#dev-note)

<a id="scope-and-phases"></a>
## Scope and phases

Chinese learning serves primary school learners (grades 1–6) studying at home with parent review, supporting early character recognition and reading aloud as well as upper-primary reading comprehension and writing. It preserves the actual-answer and human-confirmation principles of the [listening and English learning](english-learning-spec.md), [conversational tutoring](tutoring-spec.md) and [exams and quizzes](exams-spec.md) specifications.

Implementation proceeds in three phases:

- **v1 core**: mixed Chinese/English diffing and bilingual read-aloud, full-width Chinese punctuation matching and audio prompts on Chinese exams, structured Chinese textbook parsing and reader enhancements, an isolated Chinese wordbook with a unified workbench wordbook entry, tiered-mask reading/recitation/dictation self-review for both audio-backed and text-only lessons, Chinese tutoring and course-design skills, lightweight writing guidance, Chinese mistake error tags with anti-autocorrection recognition, and Chinese profile totals. Existing English vocabulary data and the Phone app remain untouched in v1.
- **v1.1 priority follow-up**: integration with [exams and quizzes](exams-spec.md) to generate sealed pinyin-to-character, dictation and poem-memory papers directly from the Chinese wordbook or lessons, A4 print layouts with character grids (`tianzi` grids) and pinyin lines, QR-positioned Phone return, parent word-by-word review against cropped originals, and automatic linking of missed characters to Chinese mistakes and wordbook states.
- **v1.2 full enhancements and grade-band adaptation**: dynamically resolves the learner's configured profile grade into lower (1–2), middle (3–4) and upper (5–6) primary bands so defaults automatically evolve across school years for ruby pinyin, wordbook review modes, dictation grid style and broadcaster pacing, writing guidance stage and exam depth (always overridable); adds hands-free sequential dictation playback, zero-model Chinese mistake retest sheets, shared reading passage groups (`passages`) with parent-reviewed `short-answer` rubric checkpoints, deterministic `<ruby>` pinyin / pinyin-free toggling, offline character structure/radical/stroke-order and look-alike/polyphone reference cards, whole-passage four-tier masking with honest single-character peek counting, and a read-only draft-to-revision writing growth portfolio.

<a id="chinese-foundations"></a>
## Chinese baseline alignment

Dictation comparison and local reading-text self-review replace plain word-level diffing with mixed tokenization: Chinese characters split individually, contiguous Latin letters or digits stay grouped as words, and punctuation splits separately, with optional whitespace and full-width/half-width punctuation normalization so missing, extra, wrong or swapped characters are visible. Differences remain labelled Self-check comparison, not a score, supporting replay and review without filling answers or producing judgments.

The client speaker generalizes into a shared Chinese/English read-aloud helper backed by host TTS `zh` and `en` channels with browser speech fallback, selecting language from textbook subject or selected text. It supports normal (`1.0×`) and slow (`0.75×`) speeds and interrupts any active speaker or player on the page. Both the Chinese textbook reader and listening cards allow clicking or selecting characters, words or short clauses to hear them aloud.

Exam answer-matching punctuation rules expand to cover full-width Chinese punctuation (`，。！？；：、（）《》【】「」『』……—·`) and remain sealed per paper version so minor punctuation differences do not falsely fail fill-in or recitation items. Exam setup also enables binding demonstration recordings or TTS dictation prompts on Chinese papers.

<a id="textbook-and-reading"></a>
## Textbook parsing and Chinese reading

For Chinese textbooks, page transcription instructions retain printed sections using standardized level-two headings when present on the page: `## 识字表` (recognition characters), `## 写字表` (writing characters), `## 词语表` (word list), `## 多音字` (polyphones), `## 注释` (notes), `## 课后练习` (exercises), `## 日积月累` (daily accumulation), `## 写话` (early writing), `## 习作` (composition) and `## 原页注音` (source-page pronunciation). Unprinted sections are never fabricated, and unreviewed polyphone pinyin is never silently inserted into the main text. Knowledge indexing prioritizes substantive Chinese targets such as character recognition and writing, key sentences, poetic imagery, reading strategies and expression practice.

Chinese textbook reading pages enable the Spacious layout toggle (larger font size and line spacing, stored only in the current browser). The reader automatically folds the supplementary Chinese sections listed above into independent disclosures so the main passage stays uncluttered while parents and children can expand them on demand.

Selecting 1–30 characters (a character, word, idiom or short sentence) in a Chinese reading page opens a floating bar with Read, Slow read and Add to wordbook. When a Chinese textbook has attached demonstration recordings (such as passage readings, poems or daily accumulation audio), the book view exposes the generalized lesson playlist (track selection, sequential/loop play, speed and sleep timer, excluded from learning evidence). Confirmed dialogue, fable or story passages also expose role-play reading in script and hidden-script modes.

<a id="chinese-wordbook"></a>
## Chinese wordbook

The Chinese wordbook uses dedicated SQLite tables, `chinese_wordbook_entries` and `chinese_wordbook_receipts`, inside the protected workspace database, remaining isolated from English `vocabulary_entries` with zero migration risk. Each learner may store up to 2000 Chinese entries, each holding a stable ID, revision, normalized term, category, optional pinyin, meaning, note and source list.

Entries use five categories: `char-read` (recognition character), `char-write` (writing character), `word` (word or idiom), `polyphone` (multi-reading character with paired examples) and `sentence` (memorable line or daily accumulation). Field limits are 1–60 characters for term, 200 for pinyin, 1000 for meaning, 1000 for note, 500 for source sentence and at most 20 sources per entry. Empty pinyin and meaning display Needs entry and are never auto-generated; parents may edit them or keep only the source sentence.

Capture requires human confirmation via two paths: conservative candidate extraction from Chinese supplementary sections (`识字表`, `写字表`, `词语表`, `多音字`, `日积月累` and parenthetical pinyin lines or tables) for parent batch selection, and text selection inside the reading page. The Host verifies enabled textbook status, page revision and content digest; each learner keeps one entry per `(category, normalized)` pair, appending sources on repeat capture. Mutations carry a `requestId` for idempotency and enforce optimistic revision checks; deletion is permanent. When a source textbook or page changes, entries remain marked Source changed and require re-checking before review.

The wordbook supports search and filtering by category, textbook or lesson. Selecting 1–10 entries from the same lesson starts native conversational review in one of three Chinese modes:

- **Recognition and discrimination** (recognition characters, polyphones, look-alike characters): one item at a time for pronunciation, oral word formation and distinguishing similar forms or readings;
- **Contextual dictation** (writing characters and words): TTS or demonstration audio reads the word together with its textbook sentence or collocation cue to disambiguate homophones, waiting for the learner's actual submission;
- **Sentence building and imitation** (words and memorable lines): applying the item in a real-life sentence or continuation.

Each submission saves as a native message attributed to that lesson for profile and reward evidence; opening the wordbook or viewing meanings never counts as correct. Review states are computed deterministically by the Host from all authorized answers using whole-term mention attribution, independent of evidence pagination or subject ordering, staying unknown when unattributed.

<a id="recitation-and-dictation"></a>
## Reading, tiered recitation and dictation self-review

Chinese reading and recitation support two material sources. When a lesson has attached demonstration audio, practice uses the existing listening flow (sentence/whole switching, speed, loop, A/B comparison, browser resume and transcript invalidation) with local speech language defaulting to `zh`. When no demonstration audio exists, the Chinese reading page and sidebar self-study view offer Reading and recitation, segmenting confirmed passage paragraphs or poem lines directly into the sentence practice card without requiring external audio uploads; optional host TTS may read the current line aloud without fabricating audio timestamps.

The sentence practice card offers three deterministic client-side mask levels for Chinese, calling no model and generating no score:

- **Full text (shadowing)**: displays the complete line;
- **Leading-character clues**: keeps only the first 1–2 characters of each line or clause, masking remaining characters with `□` while keeping punctuation;
- **Blind recitation / dictation**: masks the full line, showing only punctuation or progress cues.

Completing either a recording or typed dictation allows submission. Recording requires an explicit click, enforces the two-minute and 6 MB cap, releases the microphone on exit and keeps audio upload fallback. Check recitation text uses local speech only (preserving the recording with recovery steps when models or FFmpeg are missing, never falling back to cloud services) and displays reference text, recognition draft and character-level differences for omissions, insertions or swaps; the learner edits and explicitly confirms the draft before submission, and changing the recording or sentence invalidates confirmation. The card states explicitly that comparison is self-review rather than a score, speech recognition cannot distinguish homophone typos (character accuracy requires written dictation or paper review), and typed pinyin input does not prove handwriting mastery.

<a id="tutoring-and-writing"></a>
## Conversational tutoring, courses and writing guidance

The `openmaic-teach` and `study` skills add primary Chinese lesson-type guidance, asking one small question per turn and waiting for actual answers before giving minimal hints without spoiling answers or dumping rigid templates:

- **Character and word lessons**: interactive cards for radical families, look-alike character checks, contextual polyphone selection and word-building chains;
- **Modern passage reading**: plot or timeline ordering cards, locating key sentences and character feelings using textbook illustrations, inferring word meaning from context, role-play reading and continuation;
- **Classical poems and short prose**: reading rhythm pauses, matching verses to textbook illustrations and minimal clues for key word meanings without front-loading full modern translations;
- **Reading comprehension**: a three-step Socratic loop of finding textual evidence, summarizing in the learner's own words and self-checking against key points.

For confirmed writing pages (`写话`, `习作`) or selected passages, conversational tutoring adds a lightweight `writing` entry reusing native messages, teaching aids and image attachments without building a standalone essay editor. Guidance runs in two stages: pre-writing uses 3–4 Socratic prompts to build an outline and a unit word bank inside a teaching aid while strictly prohibiting writing a full model essay; post-writing accepts typed drafts or photographed paper drafts and focuses on only 1–2 concrete improvements per turn (typos and punctuation, adding specific detail, staying on topic), waiting for the learner's revised draft. Original and revised drafts stay as actual practice evidence without essay grades, star ratings or mastery rates.

<a id="mistakes-and-paper-dictation"></a>
## Mistake categorization and paper dictation sheets

**Chinese mistake categorization and anti-autocorrection recognition (v1)**: error tags expand per subject, adding seven parent-confirmed Chinese categories: `pinyin` (pinyin and tones), `typo` (miswritten or look-alike characters), `polyphone` (polyphones), `word-usage` (word meaning and collocation), `recitation` (memory or dictation omissions and errors), `sentence` (sentence structure and punctuation) and `reading` (reading comprehension and prompt misreading). Chinese paper mistake recognition explicitly instructs vision models not to auto-correct handwritten misspellings into standard characters, requiring stroke-faithful transcription, marking suspected miswritten characters `[疑似错字]` and keeping clear cropped regions for parent visual review. Grouped mistake practice adapts hints to the confirmed error tags.

**Grid-ruled paper dictation and recitation sheets (v1.1 priority follow-up)**: builds on the [exams and quizzes](exams-spec.md) sealed versions, attempt codes, QR positioning, offline Phone upload queue and single-transaction parent confirmation:

- **One-step dictation/recitation drafts**: parents select entries from the Chinese wordbook (writing characters/words) or Chinese lessons (poems/recitation passages) to create a sealed paper draft; dictation items store standard pinyin, contextual cues and optional audio prompts before parent sealing;
- **Grid-ruled A4 printing**: student print sheets add character grid (`tianzi`), pinyin-plus-grid and recitation-line answer areas while keeping scoring guides excluded and retaining paper version, attempt code and positioning QR codes;
- **Anti-autocorrection transcription and word-by-word review**: after Phone return, the Host retains per-item image crops and runs anti-autocorrection transcription; the review screen shows the standard answer, character-level diff, cropped photo and transcript side by side. Parents confirm each item as correct, miswritten, partly correct or confirmed blank; missing pages or unreadable items block confirmation. One confirmation transaction links missed items to the Chinese mistake notebook (suggesting `typo` or `recitation` tags for parent confirmation) and updates wordbook review evidence, while later re-judgments synchronize links and profile derivations.

**Later evolution**: passage-grouped reading comprehension items (one shared passage linked to multiple sub-questions in both print and online modes) and Chinese short-answer / sentence-imitation items scored strictly through parent review against fixed rubrics.

<a id="workbench-and-profile"></a>
## Workbench and learning profile

The workbench home upgrades its compact Vocabulary button to a unified Wordbook entry that displays English vocabulary and Chinese wordbook tabs based on enabled textbooks in the workspace; when only one language subject is enabled, it opens directly into that subject without adding clutter to home.

Matching the English profile summary, the learning profile displays descriptive Chinese totals when filtering All or Chinese: Chinese reading/recitation/dictation submission counts, distinct lessons covered, Chinese wordbook totals across the five categories, and confirmed Chinese mistake counts by the seven error tags. The profile does not compute Chinese mastery percentages, recitation grades, handwriting scores or study duration; seven-day reviews keep using same-revision, actual-answer and multi-day stability rules.

<a id="constraints-and-storage"></a>
## Constraints and storage

- **Data isolation and persistence**: native conversations store Chinese conversational tutoring, role-play reading, writing drafts and revisions, audio recordings and confirmed self-review notes. The protected workspace SQLite database (see [Student storage](storage-v2.md)) adds `chinese_wordbook_entries` and `chinese_wordbook_receipts` while leaving `vocabulary_entries` strictly English; mistakes continue using `mistake_current`, and paper dictation sheets reuse the `exam_*` tables.
- **Determinism and authorization**: cross-session evidence checks session access per item; tiered masking, mixed character diffing, wordbook state derivation, profile totals and grid printing are purely deterministic and never trigger automatic model calls, external speech uploads or automatic daily study plans.
- **Revision and cancellation semantics**: textbook pages, audio transcripts, wordbook entries and mistakes validate revisions and content digests on every write or practice start; background recognition, local transcription and TTS support explicit cancellation with temporary-file cleanup, keeping existing inputs and originals on failure.

<a id="acceptance"></a>
## Acceptance

- **v1 acceptance**: mixed Chinese/English character diffing (omissions, insertions, typos, punctuation normalization) and mutually exclusive bilingual read-aloud; full-width Chinese punctuation matching and audio binding on Chinese exams; Chinese section folding, spacious layout, lesson playlists and role-play reading; Chinese wordbook extraction, selection capture, category deduplication, 2000-entry cap, idempotent receipts, revision conflicts, stale sources, three review modes and isolation from English vocabulary; tiered masking on both audio-backed and text-only Chinese lessons, local Chinese recitation transcription self-review (formats, two-minute decoded limit, stale segments, cancellation and confirmation invalidation) and homophone/typing disclaimers; Chinese tutoring and two-stage writing guidance without model essays or scores; seven Chinese error tags, anti-autocorrection prompts and permission-isolated Chinese profile summaries.
- **v1.1 acceptance**: one-step dictation/recitation paper generation from wordbook and lessons, A4 character-grid and pinyin-grid overflow checks and answer-free printing, Phone return with per-item cropped anti-autocorrection review, missing-page and unreadable blocking, and atomic transaction updates across grades, Chinese mistake links and re-judgments.
- **UI and real-environment checks**: run plugin `typecheck`, `build` and `vitest` tests, verify light, dark and narrow-sidebar layouts in an isolated real DSH profile, and separately record real child Chinese speech and handwritten typo recognition quality.

<a id="further-exploration"></a>
## Further Exploration

- [Listening and English learning](english-learning-spec.md) — sentence listening, local speech configuration, transcript drafts and English vocabulary.
- [Conversational tutoring and practice](tutoring-spec.md) — teaching-aid answers, grouped mistake practice and history-guided practice.
- [Learning workbench and personal profile](learning-profile-spec.md) — workbench navigation, evidence states and seven-day review.
- [Exams and quizzes](exams-spec.md) — sealed paper versions, A4 printing, Phone return and parent review transactions.
- [Knowledge library](knowledge-library.md) — textbook shelf, page parsing, reading and concept map.
- [Storage](storage-v2.md) — protected SQLite database and table ownership.

<a id="dev-note"></a>
## Dev Note

v1, v1.1 and v1.2 are implemented across `src/student/chinese-wordbook/` (including `grade-band.ts` grade adaptation and `hanzi-info.ts` offline character reference), `src/student/tutoring/recitation.ts`, `src/student/tutoring/writing-archive.ts`, `src/student/exams/chinese-dictation.ts`, `src/student/client/dictation-player.tsx`, `src/student/client/knowledge/chinese-ruby.tsx`, `src/student/client/writing-portfolio.tsx`, `src/student/client/text-diff.ts`, `src/student/client/chinese-wordbook-panel.tsx`, `src/student/client/recitation-practice.tsx`, `src/student/client/tutoring-recitation.tsx` and the updated reading, exam print/review, mistake and profile modules. Real child Chinese speech recognition accuracy, handwritten miswritten-character vision transcription fidelity and writing guidance effectiveness are not verified by automated tests and require dedicated real-world checks.
