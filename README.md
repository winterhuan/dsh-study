---
description: "Generate interactive courses from selected textbook pages and save official OpenMAIC results."
kind: "package-bundle"
---

# @winterhuan/dsh-study

English | [中文](README.zh.md)

## Summary

Select confirmed textbook pages, generate an interactive OpenMAIC course, and reopen its classroom from the course list. Student uploads the selected text and page images as attachments and saves the classroom’s original answers, feedback and official grades. Companion workbooks support local photo preflight, planned batch organization, Jev review and selected-page transcription. An existing learner profile is optional. The first Host startup removes superseded `.study` work artifacts and the Student record-store backup directory; supported schema versions 2 through 5 migrate to v6 without deleting supported learning records.

## Table of Contents

- [Use this package](#use-this-package)
- [Create exams and quizzes](#create-exams-and-quizzes)
- [Understand the implementation](#understand-the-implementation)
- [Further Exploration](#further-exploration)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="use-this-package"></a>
## Use this package

Build the checkout and install the package into an isolated DSH `0.4.0-rc.2` profile from the repository root:

```sh
pnpm run build
dsh plugin --profile student-preview add .
```

The profile layer adds the Student Host, Student mode, knowledge library and course sidebar. Restart the profile and refresh the browser after rebuilding. Local changes do not update a daily profile installed from a published Git version.

### Learn in the current conversation

Study uses the main model in the learning session to parse textbooks, transcribe mistakes and workbooks, generate exams, analyze concepts and prefetch similar questions. Choose a model that supports image input to process photos.

The right-side Learning workbench lets you continue a course, start focused practice or choose material. Selection follows textbook → lesson → Generate interactive course / Interactive learning; listening and mistakes enter the current conversation directly. The full library remains available for material management. Conversational learning gives the agent verified text, audio or question images; built-in tutoring guidance applies immediately, and the agent can load `openmaic-teach` for detailed subject templates.

OpenMAIC shows cards, quizzes and other aids beneath the reply. Check the answer below the card and choose **Send to tutor** to save it in the current conversation and receive follow-up based on the actual attempt; you can also type into the submission form. Mistakes begin with an independent retry, followed by hints, explanations from valid linked pages and a similar question. Card feedback is not an official grade; the course list still opens full classrooms and official results.

To listen sentence by sentence in the library, load the recording and choose **Review sentence text**. Enter each segment as `start seconds | end seconds | text`, save a draft and confirm after checking it against the recording. Reviewed text and times support sentence selection, looping, speed control and hidden text. In the tutoring message, choose **Load demonstration recording**, listen to a sentence, enter what you heard, record or upload your reading, then replay and submit it. Successful submission enables the next sentence. Reading recordings are limited to two minutes and 6 MB; without reviewed sentence times, practice uses the whole recording. Upload is available if microphone permission fails, and leaving the controls releases the microphone. A model that cannot read the recording states that limitation instead of guessing pronunciation scores.

Learning profile at the top saves personal details and parent observations, then builds knowledge states from actual answers. Records open the original conversation or course; unknown help never counts as independent performance. Listening restores the sentence position and text drafts in this browser; the Host confirms submitted state, and transcript revisions require selecting the sentence again. Unsubmitted recordings are not saved in browser storage; submit them before leaving.

The growth adventure lives in the right workbench. After choosing a theme, new answers with feedback can earn growth marks, including encouragement for mistakes. A question in the same material counts once, and every five steps unlocks a collectible. Switching themes and taking breaks preserve progress. Growth moments open original evidence; family agreements count five new goals after saving. Rewards do not change knowledge states or official grades.

The mistake association step can request up to three textbook suggestions. Review the verbatim evidence and page before selecting and saving a link. Filter the library by confirmed lesson or concept and select one to five questions for sequential practice in the current conversation. Suggestions use the current model and may incur charges; they never confirm links or grades automatically.

Smart concept attribution runs as a Host-owned background job in batches of three questions, so closing or switching the mistake shelf does not cancel it. Progress and completed suggestions are saved in the protected workspace database; after a timeout or Student restart, continue resumes at the unfinished batch. Stop finishes the current batch and keeps its results. A batch has a 30-minute absolute timeout by default and also stops after ten minutes without model stream activity; configure `assistanceTimeoutMs` from 1000 to 7200000 milliseconds and `diagnosisIdleTimeoutMs` from 1000 to 3600000 milliseconds. When the original response was not recorded, attribution may suggest a textbook concept but leaves error tags and diagnosis text empty.

Focused practice uses up to three valid answers for the same material and concept to ask a diagnostic question, then offer help and a new check based on the actual response. The profile’s seven-day review links progress, recurring difficulties and family practice suggestions to original evidence. For reviewed sentences, “Check reading text” uses local speech to produce an editable recognition draft for comparison and replay. Explicitly confirmed text accompanies the recording as self-review; it does not fill the listening answer or create pronunciation scores. The previous recording stays only in the current control; unsubmitted audio and review drafts do not survive refresh. See [conversational tutoring](docs/tutoring-spec.md), [learning workbench and profile](docs/learning-profile-spec.md) and [listening and English learning](docs/english-learning-spec.md).

### Generate and study a course

1. Open the knowledge library, choose a lesson or unit, select its pages, and choose Generate interactive course. Optionally specify teaching goals, pacing or a question count.
2. Student saves the request and source snapshot before generation. The agent designs activities suited to the textbook and school level that invite curiosity, participation and a sense of progress, then passes the course ID, design and user requirements for this course to `openmaic_generate`. The session shows the complete teaching requirement. Choose 确认生成 (Confirm generation) to upload the selected material and submit that exact text. Enter feedback to review a revised draft, or choose 暂不生成 (Not now) to keep the draft. OpenMAIC uses those requirements and attachments to generate the teaching sequence, interaction and rendering.
3. Use the course card to check generation, retry a failed request or open the ready classroom. Later visits reopen the same classroom. An upload failure or definite submission refusal can be retried on the same record; an unknown submission outcome blocks resubmission to avoid duplicate classrooms.
4. After submitting answers in the classroom, choose View learning results. Student reads and saves original questions, answers, feedback and official grades. Ungraded answers and no submissions have separate displays. Repeated reads retain previous answers and update available official feedback.

On Today, choose Start learning for a new classroom. Opening it adds it to Continue learning. Choose Finish classroom when done. Replay it from All courses. Parents can select the current lesson under Learning profile → Personal details → Textbook progress. Classroom and lesson progress are separate and neither changes grades. See [home recommendations](docs/learning-profile-spec.md).

### Use demonstration audio

Open a reviewed lesson and choose Add demonstration audio to import M4A, MP3 or WAV. Each file can be up to 20 MB and two hours long; an optional description or transcript can accompany it. Play originals, choose a speed or repeat them. Search includes recording names and descriptions. These are textbook or teacher demonstrations; playback does not create learning grades.

Generating a lesson or unit selects its recordings by default. Deselect any you do not need; each course accepts up to three. The confirmation lists the recordings, and the Host uploads their originals together with text and page images to OpenMAIC. Courses retain their original selection after recordings are removed from the library. Audio belongs to the whole lesson; selecting fewer pages does not trim it. If the lesson’s pages change, check and add the recording again. Sentence times require manual review. The player uses the linked recording in the library. Original-audio playback in the remote classroom depends on generation; the library keeps its own original player.

In the sentence editor, **Generate sentence draft** uses DSH local speech by default. Prepare the local model in DSH voice-input settings first. Study reuses that provider, decodes WAV/MP3/M4A with host FFmpeg, and drafts boundaries from audible pauses. Continuous audio is split at 30 seconds; this is not word-level alignment. Local generation supports recordings up to 10 minutes. Preview and correct text and boundaries, save, then confirm before sentence practice. Missing services, FFmpeg, or model preparation produce an error and keep manual editing available; audio is never silently sent to an external service.

Local defaults are `speech.mode: local`, `speech.providerId: sensevoice-local`, `speech.language: auto`, and `speech.ffmpegPath: ffmpeg`. To upload to an external service, explicitly set `speech.mode: external`, `speech.baseUrl`, `speech.apiKeyRef` (default `STUDY_SPEECH_API_KEY`), and `speech.model` (default `whisper-1`), with the matching DSH credential. The endpoint must support `/audio/transcriptions`, `verbose_json`, and segment timestamps over HTTPS or loopback HTTP. External mode sends original audio and textbook reference text and may incur charges. `assistanceTimeoutMs` defaults to 1800000 milliseconds (30 minutes; maximum 7200000); mistake attribution also uses `diagnosisIdleTimeoutMs`, defaulting to 600000 milliseconds (10 minutes without model stream activity). Failed generation preserves existing transcripts; successful request retries do not call the service again.

### Get help in the conversation

Ask a specific question in the learning session, such as "Help me understand how clouds form in What Am I?" or "I chose B for this question; why is it wrong?" The agent uses built-in Socratic tutoring guidance to ask questions and offer hints about the current difficulty, loading `openmaic-teach` when detailed subject templates are useful. It can use a teaching card, interactive widget or single slide when helpful. An existing course can supply textbook content and questions; tutoring neither requires a generated classroom nor precedes every generation request.

Use **Discuss this course** beside a course or **Explain this question** beside an official result to append its context to the current composer, preserving the existing draft and attachments. Edit the message and send it to start tutoring. Teaching cards, widgets and slides appear directly beneath the assistant reply; widgets and slides can be expanded.

Compatible teaching aids fill the answer form below them; choose **Send to tutor** so the assistant can respond to the attempt. Other observations can be described directly in chat. Practice feedback inside cards is not saved as an official OpenMAIC learning result. For a full classroom, select a course in the textbook library and confirm its teaching requirement.

### Configure OpenMAIC

In Plugins → Built-in plugin settings → Study → OpenMAIC authorization, save the account, password and access code. Blank fields retain saved values; secrets are not echoed into chat. Student uses the official service by default. Keep the account that owns existing classrooms.

Credentials resolve through the profile’s DSH provider, using `OPEN_MAIC_USER`, `OPEN_MAIC_PASSWORD` and `OPEN_MAIC_ACCESS_CODE` by default. The Host renews expiring authorization and verifies the learner identity. `openmaic.requestTimeoutMs` defaults to 30,000 and `openmaic.operationTimeoutMs` to 120,000. `openmaic.pollIntervalMs` defaults to 60,000 and `openmaic.maxWaitMs` to 600,000 for the generation tool. Canceling or timing out local waiting retains the remote job; resume with the same course ID. The Host submits the teaching requirement and material IDs following the [OpenMAIC generation flow](https://github.com/THU-MAIC/OpenMAIC/blob/main/skills/openmaic/references/generate-flow.md) and retains media warnings with the classroom result.

Continue classroom and Open classroom open the original course in a new tab of the current browser, using its existing login state. Users sign in on OpenMAIC when needed and ensure they use the classroom’s account; Study does not control the browser or fill login forms. If the tab is blocked, allow pop-ups for this site and retry. Generation and official result reads still use the account configured in the plugin.

### Import photographed textbooks

In the **Learning knowledge base**, select **Manage textbooks** to import photos and proofread Markdown with cropped illustrations. Study 0.5.7 and Phone 0.1.10 save original uploads and parsing requests together. The computer continues after the phone disconnects, parsing up to three pages per workspace concurrently; a failed page does not block the others. Repeating an upload or the same request does not reparse it. Update the computer before installing the phone update. Use Parse pending pages for older received pages that were never queued. Original photos are retained, and existing corrections and new parsing candidates are separate revisions. Review and build / rebuild knowledge parses pending pages, reviews text, generates candidates, and reviews and publishes knowledge. Failures retain candidates and records. Complete-book confirmation requires the expected page count, contiguous positions and confirmed proofreading. Exclude accidental duplicates. Explicitly link legitimate repeated pages to their original, counting both positions.

Knowledge processing runs automatically by default (`textbooks.autoProcess: true`), with a cumulative Jev budget of USD 1 per workspace (`textbooks.reviewBudgetUsd`); configure `jevBaseUrl` and `jevApiKey` under Plugins → Built-in plugin settings → Study → Jev review. `jevBaseUrl` defaults to `https://api.typesafe.ai`; enter the service root, optionally with a path prefix, and requests append `/v1/systemone`. The key input is masked; saving it blank preserves the existing key. A configured `jevApiKey` takes precedence over the server’s `TYPESAFE_API_KEY`, which is used when no key is configured. Once all expected pages are parsed, the system reviews text against originals, generates and reviews navigation and concepts, then confirms the book. Reward stickers and illegible handwriting may be omitted and do not block review; original photos remain intact. Printed textbook text, exercises and teaching illustrations must be retained. Partial neighboring pages at photo edges are outside the current page. Literal text checks preserve inline image symbols, table rows and word boundaries, and exclude image paths, empty table and quote markup, separators and proofreading markers; full drafts and illustrations remain in completeness requests, separate from literal checks so unrelated crops cannot replace the source page. Missing-content probabilities are inverted to acceptance scores before applying the same threshold. Automatic corrections receive the rejected content and criteria. Temporary model or network failures receive up to 3 attempts, delayed by 30 and 120 seconds, and resume after restart. Machine drafts allow 2 correction rounds; each page allows 3 directory generation attempts. Completed reviews and candidates are reused, previous drafts are retained, and manual edits are never replaced automatically. Exhausted attempts, missing pages, unresolved candidates or insufficient budget remain visible for correction and retry. Uncertain requests retain their cost reservations, and changing the limit does not clear past costs. Parsing, correction and generation model charges are separate.

Source checks rejected by Jev receive independent visual review against the original, draft and retained illustrations, with specific locations and content recorded as evidence. Proven false rejections can continue; actual omissions still require correction. Insufficient evidence or incomplete output cannot pass. Decisions bind to the source revision and survive restart; interrupted calls allow up to 3 attempts. The knowledge receipt retains the original Jev minimum, the uncontested minimum and independent evidence references without rewriting low scores. Navigation and concepts still require Jev review. Independent review uses the session’s main model, incurs separate charges and retains its record in the background processing project.

Live Jev network check after building: `node tests/student/review-network-probe.mjs`. The probe reads `TYPESAFE_API_KEY` and `TYPESAFE_PROXY_URL` from the environment, not the profile. For HTTP 451 check `textbooks.jevProxyUrl`; for HTTP 401 check `textbooks.jevApiKey`. Profile settings take precedence over environment variables in Study.

The phone transport is disabled by default. Configure the Student Host with `textbooks: { host: "specific LAN IP" | "auto", port: 3082, certFile: "absolute certificate path", keyFile: "absolute private key path" }` to serve `/student/textbooks/v1` over HTTPS in the same process. When `host` is `"auto"` or the configured IP is absent on local interfaces (for example after a DHCP lease change), Student selects a local private IPv4 covered by the certificate's SAN, hot-rebinds when the LAN IP changes, and advertises `_dsh-student._tcp` over mDNS (exposing only the protocol version and certificate pin prefix so paired phones can rediscover the new IP without re-scanning). If no local IP matches the certificate, Student disables only the phone listener with a warning so local study features keep running and reports the mismatch when pairing is requested. The management UI can keep listening on `127.0.0.1:3082`. Preserve other Student settings. Generate a ten-minute, single-device pairing grant from the authorized learning session; revocable device credentials grant only that workspace's textbook and mistake operations. Never give the phone management credentials. Phone 0.1.11 reuses its device identity when scanning a new code for the same certificate and workspace; the computer retains the original registration time, including after an IP change. Revoke older duplicate entries under Paired devices; devices are never merged by display name.

Files live under `.study/textbooks/<book>/pages/<page>/`: `page.json` references `original.*`, confirmed Markdown and `assets/*.png`. Provider failures and disconnections preserve originals and corrections. Restart scans persisted jobs. Parsing may incur provider charges.

After building, run `node tests/student/textbook-native.e2e.mjs` for isolated TLS, pairing, scoped native tool, conflict and revision-preservation acceptance with a deterministic model. The project's Jev workflow retains judgments, source digests and requests for actual transcription and directory review; fixture tests do not establish recognition accuracy.

Textbook management places the book list on the left, proofreading progress and page actions in the center, and phone pairing and devices on the right. Import, page-count settings and processing records expand on demand. Page counts reflect their current status. New parsing attempts retain the model, start time and **View parsing record** action; knowledge generation links its most recent page session. Textbook parsing, knowledge generation and mistake recognition run in a separate background directory and retain their native conversation and trace pages, without registering another workspace or adding a sidebar. The background task history is scoped to the current learning workspace, and linked records open in the existing conversation page. Completed records cannot resume as ordinary chats. Earlier import sessions in learning workspaces are archived without deleting logs; opening one restores it, and it can be archived again. Page parsing runs independently of whole-book processing, so a book being reviewed or indexed does not block new uploads. Whole-book reviews remain serial within each workspace to preserve the shared budget ledger. DSH session records retain model inputs and submissions. Older tasks without a saved session link are not automatically reprocessed.

After every active photo has a draft, automatic organization inspects each original, recognizes printed page numbers and arranges reading order. It selects the clearest complete shot of a repeated page and excludes partial shots with a retained complete replacement, blank photos and clearly unrelated photos. One transaction saves the selection; originals and transcriptions remain intact, and phone upload retries do not restore excluded shots. Management shows retained pages by default; Show excluded photos reveals reasons and recovery controls. Unique unclear or obscured pages remain for correction. Manually confirmed, edited or restored pages cannot be excluded automatically. Organization works without an expected count but does not infer whole-book completeness from uploads. If the previous expected count exactly matches the active photo count, exclusions reduce it accordingly. New photos or changed manual selections trigger organization again. Interrupted and temporary failures allow up to 3 attempts without publishing a partial order. Organization uses the main model, incurs separate charges and does not replace Jev review.

### Capture and organize mistakes

On the computer, Knowledge has three peer tabs in order: **Bookshelf → Mistake shelf → Manage textbooks**. On the phone, the mistake shelf follows textbooks within Books. Math, Chinese, English and other subjects each have their own notebook. The subject shelf prioritizes collected questions, with accurate counts, search and filters for unlinked, partial and changed links. A compact reminder opens unfinished intake. Rows load source previews on demand; details offer multiple regions on one photo, cross-page sources, full originals and zoom. Returning retains the list state. New phone intake inherits the subject and is created only after the first photo is saved; canceling capture or selection leaves no empty record. Opening a linked textbook page keeps its source-page pronunciation collapsed until you expand it separately; closing and reopening the page collapses pronunciation again.

The desktop mistake shelf starts loading when opened and pauses refreshes when another library tab is selected. Questions appear without waiting for textbook association choices; those choices share the bookshelf catalog. Catalog reads verify current Markdown digests, and database changes invalidate cached records.

Turning a textbook off under **Manage textbooks → Textbooks on the shelf** hides it from both the bookshelf and **My textbooks**. Turn it back on to restore it. Choices are saved in the computer’s learning workspace. Phone 0.1.12 hides the same book after syncing; imported pages and phone drafts are retained. The paired-device list updates every three seconds without a manual refresh.

On the phone, use **Books → Mistake shelf → Subject notebook → Capture mistakes** to photograph an exam or one question, or import photos. Photos are saved locally first. After capturing and syncing every page, choose **Recognize whole paper**. The Host sends all ordered photos from that intake to one vision task, joining passages, questions and answers across pages; each candidate can cite multiple source photos. Photos share the paper’s recognition status and session, with failure details and **View recognition record**. Failure retains originals and existing candidates; success atomically replaces untouched model candidates. Human edits block recognition reruns; continue reviewing or add questions manually. Its native Agent can only submit review candidates, without solving, grading or collecting automatically. Add questions manually, select their source regions, then review and confirm them into the notebook.

The Host also asks the selected vision model to check the actual crops together for each question. This may add latency and model charges. Incomplete or conflicting evidence needs manual review. On desktop, check the numbered photos and regions in reading order. Add, move, redraw or remove individual regions to include passages, diagrams and answers. Confirm whole photos and cross-page questions individually before collecting them. Keep the original intake open until all needed photos are included.

On the computer, open **Knowledge → Mistake shelf → Subject notebook** to review and search. Textbook readers also show related mistakes. Select links from current confirmed pages or reviewed chapters and concepts; content and index digests detect changed sources and prompt reconfirmation. Review proceeds through **Review question → Link textbook**, with actions in a fixed footer. Reference answers are optional; collecting without a link requires a reason, and an unavailable catalog preserves existing links. Consecutive review stays within the selected intake and leads to completion checks after the last question. Textbook management can correct the subject without removing whole-book confirmation when the page count is unchanged. Links do not generate lessons or learning scores.

Use **Knowledge → Manage textbooks → Pair Phone** for a ten-minute grant covering both textbooks and mistakes. Existing textbook grants require pairing again to gain mistake access. Phones can confirm offline and show local-only status until the Host receives the content. Concurrent edits retain the current local edit for explicit review; failures never replace confirmed content.

Each question retains only its latest confirmed content, necessary source photos and textbook links. Unfinished intake retains one current candidate; **Finish intake** requires recognition to finish, all candidates to be reviewed and explicit confirmation that the phone has no pending photos; it removes only unreferenced photos. **Clean empty intake** deletes an intake without photos or questions after confirmation. The Host rechecks inside the write transaction to protect concurrent additions. Removal is permanent, without revision archives or a recycle bin. Phone Room holds the current cache and one pending edit; the Host stores questions in the existing protected `records.sqlite` and originals under `.study/mistake-sources/<batch>/pages/<page>/original`. Only identifiers and revision markers needed for retries, conflicts and deletion synchronization remain. Back up the database and source directory together. DSH recognition sessions separately retain input images, model output and candidate submissions; finishing intake or removing a mistake does not delete those sessions. DSH session management owns their cleanup.

Recognition uses restricted native sessions. DSH still manages request-image attachment caches; business cleanup does not remove shared attachments that other sessions may reference. Each intake supports 40 photos of up to 20 MB and 60 megapixels, with up to 20 source regions and 20 textbook links per question. Human review is required. Failed or interrupted recognition needs explicit retry and may incur another model charge.

English vocabulary cards and reading selections show letter patterns for ASCII words up to 40 letters. Reviewed English lessons support role-play with visible or hidden hints. Teaching-aid answers can include a recorded response for replay and submission; only actual attempts are retained, with no invented pronunciation scores or mastery rates. English questions can use TTS or a verified textbook recording segment. Read-aloud text is hidden from students by default and visible during parent review; printed student sheets only mark listening questions.

<a id="create-exams-and-quizzes"></a>
### Create exams and quizzes

For a completed school paper, use **Import school paper** in **Exams and quizzes**. Upload photos in page order, then transcribe each page or enter questions manually. Check every question against the original before saving the page. Wrong and partially correct answers enter the mistake book. Study does not calculate a total score for school papers.

Open **Exams and quizzes** from the right-side Learning workbench. Choose a confirmed textbook, lesson and concepts, then set quiz or exam rules, question types, count, total points and the first attempt mode. Study uses the Session's selected model to create a draft; review the student paper and separate answer guide, edit the questions, save, and start an attempt. Papers remain editable. Each attempt keeps its answers and scoring evidence when the current paper changes. Generation may incur model charges. See the [exams and quizzes specification](docs/exams-spec.md) for supported question types, scoring, review states and data ownership.

An online attempt saves answers as you work and resumes after navigation or refresh. The browser also keeps unsaved drafts scoped to the workspace and attempt, restoring them only while the same attempt remains in progress at the same revision. Resuming restores recorded quiz hints; a retake starts with none. Exams provide no hint before submission. After submission, a parent opens Review manually, checks each question against the accepted answers and scoring guide, and confirms the result. Creating an attempt requires confirmation and also offers resuming an existing attempt in progress. For paper, print the student paper, then collect page photos with a Phone paired for exam uploads in the same workspace. The Phone keeps photos queued offline until the Host acknowledges them. Review the source images and transcriptions before confirmation; missing pages, unreadable answers and pending judgments cannot become zero by default. Reprinting resumes the same attempt, while an explicit retake creates another attempt and preserves the earlier result.

<a id="textbook-sources"></a>

<a id="use-the-knowledge-map"></a>
### Browse textbook sources

The library connects the reviewed directory, whole-lesson Markdown, concept links and original page images. Changed or unreviewed sources remain readable, but course generation requires a current reviewed index and confirmed selected pages. Reading concepts does not create learning results.

-----

<a id="understand-the-implementation"></a>
## Understand the implementation

This repository forks [THU-MAIC/dsh-openmaic](https://github.com/THU-MAIC/dsh-openmaic) at `09c1693cfe83224db89fdd4abd245ac9174d3a05`. The [profile patch](cordis.patch.yml) mounts one Study package. [OpenMAIC tools](src/index.ts) register directly; [textbook and record modules](src/student/index.ts) share the Host, and [one client](src/client/index.tsx) combines textbook UI and teaching cards. The package does not install or intercept another OpenMAIC plugin.

<details>
<summary>Implementation internals — click to expand</summary>

[Course operations](src/student/records/courses.ts) preserve a stable request identity and the selected material before contacting OpenMAIC. [Generation](src/student/openmaic/generation.ts) uploads material IDs, retains the accepted job and polls it on continuation. Images are converted to WebP within 2,000 × 2,000 pixels; originals remain in the textbook library.

[Result reads](src/student/openmaic/feedback.ts) use the original account, classroom and response identities. A changed original answer is rejected. Later reads without a review retain a saved grade; unavailable service reads return saved results with a stale notice. Authentication or identity errors are not hidden by cached results.

The [record store](src/student/records/store.ts) uses `$DSH_HOME/student-records/<workspace-hash>/records.sqlite`, with `~/.dsh` as the default home. Normal writes require a protected database outside agent-writable roots. Textbook files remain in the workspace. [Storage details](docs/storage-v2.md) define cutover and persistence.

When replacing `@winterhuan/dsh-student`, remove its package layer before adding Study to the same profile; retain the `student` Host configuration and preset ID. Database paths, credential keys and course/job IDs remain unchanged. The existing cutover marker is reused. On first use, cutover removes superseded `.study` work artifacts and the Student record-store backup directory; it does not delete migrated course, answer or review records. Supported schema versions 2 through 5 migrate transactionally to v6. Back up the database and workspace-owned textbook files before upgrading. Student offers no in-app backup or restore operation.

</details>

-----

<a id="further-exploration"></a>
## Further Exploration

- [Study skill](knowledge/skills/study/SKILL.md) — engaging course design, selected material and generation retries.
- [Integrated knowledge base](docs/knowledge-library.md) — library navigation, reviewed textbook catalog and Jev review.
- [Companion workbook intake](docs/workbooks-spec.md) — batch preflight, page organization, Jev verification and lesson practice.
- [Conversational tutoring and practice](docs/tutoring-spec.md) — teaching-aid answers, recent learning, mistake assistance and history-guided practice.
- [Listening and English learning](docs/english-learning-spec.md) — sentence listening, local reading self-review, transcript drafts, English reading and vocabulary notebook.
- [Chinese learning](docs/chinese-learning-spec.md) — Chinese reading, wordbook, tiered recitation and dictation self-review, writing guidance, mistake categorization and grid-ruled dictation/recitation sheets (v1 and v1.1 implemented).
- [Math learning](docs/math-learning-spec.md) — math formula rendering and input, textbook reading, CPA tutoring, mistake categorization, math exams and mental-math generation, and formula notebook.
- [Learning workbench and personal profile](docs/learning-profile-spec.md) — navigation, actual-answer evidence, focused practice and seven-day review.
- [Learning continuity](docs/learning-continuity-spec.md) covers source-bound answers, assessment recovery, workspace resume and the parent overview.
- [Learning flow and onboarding](docs/learning-flow-spec.md) — cold-start onboarding, mode hierarchy and lightweight listening entry.
- [Responsive learning flow](docs/responsive-learning-spec.md) — three-tier action routing, single-step feedback, local deterministic practice runner, question prefetching and multi-step practice packs.
- [Learning companion](docs/learning-companion-spec.md) — floating 3D/2D companion personas, contextual guidance and tiered TTS lip-sync.
- [Learning rewards](docs/learning-rewards-spec.md) — adventure collections, actual-answer awards and family agreements.
- [Exams and quizzes](docs/exams-spec.md) — editable papers, online and paper attempts, Phone return, parent review and evidence.
- [Storage](docs/storage-v2.md) — protected SQLite ownership, relational records and schema migration.

<a id="model-experience"></a>
## Model Experience

### Course generation

#### What the model sees

`study_course read` returns selected demonstration names, descriptions, durations and source identities in `request.audio`. Original recordings upload separately, without Base64 in the model context. `study` guides the model to specify listening or repetition activities in the teaching requirement and to distinguish demonstrations from learner answers. Student uses the official `openmaic_generate` description, generation parameters, prompt and text result, with a required `blockId` for the selected Student course. Its transport adds authenticated attachments and durable job storage. After generation, the agent shares the classroom URL and media warnings. When the user requests a review, the agent reads the classroom JSON through `study_course review` and checks it for errors against the textbook and approved requirements. Study's system instructions tell the agent to load `study`, design activities suited to the textbook and school level, and put the concrete design in `requirement`; the skill text is not automatically appended to the remote request. Explicit user choices about style, pacing and question counts take priority. Generation does not require conversational teaching or display skills. The user requirements for this course remain in the outgoing request when the agent adds instructions; combined instructions over 8,000 UTF-16 units are rejected without truncation. Accepted courses retain the original requirements and design when resumed, without redesigning the classroom. Successful generation does not establish that the interactions work or that children enjoy the lesson. Textbook organization runs in a separate background session with only `textbook_photos` and `textbook_organization_submit`. The model inspects up to 8 originals and draft excerpts per call, enlarges exclusions and replacements, and submits every active photo with its selection and evidence. The Host validates publication; the session cannot operate files, terminals or learning records. Mistake recognition receives all ordered paper images and page identifiers in a separate session with only `mistake_submit`. Submissions include question text, the student answer, visible marking and multiple source regions with page identifiers. Cross-page context is visible in one request; candidates still require human review. Conversational tutoring receives verified material and attachments in a native user message. Built-in tutoring guidance applies immediately; the agent loads `openmaic-teach` for detailed subject templates and a display skill when it uses a teaching aid.

#### Token effect

The native first-turn snapshot covers tools and system instructions, including skill routing for conversational tutoring and textbook generation. `openmaic-teach` and display skills load on demand; textbook generation materials are uploaded separately. These fixed-density estimates do not measure provider billing or a complete course. Organization adds a separate prompt and on-demand images, with no additional first-turn tutoring context; image counts and detail requests determine additional usage. Whole-paper recognition adds image input proportional to its photo count. Its instructions and submission schema do not enter the first tutoring turn; each retry uses a separate recognition session.

#### KV Cache effect

Skills load on demand and tools use ordinary DSH history. Student does not rewrite previous messages or launch a separate course-review model context. The textbook selection message includes the user’s requirements in model-visible text.

### Conversational assessment

#### What the model sees

Tutoring includes nonempty school progress and recent goals as parent-provided JSON for pacing. When loaded for detailed subject guidance, `openmaic-teach` asks the tutor to wait for an explicit answer, inspect it by `attemptId` and close the session using observed work. A plain-text answer refers to the material from its original turn. Unbound answers carry no feedback request. Grouped questions and notebook entries carry `[targetId=...]`. `study_learning_feedback` inspection returns `audioOnly`, `targets` and `submittedTargetId`. Use the submitted ID when available, or choose an unambiguous `targetId` from the original selection. Removed entries retain their IDs. A changed index yields an empty concept list. Audio-only answers require `outcome: unknown`.

#### Token effect

The feedback tool adds a fixed definition. A tutoring request can include up to 500 characters each for progress and goals. Item IDs and inspection results scale with the selected batch.

#### KV Cache effect

Recovery opens an editable draft in the original session. The prompt enters the conversation only when the user sends it. Previous messages stay unchanged.

### Material assistance and recent learning

#### What the model sees

Mistake link suggestions run in a separate background session using the selected chat model. The model receives the question and at most twelve candidate source excerpts, each capped at 8,000 characters, and can only return up to three suggestions through `study_assist_submit`. The Host checks verbatim evidence and current revisions before returning choices for human review. Transcript drafting reuses the prepared local speech provider by default, independently of the chat model; only explicit external mode sends original audio and textbook vocabulary to an endpoint. Recent learning reads native history without invoking a model. Profile reads do not invoke a model. `study_learning_feedback` receives an actual submission identity from the current session, inspects allowed lesson concepts and records a reasoned formative judgment. It cannot create an answer, rewrite official grades or claim mastery. Focused practice reads the last three authorized answers for the exact source, bounding each question, answer and feedback to 1,200 characters, and records them in the current native message as labeled historical data. The seven-day review makes no model calls. Reading self-review uses local speech without the expected reference text; recognized and user-confirmed text enters the original conversation only on explicit submission, without changing listening answers or official grades.

#### Token effect

Link suggestions add only their on-demand task context. Local transcription uses host CPU and memory without an external speech API charge. External-mode costs depend on the service and recording length.

#### KV Cache effect

Each suggestion request has its own bounded context. Recent-learning reads do not rewrite native history or alter the tutoring prompt prefix. The feedback tool adds a fixed tool definition and appends judgments and results after answers on demand, without rewriting sent messages.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- One course accepts at most 20 pages, 8 MiB of Markdown and 32 MiB of converted images, with 5 MiB per image. Choose fewer pages when a limit is exceeded.
- OpenMAIC and the configured model determine teaching quality and official grading. Student preserves returned results without independently certifying them.
- The course list shows the most recent 80 courses for the current workspace owner. A single Host owns writes; independent offline editing is unsupported.
- Cutover removes old learning history and learning backups. It does not provide an in-place downgrade or merge older backups into new results.
- Classrooms open in the current browser; users handle sign-in and account consistency. Automated tests do not establish classroom teaching effectiveness or phone offline behavior.

<a id="dev-note"></a>
### Dev Note

None.
