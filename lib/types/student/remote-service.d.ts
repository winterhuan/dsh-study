import type { Context } from '@deepseek-ai/cordis';
import z from '@deepseek-ai/schemastery';
import { type z as Zod } from 'zod';
import { TypertRemoteService, type Principal } from '@deepseek-ai/dsh-typert-protocol';
import type { attemptMaterialSchema } from './profile/schema.ts';
import type { TtsReply, TtsRequest } from './tts/config.ts';
import type { RenderExplainerMp4Reply, RenderExplainerMp4Request } from './video/schema.ts';
import { type LinkSuggestion } from './mistakes/suggestions.ts';
import { type MistakeDiagnosisJob } from './mistakes/diagnosis.ts';
import { type Mistake } from './mistakes/schema.ts';
import type { RecentEntry } from './tutoring/recent.ts';
import { type TutoringAnswer } from './tutoring/answer.ts';
import { type RecitationSegment } from './tutoring/recitation.ts';
import { type TutoringAudioSelection, type TutoringSelection } from './tutoring/schema.ts';
import { type TranscriptCommand, type AudioTranscript } from './knowledge/transcript.ts';
import { type CourseCommand } from './records/courses.ts';
import { type PanelIntent } from './panel-intent.ts';
import type { TextbookReply } from './textbooks/schema.ts';
import type { TextbookDevice, TextbookPairing } from './textbooks/service.ts';
import { type ChineseDictationPaperRequest, type EnglishDictationPaperRequest, type ExamAttemptView, type ExamGenerationRequest, type ExamVersionReceipt, type MistakeExamRequest, type WorkbookPaperReply, type WorkbookPaperRequest } from './exams/schema.ts';
import { type WorkbookReply } from './workbooks/schema.ts';
import { type CadenceCommand, type CadencePaperRequest, type CadenceCheckIn, type EnglishTouch, type ReadingEntry } from './cadence/schema.ts';
import { type ReadingCommand, type ReadingReply } from './reading/schema.ts';
import { type PracticeCommand, type PracticeReply } from './practice/schema.ts';
import type { KnowledgeRequest, KnowledgeReply } from './knowledge/schema.ts';
import { type AudioUpload, type LessonAudio } from './knowledge/audio-schema.ts';
import { type VocabularyCommand, type VocabularyReply } from './vocabulary/schema.ts';
import { type ChineseWordCommand, type ChineseWordReply } from './chinese-wordbook/schema.ts';
import { type MathNotebookCommand, type MathNotebookReply } from './math-notebook/schema.ts';
import type { StudentJsonValue, StudentPanelReply, StudentPanelRequest, StudentQueryRequest, StudentQueryResult, StudentSessionId, StudentTransportConfig, StudentWatchFrame } from './types.ts';
declare module '@deepseek-ai/dsh-llm' {
    interface MessageSourceMap {
        /** Authenticated panel input; source metadata is intent, not verified learning evidence. */
        'student-panel': {
            kind: 'user';
            rpcId: string;
            principal?: Principal;
            studentRequestHash: string;
            studentIntent?: PanelIntent;
            studentAudio?: TutoringAudioSelection;
            studentRecitation?: {
                bookId: string;
                lessonId: string;
                indexSha256: string;
                contentSha256: string;
                title: string;
                subject?: 'chinese' | 'english';
                segments: RecitationSegment[];
            };
            studentLearning?: {
                title: string;
                selection: TutoringSelection;
                material?: Zod.infer<typeof attemptMaterialSchema>;
            };
            studentAttempt?: {
                question: string;
                answer: string;
                recording: boolean;
                targetId?: string;
                material?: Zod.infer<typeof attemptMaterialSchema>;
            };
        };
    }
}
declare module '@deepseek-ai/cordis' {
    interface Context {
        /** Student queries and explicit manual saves scoped to registered main Session identities. */
        student: StudentRemote;
    }
}
declare module '@deepseek-ai/dsh-typert-protocol' {
    interface RemoteErrorDetailsMap {
        /** Student queries and saves require an existing registered main Agent. */
        'student/main-session-required': Record<string, never>;
    }
}
/** Host owner for the generated student Remote namespace. */
export declare class StudentRemote extends TypertRemoteService {
    private readonly config;
    private readonly panelIntents;
    private readonly assistance;
    private readonly shutdown;
    private readonly jobs;
    private readonly diagnosisJobs;
    private readonly variantPrefetcher;
    static inject: string[];
    static Config: z<StudentTransportConfig>;
    /**
     * @param ctx - Host services containing authorized native Agent lookups.
     * @param config - validated refresh interval and complete wire-response limit.
     */
    constructor(ctx: Context, config: StudentTransportConfig);
    private get assistanceTimeoutMs();
    private trackJob;
    private resolveMainSessionHeader;
    private readCatalog;
    private runReadingCheck;
    private synthesizeSpeechInternal;
    private findInboxMessage;
    private withRecords;
    /** Synthesize short spoken guidance for the learning companion using configured local/browser/external policy.
     * @param sessionId - Authorized main Session identity.
     * @param request - Companion text, optional language, voice and playback speed.
     * @param signal - Cancels in-flight local or external TTS synthesis.
     * @returns Either base64 audio bytes for real-time lip-sync or browser-TTS delegation.
     */
    synthesizeSpeech(sessionId: StudentSessionId, request: TtsRequest, signal: AbortSignal): Promise<TtsReply>;
    /** Render a HyperFrames-compatible study explainer into a local MP4 video with optional Student TTS narration.
     * @param sessionId - Authorized main Session identity owning the workspace.
     * @param request - Validated explainer HTML, title, fps, and audio/save options.
     * @param signal - Cancels headless browser capture or FFmpeg muxing.
     * @returns Encoded MP4 metadata, workspace relative path when saved, and inline base64 when under the wire cap.
     */
    renderExplainerMp4(sessionId: StudentSessionId, request: RenderExplainerMp4Request, signal: AbortSignal): Promise<RenderExplainerMp4Reply>;
    /** Read a library in an authorized main Session's workspace, including a cold Session.
     * @param sessionId - Native Session whose header owns the workspace.
     * @param request - Catalog or exact page/image identity.
     * @param signal - Cancels bounded filesystem reads.
     * @returns Navigation metadata or one source, without tutor activation.
     */
    knowledge(sessionId: StudentSessionId, request: KnowledgeRequest, signal: AbortSignal): Promise<KnowledgeReply>;
    /** Apply a textbook command within the authorized main Session's workspace.
     * @param sessionId - Authorized main Session.
     * @param request - Validated library operation and observed revisions.
     * @param signal - Cancellation while resolving the Session.
     * @returns Persisted library state after the operation.
     */
    textbooks(sessionId: StudentSessionId, request: StudentJsonValue, signal: AbortSignal): Promise<TextbookReply>;
    /** List retained Student worker sessions for the authorized learning workspace.
     * @param sessionId - Main Session that owns the task directory.
     * @param signal - Cancels session indexing and title reads.
     * @returns Recent task records without exposing another workspace's sessions.
     */
    textbookTaskSessions(sessionId: StudentSessionId, signal: AbortSignal): Promise<{
        id: string;
        title: string;
        createdAt: number;
    }[]>;
    /** Issue a one-time phone pairing grant; this never reveals the DSH management credential.
     * @param sessionId - Authorized main Session.
     * @param signal - Cancellation while resolving the Session.
     * @returns Expiring grant with the HTTPS address and certificate pin.
     */
    textbookPair(sessionId: StudentSessionId, signal: AbortSignal): Promise<TextbookPairing>;
    /** List or revoke only the devices paired with this workspace.
     * @param sessionId - Authorized main Session.
     * @param revoke - Optional device identity whose grant should be removed.
     * @param signal - Cancellation while resolving the Session.
     * @returns Remaining devices without secret credentials.
     */
    textbookDevices(sessionId: StudentSessionId, revoke: string | undefined, signal: AbortSignal): Promise<TextbookDevice[]>;
    /** Admit a browser-selected textbook image through the same durable phone upload owner.
     * @param sessionId - Authorized main Session.
     * @param request - Stable page identity, position and bounded base64 photo.
     * @param signal - Cancellation while resolving the Session.
     * @returns Saved page referencing the retained original.
     */
    textbookUpload(sessionId: StudentSessionId, request: {
        bookId: string;
        pageId: string;
        position: number;
        printedPage: string;
        requestId?: string;
        data: string;
    }, signal: AbortSignal): Promise<TextbookReply>;
    /** Save a teacher recording against the reviewed lesson shown in the library.
     * @param sessionId - Authorized main Session owning the textbook.
     * @param request - Original audio and the observed lesson identity.
     * @param signal - Cancels before committing the recording.
     * @returns Retained source metadata; duplicate originals reuse their identity.
     */
    textbookAudioUpload(sessionId: StudentSessionId, request: AudioUpload, signal: AbortSignal): Promise<LessonAudio>;
    /** Remove a demonstration from the library while retaining sources of existing courses.
     * @param sessionId - Authorized main Session owning the textbook.
     * @param bookId - Owning textbook.
     * @param audioId - Recording association to remove.
     * @param signal - Cancels before the mutation.
     */
    textbookAudioRemove(sessionId: StudentSessionId, bookId: string, audioId: string, signal: AbortSignal): Promise<void>;
    /** Read a page-owned image for desktop proofreading without exposing arbitrary workspace paths.
     * @param sessionId - Authorized main Session.
     * @param bookId - Owning book identity.
     * @param pageId - Owning page identity.
     * @param kind - Original photo or cropped illustration.
     * @param index - Illustration index, ignored for originals.
     * @param candidate - Select the candidate's illustrations when true.
     * @param revision - Observed page revision, checked for illustrations.
     * @param signal - Cancellation while resolving the Session.
     * @returns Bounded base64 image and media type.
     */
    textbookImage(sessionId: StudentSessionId, bookId: string, pageId: string, kind: 'original' | 'asset', index: number, candidate: boolean, revision: number, signal: AbortSignal): Promise<{
        data: string;
        mediaType: string;
    }>;
    /** Import and review one school paper with authorized workspace access.
     * @param sessionId - Active study session.
     * @param request - Page or manifest command.
     * @param signal - Cancels transcription before commit.
     * @returns Paper metadata or one reviewed page.
     */
    schoolPapers(sessionId: StudentSessionId, request: StudentJsonValue, signal: AbortSignal): Promise<StudentJsonValue>;
    /** Current mistake operations share the phone validation and storage owner.
     * @param sessionId - Authorized main Session.
     * @param request - Validated operation, including observed revision for mutations.
     * @param signal - Cancellation while resolving the Session.
     * @returns Current records and pagination cursors; stale mutations reject.
     */
    mistakes(sessionId: StudentSessionId, request: StudentJsonValue, signal: AbortSignal): Promise<StudentJsonValue>;
    /** Explicitly grants textbook and mistake access to a newly paired phone.
     * @param sessionId - Authorized main Session.
     * @param signal - Cancellation while resolving the Session.
     * @returns Expiring single-use pairing credentials for this workspace.
     */
    mistakePair(sessionId: StudentSessionId, signal: AbortSignal): Promise<TextbookPairing>;
    /** Create a short-lived grant for paper-attempt uploads in this workspace.
     * @param sessionId - Authorized main Session whose workspace owns the paper attempts.
     * @param signal - Cancellation while resolving the Session.
     * @returns Pairing credentials scoped to exam uploads in this workspace.
     */
    examPair(sessionId: StudentSessionId, signal: AbortSignal): Promise<TextbookPairing>;
    /** Browse and maintain the authorized learner's knowledge graph.
     * @param sessionId - Authorized main Session.
     * @param request - Graph query or edit.
     * @param signal - Cancels access to the workspace.
     * @returns Points, typed relations and the selected point's evidence.
     */
    knowledgeGraph(sessionId: StudentSessionId, request: StudentJsonValue, signal: AbortSignal): Promise<StudentJsonValue>;
    /** Review bank questions and run independent activities for this learner and term.
     * @param sessionId - Authorized main Session.
     * @param request - Question, assignment, practice or paper operation.
     * @param signal - Cancels access to the workspace.
     * @returns Scoped results for the question bank and its activity editor.
     */
    questionBank(sessionId: StudentSessionId, request: StudentJsonValue, signal: AbortSignal): Promise<StudentJsonValue>;
    /** Read, transcribe or review workbook pages for the active learner and term.
     * @param sessionId - Authorized main session.
     * @param request - Page operation with the revision observed by the caller.
     * @param signal - Cancels catalog reads and model work.
     * @returns A scoped directory, selected page or image.
     */
    workbooks(sessionId: StudentSessionId, request: StudentJsonValue, signal: AbortSignal): Promise<WorkbookReply>;
    /** Read or mutate Study papers and attempts in the authorized workspace.
     * @param sessionId - Authorized main Session that owns the workspace records.
     * @param request - Validated read or mutation, including request IDs and revisions for writes.
     * @param signal - Cancellation while resolving the Session or before returning the result.
     * @returns The requested paper data, attempt state, hint receipt or updated record.
     */
    exams(sessionId: StudentSessionId, request: StudentJsonValue, signal: AbortSignal): Promise<StudentJsonValue>;
    /** Generate a reviewable draft from exact, currently confirmed textbook sources.
     * @param sessionId - Authorized main Session whose selected model generates the questions.
     * @param request - Idempotent request tied to the current textbook index and selected concepts.
     * @param signal - Cancellation for source reads and model generation.
     * @returns The persisted draft receipt, or the original receipt for a completed retry.
     */
    generateExam(sessionId: StudentSessionId, request: ExamGenerationRequest, signal: AbortSignal): Promise<ExamVersionReceipt>;
    /** Deterministically list confirmed Chinese lesson sentences for parent-selected recitation sheets.
     * @param sessionId - Authorized main Session.
     * @param bookId - Confirmed Chinese textbook ID.
     * @param lessonId - Lesson ID inside the current index.
     * @param signal - Cancellation for textbook page reads.
     * @returns Ordered deterministic segments stripped of supplementary tables.
     */
    chineseLessonPassages(sessionId: StudentSessionId, bookId: string, lessonId: string, signal: AbortSignal): Promise<RecitationSegment[]>;
    private resolveDictationContext;
    private listSubjectMistakes;
    private saveExamDraft;
    private resolveDictationWordbook;
    /** Deterministically create an editable Chinese dictation or recitation paper draft without calling a model.
     * @param sessionId - Authorized main Session.
     * @param request - Selected Chinese wordbook entries or confirmed lesson sentences and print grid style.
     * @param signal - Cancellation before saving the draft.
     * @returns The saved draft receipt, idempotent by requestId.
     */
    createChineseDictationPaper(sessionId: StudentSessionId, request: ChineseDictationPaperRequest, signal: AbortSignal): Promise<ExamVersionReceipt>;
    /** List confirmed Chinese mistakes with reference answers for deterministic retest dictation sheets.
     * @param sessionId - Authorized main Session owning the workspace.
     * @param signal - Cancels store reads.
     * @returns Confirmed Chinese mistakes suitable for re-dictation or re-recitation.
     */
    listChineseMistakes(sessionId: StudentSessionId, signal: AbortSignal): Promise<Mistake[]>;
    /** Deterministically create an editable English dictation or spelling paper draft without calling a model.
     * @param sessionId - Authorized main Session.
     * @param request - Selected English vocabulary entries or confirmed English mistakes and four-line/lined print style.
     * @param signal - Cancellation before saving the draft.
     * @returns The saved draft receipt, idempotent by requestId.
     */
    createEnglishDictationPaper(sessionId: StudentSessionId, request: EnglishDictationPaperRequest, signal: AbortSignal): Promise<ExamVersionReceipt>;
    /** List confirmed English mistakes with reference answers for deterministic re-dictation sheets.
     * @param sessionId - Authorized main Session owning the workspace.
     * @param signal - Cancels store reads.
     * @returns Confirmed English mistakes suitable for re-dictation.
     */
    listEnglishMistakes(sessionId: StudentSessionId, signal: AbortSignal): Promise<Mistake[]>;
    /** Build a math or English mistake redo draft (zero-LLM) or transfer-variant consolidation draft for parent sealing.
     * @param sessionId - Authorized main Session owning the workspace.
     * @param request - Selected confirmed math or English mistakes and redo/variant mode.
     * @param signal - Cancels reads or variant generation.
     * @returns Editable ExamVersionReceipt saved as an editable paper.
     */
    createMistakeExam(sessionId: StudentSessionId, request: MistakeExamRequest, signal: AbortSignal): Promise<ExamVersionReceipt>;
    /** Update cadence review completion, English daily continuity touch, or Chinese reading accumulation.
     * @param sessionId - Authorized main Student session.
     * @param command - Validated cadence mutation command.
     * @param signal - Cancellation before committing.
     * @returns Updated window check-in, English touch, or reading entry receipt.
     */
    cadence(sessionId: StudentSessionId, command: CadenceCommand, signal: AbortSignal): Promise<{
        checkIn?: CadenceCheckIn;
        englishTouch?: EnglishTouch;
        reading?: ReadingEntry;
        removed?: boolean;
    }>;
    /** Manage the extracurricular reading shelf (paper books) and private imported passage library.
     * @param sessionId - Authorized main Student session.
     * @param command - Validated reading shelf or passage library command.
     * @param signal - Cancellation before committing.
     * @returns Current reading shelf books, private passages, and grade-sorted recommendations.
     */
    reading(sessionId: StudentSessionId, command: ReadingCommand, signal: AbortSignal): Promise<ReadingReply>;
    /** Build a zero-LLM review paper draft for a daily, weekly or monthly window from period mistakes and workbook questions.
     * @param sessionId - Authorized main Student session.
     * @param request - Period, window key, subject and paper identity.
     * @param signal - Cancellation before saving the draft.
     * @returns Saved ExamVersion receipt ready to open in the Exams panel.
     */
    createCadencePaper(sessionId: StudentSessionId, request: CadencePaperRequest, signal: AbortSignal): Promise<ExamVersionReceipt>;
    /** Deterministically bridge workbook practice pages into the structured Exams paper engine, optionally starting an attempt.
     * @param sessionId - Authorized main Session owning the workspace records.
     * @param request - Workbook, textbook, page IDs, first mode, start-now flag and unfinished-only scope.
     * @param signal - Cancellation before building, saving or starting the paper.
     * @returns The saved version identity, optional started attempt identity and draft receipt.
     */
    createWorkbookPaper(sessionId: StudentSessionId, request: WorkbookPaperRequest, signal: AbortSignal): Promise<WorkbookPaperReply>;
    /** Transcribe selected paper photos; revision checks preserve concurrent parent edits.
     * @param sessionId - Authorized main Session that owns the paper attempt.
     * @param attemptId - Paper attempt whose selected page photos will be transcribed.
     * @param requestId - Stable identity for this transcription; changed content needs a new identity.
     * @param revision - Attempt revision observed before starting transcription.
     * @param allowRetry - Explicitly starts a new transcription after an unknown prior outcome.
     * @param signal - Cancellation for source reads and model recognition.
     * @returns The current attempt with any saved transcription; changed attempts reject.
     */
    recognizeExam(sessionId: StudentSessionId, attemptId: string, requestId: string, revision: number, allowRetry: boolean, signal: AbortSignal): Promise<ExamAttemptView>;
    /** Read one retained source photo after checking workspace and attempt ownership.
     * @param sessionId - Authorized main Session that owns the paper attempt.
     * @param attemptId - Attempt that references the requested photo.
     * @param photoId - Retained photo identity.
     * @param signal - Cancellation while resolving the Session or reading the image.
     * @returns Base64-encoded original bytes and their media type; missing or foreign photos reject.
     */
    examImage(sessionId: StudentSessionId, attemptId: string, photoId: string, signal: AbortSignal): Promise<{
        data: string;
        mediaType: string;
    }>;
    /** Read only original images referenced by the chosen intake.
     * @param sessionId - Authorized main Session.
     * @param batchId - Owning intake identity.
     * @param pageId - Retained source page identity.
     * @param signal - Cancellation while resolving the Session.
     * @returns Bounded base64 original and media type; missing sources reject.
     */
    mistakeImage(sessionId: StudentSessionId, batchId: string, pageId: string, signal: AbortSignal): Promise<{
        data: string;
        mediaType: string;
    }>;
    /** Read a bounded preview without transferring the full original.
     * @param sessionId - Authorized main Session.
     * @param batchId - Owning intake identity.
     * @param pageId - Retained source identity.
     * @param sha256 - Observed source digest; changes require a fresh record read.
     * @param signal - Cancellation while resolving the Session.
     * @returns Base64 WebP preview with normalized image orientation.
     */
    mistakePreview(sessionId: StudentSessionId, batchId: string, pageId: string, sha256: string, signal: AbortSignal): Promise<{
        data: string;
        mediaType: string;
    }>;
    /**
     * Admit a compact panel intent as an ordinary native user message.
     * @param sessionId - Authorized main Session.
     * @param request - Stable request identity and bounded panel intent.
     * @param signal - Cancellation before admission.
     * @returns Admission only; the skill generates the admitted course.
     */
    submitIntent(sessionId: StudentSessionId, request: StudentPanelRequest, signal: AbortSignal): Promise<StudentPanelReply>;
    /** Start tutoring in the authorized conversation using the selected, verified material.
     * @param sessionId - Main Student session that receives the message.
     * @param selection - Confirmed source and the revision seen by the learner.
     * @param requestId - Stable identity reused after an uncertain admission.
     * @param signal - Cancels preparation before the message enters the conversation.
     * @returns Admission to the conversation. Tutoring proceeds in the normal Agent turn.
     */
    startTutoring(sessionId: StudentSessionId, selection: TutoringSelection, requestId: string, signal: AbortSignal): Promise<StudentPanelReply>;
    /** Recognize one reviewed sentence locally, without admitting an answer or generating a grade.
     * @param sessionId - Authorized original listening session.
     * @param answer - Recording and exact reviewed sentence identity.
     * @param signal - Cancels local work; shutdown and timeout also cancel.
     * @returns Reference text and an unreviewed recognition draft.
     */
    checkReading(sessionId: StudentSessionId, answer: TutoringAnswer, signal: AbortSignal): Promise<{
        reference: string;
        text: string;
    }>;
    /** Admit an actual practice answer to the same authorized conversation.
     * @param sessionId - Main learning session containing the source.
     * @param answer - Learner text and optional recording.
     * @param requestId - Stable identity reused for retries of this input.
     * @param signal - Cancels preparation before admission.
     * @returns Native admission; repeated requests do not create another answer.
     */
    answerTutoring(sessionId: StudentSessionId, answer: TutoringAnswer, requestId: string, signal: AbortSignal): Promise<StudentPanelReply>;
    /** Zero-wait local practice operations: prepare verified items, record real attempts, check local reading, or prefetch a mistake variant.
     * @param sessionId - Authorized main learning session.
     * @param request - Validated practice command.
     * @param signal - Cancels reads, local recognition, or background prefetching.
     * @returns Prepared payload, persisted attempt receipt, prefetched variant, or local recognition draft.
     */
    practice(sessionId: StudentSessionId, request: PracticeCommand, signal: AbortSignal): Promise<PracticeReply>;
    private submitPanel;
    private runNotebookCommand;
    /** Read, extract or mutate protected vocabulary entries with idempotent retry receipts.
     * @param sessionId - Authorized main Session owning the workspace.
     * @param request - Read, extract, add, batch, update or remove command; mutations carry a request ID and revision.
     * @param signal - Cancellation while resolving the Session or validating a textbook source.
     * @returns Matching entries, the saved entry or a removal receipt; stale sources and revisions reject.
     */
    vocabulary(sessionId: StudentSessionId, request: VocabularyCommand, signal: AbortSignal): Promise<VocabularyReply>;
    /** Read or mutate protected Chinese wordbook entries separately from English vocabulary.
     * @param sessionId - Authorized main Session owning the workspace.
     * @param request - Validated Chinese wordbook read, extraction or idempotent mutation.
     * @param signal - Cancels reads before committing.
     * @returns Current entries, extracted candidates or one updated entry.
     */
    chineseWordbook(sessionId: StudentSessionId, request: ChineseWordCommand, signal: AbortSignal): Promise<ChineseWordReply>;
    /** Read or mutate protected math formula and method notebook entries separately from language wordbooks.
     * @param sessionId - Authorized main Session owning the workspace.
     * @param request - Validated math notebook read, extraction or idempotent mutation.
     * @param signal - Cancels reads before committing.
     * @returns Current entries, extracted candidates or one updated entry.
     */
    mathNotebook(sessionId: StudentSessionId, request: MathNotebookCommand, signal: AbortSignal): Promise<MathNotebookReply>;
    /**
     * Read a shared validated Student projection without activating an absent Agent.
     * @param sessionId - native Session identity resolved through the registered main Agent lookup.
     * @param request - shared projection selector; it never names a learning block as a Session.
     * @param signal - complete source and filesystem read cancellation.
     * @returns current projection, actual file versions, cut and explicit partial or unavailable status.
     */
    query(sessionId: StudentSessionId, request: StudentQueryRequest, signal: AbortSignal): Promise<StudentQueryResult>;
    /**
     * Follow current files and time thresholds; unchanged version/cut/projection tokens produce no frame.
     * @param sessionId - native Session identity; every read requires a registered main Agent.
     * @param request - shared bounded projection selector.
     * @param signal - cancellation stops reads and the owned refresh timer.
     * @returns an initial snapshot and later changes or recoverable read-failure frames.
     */
    watch(sessionId: StudentSessionId, request: StudentQueryRequest, signal: AbortSignal): AsyncIterable<StudentWatchFrame>;
    /** Run a course operation within the authorized main Session; reads do not mutate storage.
     * @param sessionId - Authorized original main Session.
     * @param command - Validated business intent and saved identity.
     * @param signal - Cancellation before publication.
     * @returns Persisted operation result or read projection.
     */
    course(sessionId: StudentSessionId, command: CourseCommand, signal: AbortSignal): Promise<StudentJsonValue>;
    /** Read or review a transcript for one demonstration recording.
     * @param sessionId - Authorized main Session.
     * @param command - Recording identity and observed transcript revision.
     * @param signal - Cancellation signal.
     * @returns The latest transcript, or null when no draft exists.
     */
    learningTranscript(sessionId: StudentSessionId, command: TranscriptCommand, signal: AbortSignal): Promise<AudioTranscript | null>;
    private generateTranscript;
    /** Confirm admission without resubmitting a browser draft.
     * @param sessionId - Original authorized session.
     * @param requestId - Browser-retained submission identity.
     * @param signal - Cancels the session lookup.
     * @returns Whether the bounded native receipt projection contains the request.
     */
    tutoringReceipt(sessionId: StudentSessionId, requestId: string, signal: AbortSignal): Promise<boolean>;
    /** Read recent native learning messages from authorized sessions in this workspace.
     * @param sessionId - Main session selecting the workspace.
     * @param signal - Cancels session preparation.
     * @returns Recent excerpts and readable legacy session links, without inferred outcomes.
     */
    recentLearning(sessionId: StudentSessionId, signal: AbortSignal): Promise<{
        rows: (RecentEntry & {
            sessionId: StudentSessionId;
        })[];
        partial: boolean;
    }>;
    /** Suggest evidence-backed links without saving or confirming a question.
     * @param sessionId - Authorized learning session.
     * @param question - Current editor content to match.
     * @param revision - Observed question revision, zero for a new manual question.
     * @param signal - Cancels candidate reads and model work.
     * @returns At most three suggestions, each quoting supplied textbook text.
     */
    suggestMistakeLinks(sessionId: StudentSessionId, question: Mistake, revision: number, signal: AbortSignal): Promise<LinkSuggestion[]>;
    private suggestLinks;
    /** Batch-diagnose confirmed mistakes against current textbook concepts without mutating storage.
     * @param sessionId - Authorized learning session.
     * @param request - Start, inspect or stop the workspace's background diagnosis.
     * @param signal - Cancels only this Remote request; started model work belongs to the Host.
     * @returns The current job snapshot, or undefined when no job exists yet.
     */
    diagnoseMistakes(sessionId: StudentSessionId, request: {
        action: 'start';
        mistakeIds: string[];
    } | {
        action: 'status';
    } | {
        action: 'stop';
    }, signal: AbortSignal): Promise<MistakeDiagnosisJob | undefined>;
    private storedDiagnosisJob;
    private runBatchDiagnosis;
    private runDiagnosisChunk;
    private wire;
    private wireJson;
    private textbookAgent;
    private mainAgent;
}
export default StudentRemote;
//# sourceMappingURL=remote-service.d.ts.map