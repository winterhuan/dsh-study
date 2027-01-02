/** Student Remote methods retain native Session authorization and shared official-file ownership. */
import type { Context } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import type { z as Zod } from 'zod'
import { Remote, TypertRemoteService, type Principal } from '@deepseek-ai/dsh-typert-protocol'
import type {} from '@deepseek-ai/dsh-typert-registry'
import type {} from '@deepseek-ai/dsh-api-gateway'
import type {} from '@deepseek-ai/dsh-api-remote-access'
import type { attemptMaterialSchema } from './profile/schema.ts'
import { speechConfig } from './knowledge/speech-config.ts'
import type { TtsReply, TtsRequest } from './tts/config.ts'
import type { RenderExplainerMp4Reply, RenderExplainerMp4Request } from './video/schema.ts'
import type { LinkSuggestion } from './mistakes/suggestions.ts'
import type { MistakeDiagnosisJob } from './mistakes/diagnosis.ts'
import type { Mistake } from './mistakes/schema.ts'
import type { RecentEntry } from './tutoring/recent.ts'
import type { TutoringAnswer } from './tutoring/answer.ts'
import type { RecitationSegment } from './tutoring/recitation.ts'
import type { TutoringAudioSelection, TutoringSelection } from './tutoring/schema.ts'
import type { AudioTranscript, TranscriptCommand } from './knowledge/transcript.ts'
import type { CourseCommand } from './records/courses.ts'
import type { PanelIntent } from './panel-intent.ts'
import type { TextbookReply } from './textbooks/schema.ts'
import type { TextbookDevice, TextbookPairing } from './textbooks/service.ts'
import type { ChineseDictationPaperRequest, EnglishDictationPaperRequest, ExamAttemptView, ExamGenerationRequest, ExamVersionReceipt, MistakeExamRequest, WorkbookPaperReply, WorkbookPaperRequest } from './exams/schema.ts'
import type { WorkbookReply } from './workbooks/schema.ts'
import type { CadenceCheckIn, CadenceCommand, CadencePaperRequest, EnglishTouch, ReadingEntry } from './cadence/schema.ts'
import type { ReadingCommand, ReadingReply } from './reading/schema.ts'
import type { PracticeCommand, PracticeReply } from './practice/schema.ts'
import type { KnowledgeReply, KnowledgeRequest } from './knowledge/schema.ts'
import type { AudioUpload, LessonAudio } from './knowledge/audio-schema.ts'
import type { VocabularyCommand, VocabularyReply } from './vocabulary/schema.ts'
import type { ChineseWordCommand, ChineseWordReply } from './chinese-wordbook/schema.ts'
import type { MathNotebookCommand, MathNotebookReply } from './math-notebook/schema.ts'
import type { StudentJsonValue, StudentPanelReply, StudentPanelRequest, StudentQueryRequest, StudentQueryResult, StudentSessionId, StudentTransportConfig, StudentWatchFrame } from './types.ts'
import {
  StudentRpcContext,
  StudentRpcState,
  handleAnswerTutoring,
  handleCadence,
  handleCheckReading,
  handleChineseLessonPassages,
  handleChineseWordbook,
  handleCourse,
  handleCreateCadencePaper,
  handleCreateChineseDictationPaper,
  handleCreateEnglishDictationPaper,
  handleCreateMistakeExam,
  handleCreateWorkbookPaper,
  handleDiagnoseMistakes,
  handleExamImage,
  handleExamPair,
  handleExams,
  handleGenerateExam,
  handleKnowledge,
  handleKnowledgeGraph,
  handleLearningTranscript,
  handleListChineseMistakes,
  handleListEnglishMistakes,
  handleMathNotebook,
  handleMistakeImage,
  handleMistakePair,
  handleMistakePreview,
  handleMistakes,
  handlePractice,
  handleQuery,
  handleQuestionBank,
  handleReading,
  handleRecentLearning,
  handleRecognizeExam,
  handleRenderExplainerMp4,
  handleSchoolPapers,
  handleStartTutoring,
  handleSubmitIntent,
  handleSuggestMistakeLinks,
  handleSynthesizeSpeech,
  handleTextbookAudioRemove,
  handleTextbookAudioUpload,
  handleTextbookDevices,
  handleTextbookImage,
  handleTextbookPair,
  handleTextbookTaskSessions,
  handleTextbookUpload,
  handleTextbooks,
  handleTutoringReceipt,
  handleVocabulary,
  handleWatch,
  handleWorkbooks,
} from './rpc/index.ts'

declare module '@deepseek-ai/dsh-llm' {
  interface MessageSourceMap {
    /** Authenticated panel input; source metadata is intent, not verified learning evidence. */
    'student-panel': { kind: 'user'; rpcId: string; principal?: Principal; studentRequestHash: string; studentIntent?: PanelIntent; studentAudio?: TutoringAudioSelection; studentRecitation?: { bookId: string; lessonId: string; indexSha256: string; contentSha256: string; title: string; subject?: 'chinese' | 'english'; segments: RecitationSegment[] }; studentLearning?: { title: string; selection: TutoringSelection; material?: Zod.infer<typeof attemptMaterialSchema> }; studentAttempt?: { question: string; answer: string; recording: boolean; targetId?: string; material?: Zod.infer<typeof attemptMaterialSchema> } }
  }
}

declare module '@deepseek-ai/cordis' {
  interface Context {
    /** Student queries and explicit manual saves scoped to registered main Session identities. */
    student: StudentRemote
  }
}

declare module '@deepseek-ai/dsh-typert-protocol' {
  interface RemoteErrorDetailsMap {
    /** Student queries and saves require an existing registered main Agent. */
    'student/main-session-required': Record<string, never>
  }
}

/** Host owner for the generated student Remote namespace. */
export class StudentRemote extends TypertRemoteService {
  private readonly rpcState: StudentRpcState
  static inject = ['typert', 'sessionQuery', 'agents', 'remoteAccess', 'studentTextbooks', 'studentMistakes', 'sessions', 'fs', 'studentRecent', 'studentRecords', 'sessionTitle', 'credentials', 'attachments']
  static Config: z<StudentTransportConfig> = z.object({ refreshIntervalMs: z.number().step(1).min(1).max(2_147_483_647).default(3000), maxWireBytes: z.number().step(1).min(1024).default(1_048_576), speech: speechConfig.default({}), assistanceTimeoutMs: z.number().step(1).min(1000).max(7_200_000).default(1_800_000), diagnosisIdleTimeoutMs: z.number().step(1).min(1000).max(3_600_000).default(600_000) })

  /**
   * @param ctx - Host services containing authorized native Agent lookups.
   * @param config - validated refresh interval and complete wire-response limit.
   */
  constructor(ctx: Context, config: StudentTransportConfig) {
    super(ctx, 'student')
    this.rpcState = new StudentRpcState(config)
    ctx.effect(() => () => this.rpcState.dispose(ctx), 'student: material assistance')
  }

  private rpc(): StudentRpcContext {
    return new StudentRpcContext(this.ctx, this.rpcState, (sessionId, request, signal) => this.knowledge(sessionId, request, signal))
  }

  /** Synthesize short spoken guidance for the learning companion using configured local/browser/external policy.
   * @param sessionId - Authorized main Session identity.
   * @param request - Companion text, optional language, voice and playback speed.
   * @param signal - Cancels in-flight local or external TTS synthesis.
   * @returns Either base64 audio bytes for real-time lip-sync or browser-TTS delegation.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async synthesizeSpeech(sessionId: StudentSessionId, request: TtsRequest, signal: AbortSignal): Promise<TtsReply> {
    return handleSynthesizeSpeech(this.rpc(), sessionId, request, signal)
  }

  /** Render a HyperFrames-compatible study explainer into a local MP4 video with optional Student TTS narration.
   * @param sessionId - Authorized main Session identity owning the workspace.
   * @param request - Validated explainer HTML, title, fps, and audio/save options.
   * @param signal - Cancels headless browser capture or FFmpeg muxing.
   * @returns Encoded MP4 metadata, workspace relative path when saved, and inline base64 when under the wire cap.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async renderExplainerMp4(sessionId: StudentSessionId, request: RenderExplainerMp4Request, signal: AbortSignal): Promise<RenderExplainerMp4Reply> {
    return handleRenderExplainerMp4(this.rpc(), sessionId, request, signal)
  }

  /** Read a library in an authorized main Session's workspace, including a cold Session.
   * @param sessionId - Native Session whose header owns the workspace.
   * @param request - Catalog or exact page/image identity.
   * @param signal - Cancels bounded filesystem reads.
   * @returns Navigation metadata or one source, without tutor activation.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async knowledge(sessionId: StudentSessionId, request: KnowledgeRequest, signal: AbortSignal): Promise<KnowledgeReply> {
    return handleKnowledge(this.rpc(), sessionId, request, signal)
  }

  /** Apply a textbook command within the authorized main Session's workspace.
   * @param sessionId - Authorized main Session.
   * @param request - Validated library operation and observed revisions.
   * @param signal - Cancellation while resolving the Session.
   * @returns Persisted library state after the operation.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async textbooks(sessionId: StudentSessionId, request: StudentJsonValue, signal: AbortSignal): Promise<TextbookReply> {
    return handleTextbooks(this.rpc(), sessionId, request, signal)
  }

  /** List retained Student worker sessions for the authorized learning workspace.
   * @param sessionId - Main Session that owns the task directory.
   * @param signal - Cancels session indexing and title reads.
   * @returns Recent task records without exposing another workspace's sessions.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async textbookTaskSessions(sessionId: StudentSessionId, signal: AbortSignal): Promise<{ id: string; title: string; createdAt: number }[]> {
    return handleTextbookTaskSessions(this.rpc(), sessionId, signal)
  }

  /** Issue a one-time phone pairing grant; this never reveals the DSH management credential.
   * @param sessionId - Authorized main Session.
   * @param signal - Cancellation while resolving the Session.
   * @returns Expiring grant with the HTTPS address and certificate pin.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async textbookPair(sessionId: StudentSessionId, signal: AbortSignal): Promise<TextbookPairing> {
    return handleTextbookPair(this.rpc(), sessionId, signal)
  }

  /** List or revoke only the devices paired with this workspace.
   * @param sessionId - Authorized main Session.
   * @param revoke - Optional device identity whose grant should be removed.
   * @param signal - Cancellation while resolving the Session.
   * @returns Remaining devices without secret credentials.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async textbookDevices(sessionId: StudentSessionId, revoke: string | undefined, signal: AbortSignal): Promise<TextbookDevice[]> {
    return handleTextbookDevices(this.rpc(), sessionId, revoke, signal)
  }

  /** Admit a browser-selected textbook image through the same durable phone upload owner.
   * @param sessionId - Authorized main Session.
   * @param request - Stable page identity, position and bounded base64 photo.
   * @param signal - Cancellation while resolving the Session.
   * @returns Saved page referencing the retained original.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async textbookUpload(sessionId: StudentSessionId, request: { bookId: string; pageId: string; position: number; printedPage: string; requestId?: string; data: string }, signal: AbortSignal): Promise<TextbookReply> {
    return handleTextbookUpload(this.rpc(), sessionId, request, signal)
  }

  /** Save a teacher recording against the reviewed lesson shown in the library.
   * @param sessionId - Authorized main Session owning the textbook.
   * @param request - Original audio and the observed lesson identity.
   * @param signal - Cancels before committing the recording.
   * @returns Retained source metadata; duplicate originals reuse their identity.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async textbookAudioUpload(sessionId: StudentSessionId, request: AudioUpload, signal: AbortSignal): Promise<LessonAudio> {
    return handleTextbookAudioUpload(this.rpc(), sessionId, request, signal)
  }

  /** Remove a demonstration from the library while retaining sources of existing courses.
   * @param sessionId - Authorized main Session owning the textbook.
   * @param bookId - Owning textbook.
   * @param audioId - Recording association to remove.
   * @param signal - Cancels before the mutation.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async textbookAudioRemove(sessionId: StudentSessionId, bookId: string, audioId: string, signal: AbortSignal): Promise<void> {
    return handleTextbookAudioRemove(this.rpc(), sessionId, bookId, audioId, signal)
  }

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
  @Remote({ resources: { session: sessionId => sessionId } })
  async textbookImage(sessionId: StudentSessionId, bookId: string, pageId: string, kind: 'original' | 'asset', index: number, candidate: boolean, revision: number, signal: AbortSignal): Promise<{ data: string; mediaType: string }> {
    return handleTextbookImage(this.rpc(), sessionId, bookId, pageId, kind, index, candidate, revision, signal)
  }

  /** Import and review one school paper with authorized workspace access.
   * @param sessionId - Active study session.
   * @param request - Page or manifest command.
   * @param signal - Cancels transcription before commit.
   * @returns Paper metadata or one reviewed page.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async schoolPapers(sessionId: StudentSessionId, request: StudentJsonValue, signal: AbortSignal): Promise<StudentJsonValue> {
    return handleSchoolPapers(this.rpc(), sessionId, request, signal)
  }

  /** Current mistake operations share the phone validation and storage owner.
   * @param sessionId - Authorized main Session.
   * @param request - Validated operation, including observed revision for mutations.
   * @param signal - Cancellation while resolving the Session.
   * @returns Current records and pagination cursors; stale mutations reject.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async mistakes(sessionId: StudentSessionId, request: StudentJsonValue, signal: AbortSignal): Promise<StudentJsonValue> {
    return handleMistakes(this.rpc(), sessionId, request, signal)
  }

  /** Explicitly grants textbook and mistake access to a newly paired phone.
   * @param sessionId - Authorized main Session.
   * @param signal - Cancellation while resolving the Session.
   * @returns Expiring single-use pairing credentials for this workspace.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async mistakePair(sessionId: StudentSessionId, signal: AbortSignal): Promise<TextbookPairing> {
    return handleMistakePair(this.rpc(), sessionId, signal)
  }

  /** Create a short-lived grant for paper-attempt uploads in this workspace.
   * @param sessionId - Authorized main Session whose workspace owns the paper attempts.
   * @param signal - Cancellation while resolving the Session.
   * @returns Pairing credentials scoped to exam uploads in this workspace.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async examPair(sessionId: StudentSessionId, signal: AbortSignal): Promise<TextbookPairing> {
    return handleExamPair(this.rpc(), sessionId, signal)
  }

  /** Browse and maintain the authorized learner's knowledge graph.
   * @param sessionId - Authorized main Session.
   * @param request - Graph query or edit.
   * @param signal - Cancels access to the workspace.
   * @returns Points, typed relations and the selected point's evidence.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async knowledgeGraph(sessionId: StudentSessionId, request: StudentJsonValue, signal: AbortSignal): Promise<StudentJsonValue> {
    return handleKnowledgeGraph(this.rpc(), sessionId, request, signal)
  }

  /** Review bank questions and run independent activities for this learner and term.
   * @param sessionId - Authorized main Session.
   * @param request - Question, assignment, practice or paper operation.
   * @param signal - Cancels access to the workspace.
   * @returns Scoped results for the question bank and its activity editor.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async questionBank(sessionId: StudentSessionId, request: StudentJsonValue, signal: AbortSignal): Promise<StudentJsonValue> {
    return handleQuestionBank(this.rpc(), sessionId, request, signal)
  }

  /** Read, transcribe or review workbook pages for the active learner and term.
   * @param sessionId - Authorized main session.
   * @param request - Page operation with the revision observed by the caller.
   * @param signal - Cancels catalog reads and model work.
   * @returns A scoped directory, selected page or image.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async workbooks(sessionId: StudentSessionId, request: StudentJsonValue, signal: AbortSignal): Promise<WorkbookReply> {
    return handleWorkbooks(this.rpc(), sessionId, request, signal)
  }

  /** Read or mutate Study papers and attempts in the authorized workspace.
   * @param sessionId - Authorized main Session that owns the workspace records.
   * @param request - Validated read or mutation, including request IDs and revisions for writes.
   * @param signal - Cancellation while resolving the Session or before returning the result.
   * @returns The requested paper data, attempt state, hint receipt or updated record.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async exams(sessionId: StudentSessionId, request: StudentJsonValue, signal: AbortSignal): Promise<StudentJsonValue> {
    return handleExams(this.rpc(), sessionId, request, signal)
  }

  /** Generate a reviewable draft from exact, currently confirmed textbook sources.
   * @param sessionId - Authorized main Session whose selected model generates the questions.
   * @param request - Idempotent request tied to the current textbook index and selected concepts.
   * @param signal - Cancellation for source reads and model generation.
   * @returns The persisted draft receipt, or the original receipt for a completed retry.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async generateExam(sessionId: StudentSessionId, request: ExamGenerationRequest, signal: AbortSignal): Promise<ExamVersionReceipt> {
    return handleGenerateExam(this.rpc(), sessionId, request, signal)
  }

  /** Deterministically list confirmed Chinese lesson sentences for parent-selected recitation sheets.
   * @param sessionId - Authorized main Session.
   * @param bookId - Confirmed Chinese textbook ID.
   * @param lessonId - Lesson ID inside the current index.
   * @param signal - Cancellation for textbook page reads.
   * @returns Ordered deterministic segments stripped of supplementary tables.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async chineseLessonPassages(sessionId: StudentSessionId, bookId: string, lessonId: string, signal: AbortSignal): Promise<RecitationSegment[]> {
    return handleChineseLessonPassages(this.rpc(), sessionId, bookId, lessonId, signal)
  }

  /** Deterministically create an editable Chinese dictation or recitation paper draft without calling a model.
   * @param sessionId - Authorized main Session.
   * @param request - Selected Chinese wordbook entries or confirmed lesson sentences and print grid style.
   * @param signal - Cancellation before saving the draft.
   * @returns The saved draft receipt, idempotent by requestId.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async createChineseDictationPaper(sessionId: StudentSessionId, request: ChineseDictationPaperRequest, signal: AbortSignal): Promise<ExamVersionReceipt> {
    return handleCreateChineseDictationPaper(this.rpc(), sessionId, request, signal)
  }

  /** List confirmed Chinese mistakes with reference answers for deterministic retest dictation sheets.
   * @param sessionId - Authorized main Session owning the workspace.
   * @param signal - Cancels store reads.
   * @returns Confirmed Chinese mistakes suitable for re-dictation or re-recitation.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async listChineseMistakes(sessionId: StudentSessionId, signal: AbortSignal): Promise<Mistake[]> {
    return handleListChineseMistakes(this.rpc(), sessionId, signal)
  }

  /** Deterministically create an editable English dictation or spelling paper draft without calling a model.
   * @param sessionId - Authorized main Session.
   * @param request - Selected English vocabulary entries or confirmed English mistakes and four-line/lined print style.
   * @param signal - Cancellation before saving the draft.
   * @returns The saved draft receipt, idempotent by requestId.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async createEnglishDictationPaper(sessionId: StudentSessionId, request: EnglishDictationPaperRequest, signal: AbortSignal): Promise<ExamVersionReceipt> {
    return handleCreateEnglishDictationPaper(this.rpc(), sessionId, request, signal)
  }

  /** List confirmed English mistakes with reference answers for deterministic re-dictation sheets.
   * @param sessionId - Authorized main Session owning the workspace.
   * @param signal - Cancels store reads.
   * @returns Confirmed English mistakes suitable for re-dictation.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async listEnglishMistakes(sessionId: StudentSessionId, signal: AbortSignal): Promise<Mistake[]> {
    return handleListEnglishMistakes(this.rpc(), sessionId, signal)
  }

  /** Build a math or English mistake redo draft (zero-LLM) or transfer-variant consolidation draft for parent sealing.
   * @param sessionId - Authorized main Session owning the workspace.
   * @param request - Selected confirmed math or English mistakes and redo/variant mode.
   * @param signal - Cancels reads or variant generation.
   * @returns Editable ExamVersionReceipt saved as an editable paper.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async createMistakeExam(sessionId: StudentSessionId, request: MistakeExamRequest, signal: AbortSignal): Promise<ExamVersionReceipt> {
    return handleCreateMistakeExam(this.rpc(), sessionId, request, signal)
  }

  /** Update cadence review completion, English daily continuity touch, or Chinese reading accumulation.
   * @param sessionId - Authorized main Student session.
   * @param command - Validated cadence mutation command.
   * @param signal - Cancellation before committing.
   * @returns Updated window check-in, English touch, or reading entry receipt.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async cadence(sessionId: StudentSessionId, command: CadenceCommand, signal: AbortSignal): Promise<{ checkIn?: CadenceCheckIn; englishTouch?: EnglishTouch; reading?: ReadingEntry; removed?: boolean }> {
    return handleCadence(this.rpc(), sessionId, command, signal)
  }

  /** Manage the extracurricular reading shelf (paper books) and private imported passage library.
   * @param sessionId - Authorized main Student session.
   * @param command - Validated reading shelf or passage library command.
   * @param signal - Cancellation before committing.
   * @returns Current reading shelf books, private passages, and grade-sorted recommendations.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async reading(sessionId: StudentSessionId, command: ReadingCommand, signal: AbortSignal): Promise<ReadingReply> {
    return handleReading(this.rpc(), sessionId, command, signal)
  }

  /** Build a zero-LLM review paper draft for a daily, weekly or monthly window from period mistakes and workbook questions.
   * @param sessionId - Authorized main Student session.
   * @param request - Period, window key, subject and paper identity.
   * @param signal - Cancellation before saving the draft.
   * @returns Saved ExamVersion receipt ready to open in the Exams panel.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async createCadencePaper(sessionId: StudentSessionId, request: CadencePaperRequest, signal: AbortSignal): Promise<ExamVersionReceipt> {
    return handleCreateCadencePaper(this.rpc(), sessionId, request, signal)
  }

  /** Deterministically bridge workbook practice pages into the structured Exams paper engine, optionally starting an attempt.
   * @param sessionId - Authorized main Session owning the workspace records.
   * @param request - Workbook, textbook, page IDs, first mode, start-now flag and unfinished-only scope.
   * @param signal - Cancellation before building, saving or starting the paper.
   * @returns The saved version identity, optional started attempt identity and draft receipt.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async createWorkbookPaper(sessionId: StudentSessionId, request: WorkbookPaperRequest, signal: AbortSignal): Promise<WorkbookPaperReply> {
    return handleCreateWorkbookPaper(this.rpc(), sessionId, request, signal)
  }

  /** Transcribe selected paper photos; revision checks preserve concurrent parent edits.
   * @param sessionId - Authorized main Session that owns the paper attempt.
   * @param attemptId - Paper attempt whose selected page photos will be transcribed.
   * @param requestId - Stable identity for this transcription; changed content needs a new identity.
   * @param revision - Attempt revision observed before starting transcription.
   * @param allowRetry - Explicitly starts a new transcription after an unknown prior outcome.
   * @param signal - Cancellation for source reads and model recognition.
   * @returns The current attempt with any saved transcription; changed attempts reject.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async recognizeExam(sessionId: StudentSessionId, attemptId: string, requestId: string, revision: number, allowRetry: boolean, signal: AbortSignal): Promise<ExamAttemptView> {
    return handleRecognizeExam(this.rpc(), sessionId, attemptId, requestId, revision, allowRetry, signal)
  }

  /** Read one retained source photo after checking workspace and attempt ownership.
   * @param sessionId - Authorized main Session that owns the paper attempt.
   * @param attemptId - Attempt that references the requested photo.
   * @param photoId - Retained photo identity.
   * @param signal - Cancellation while resolving the Session or reading the image.
   * @returns Base64-encoded original bytes and their media type; missing or foreign photos reject.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async examImage(sessionId: StudentSessionId, attemptId: string, photoId: string, signal: AbortSignal): Promise<{ data: string; mediaType: string }> {
    return handleExamImage(this.rpc(), sessionId, attemptId, photoId, signal)
  }

  /** Read only original images referenced by the chosen intake.
   * @param sessionId - Authorized main Session.
   * @param batchId - Owning intake identity.
   * @param pageId - Retained source page identity.
   * @param signal - Cancellation while resolving the Session.
   * @returns Bounded base64 original and media type; missing sources reject.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async mistakeImage(sessionId: StudentSessionId, batchId: string, pageId: string, signal: AbortSignal): Promise<{ data: string; mediaType: string }> {
    return handleMistakeImage(this.rpc(), sessionId, batchId, pageId, signal)
  }

  /** Read a bounded preview without transferring the full original.
   * @param sessionId - Authorized main Session.
   * @param batchId - Owning intake identity.
   * @param pageId - Retained source identity.
   * @param sha256 - Observed source digest; changes require a fresh record read.
   * @param signal - Cancellation while resolving the Session.
   * @returns Base64 WebP preview with normalized image orientation.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async mistakePreview(sessionId: StudentSessionId, batchId: string, pageId: string, sha256: string, signal: AbortSignal): Promise<{ data: string; mediaType: string }> {
    return handleMistakePreview(this.rpc(), sessionId, batchId, pageId, sha256, signal)
  }

  /**
   * Admit a compact panel intent as an ordinary native user message.
   * @param sessionId - Authorized main Session.
   * @param request - Stable request identity and bounded panel intent.
   * @param signal - Cancellation before admission.
   * @returns Admission only; the skill generates the admitted course.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async submitIntent(sessionId: StudentSessionId, request: StudentPanelRequest, signal: AbortSignal): Promise<StudentPanelReply> {
    return handleSubmitIntent(this.rpc(), sessionId, request, signal)
  }

  /** Start tutoring in the authorized conversation using the selected, verified material.
   * @param sessionId - Main Student session that receives the message.
   * @param selection - Confirmed source and the revision seen by the learner.
   * @param requestId - Stable identity reused after an uncertain admission.
   * @param signal - Cancels preparation before the message enters the conversation.
   * @returns Admission to the conversation. Tutoring proceeds in the normal Agent turn.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async startTutoring(sessionId: StudentSessionId, selection: TutoringSelection, requestId: string, signal: AbortSignal): Promise<StudentPanelReply> {
    return handleStartTutoring(this.rpc(), sessionId, selection, requestId, signal)
  }

  /** Recognize one reviewed sentence locally, without admitting an answer or generating a grade.
   * @param sessionId - Authorized original listening session.
   * @param answer - Recording and exact reviewed sentence identity.
   * @param signal - Cancels local work; shutdown and timeout also cancel.
   * @returns Reference text and an unreviewed recognition draft.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async checkReading(sessionId: StudentSessionId, answer: TutoringAnswer, signal: AbortSignal): Promise<{ reference: string; text: string }> {
    return handleCheckReading(this.rpc(), sessionId, answer, signal)
  }

  /** Admit an actual practice answer to the same authorized conversation.
   * @param sessionId - Main learning session containing the source.
   * @param answer - Learner text and optional recording.
   * @param requestId - Stable identity reused for retries of this input.
   * @param signal - Cancels preparation before admission.
   * @returns Native admission; repeated requests do not create another answer.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async answerTutoring(sessionId: StudentSessionId, answer: TutoringAnswer, requestId: string, signal: AbortSignal): Promise<StudentPanelReply> {
    return handleAnswerTutoring(this.rpc(), sessionId, answer, requestId, signal)
  }

  /** Zero-wait local practice operations: prepare verified items, record real attempts, check local reading, or prefetch a mistake variant.
   * @param sessionId - Authorized main learning session.
   * @param request - Validated practice command.
   * @param signal - Cancels reads, local recognition, or background prefetching.
   * @returns Prepared payload, persisted attempt receipt, prefetched variant, or local recognition draft.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async practice(sessionId: StudentSessionId, request: PracticeCommand, signal: AbortSignal): Promise<PracticeReply> {
    return handlePractice(this.rpc(), sessionId, request, signal)
  }

  /** Read, extract or mutate protected vocabulary entries with idempotent retry receipts.
   * @param sessionId - Authorized main Session owning the workspace.
   * @param request - Read, extract, add, batch, update or remove command; mutations carry a request ID and revision.
   * @param signal - Cancellation while resolving the Session or validating a textbook source.
   * @returns Matching entries, the saved entry or a removal receipt; stale sources and revisions reject.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async vocabulary(sessionId: StudentSessionId, request: VocabularyCommand, signal: AbortSignal): Promise<VocabularyReply> {
    return handleVocabulary(this.rpc(), sessionId, request, signal)
  }

  /** Read or mutate protected Chinese wordbook entries separately from English vocabulary.
   * @param sessionId - Authorized main Session owning the workspace.
   * @param request - Validated Chinese wordbook read, extraction or idempotent mutation.
   * @param signal - Cancels reads before committing.
   * @returns Current entries, extracted candidates or one updated entry.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async chineseWordbook(sessionId: StudentSessionId, request: ChineseWordCommand, signal: AbortSignal): Promise<ChineseWordReply> {
    return handleChineseWordbook(this.rpc(), sessionId, request, signal)
  }

  /** Read or mutate protected math formula and method notebook entries separately from language wordbooks.
   * @param sessionId - Authorized main Session owning the workspace.
   * @param request - Validated math notebook read, extraction or idempotent mutation.
   * @param signal - Cancels reads before committing.
   * @returns Current entries, extracted candidates or one updated entry.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async mathNotebook(sessionId: StudentSessionId, request: MathNotebookCommand, signal: AbortSignal): Promise<MathNotebookReply> {
    return handleMathNotebook(this.rpc(), sessionId, request, signal)
  }

  /**
   * Read a shared validated Student projection without activating an absent Agent.
   * @param sessionId - native Session identity resolved through the registered main Agent lookup.
   * @param request - shared projection selector; it never names a learning block as a Session.
   * @param signal - complete source and filesystem read cancellation.
   * @returns current bounded projection. Read failures are reported by the watch stream.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async query(sessionId: StudentSessionId, request: StudentQueryRequest, signal: AbortSignal): Promise<StudentQueryResult> {
    return handleQuery(this.rpc(), sessionId, request, signal)
  }

  /**
   * Follow current files and time thresholds; unchanged version/cut/projection tokens produce no frame.
   * @param sessionId - native Session identity; every read requires a registered main Agent.
   * @param request - shared bounded projection selector.
   * @param signal - cancellation stops reads and the owned refresh timer.
   * @returns an initial snapshot and later changes or recoverable read-failure frames.
   */
  @Remote({ mode: 'stream', resources: { session: sessionId => sessionId } })
  async *watch(sessionId: StudentSessionId, request: StudentQueryRequest, signal: AbortSignal): AsyncIterable<StudentWatchFrame> {
    yield* handleWatch(this.rpc(), sessionId, request, signal)
  }

  /** Run a course operation within the authorized main Session; reads do not mutate storage.
   * @param sessionId - Authorized original main Session.
   * @param command - Validated business intent and saved identity.
   * @param signal - Cancellation before publication.
   * @returns Persisted operation result or read projection.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async course(sessionId: StudentSessionId, command: CourseCommand, signal: AbortSignal): Promise<StudentJsonValue> {
    return handleCourse(this.rpc(), sessionId, command, signal)
  }

  /** Read or review a transcript for one demonstration recording.
   * @param sessionId - Authorized main Session.
   * @param command - Recording identity and observed transcript revision.
   * @param signal - Cancellation signal.
   * @returns The latest transcript, or null when no draft exists.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async learningTranscript(sessionId: StudentSessionId, command: TranscriptCommand, signal: AbortSignal): Promise<AudioTranscript | null> {
    return handleLearningTranscript(this.rpc(), sessionId, command, signal)
  }

  /** Confirm admission without resubmitting a browser draft.
   * @param sessionId - Original authorized session.
   * @param requestId - Browser-retained submission identity.
   * @param signal - Cancels the session lookup.
   * @returns Whether the bounded native receipt projection contains the request.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async tutoringReceipt(sessionId: StudentSessionId, requestId: string, signal: AbortSignal): Promise<boolean> {
    return handleTutoringReceipt(this.rpc(), sessionId, requestId, signal)
  }

  /** Read recent native learning messages from authorized sessions in this workspace.
   * @param sessionId - Main session selecting the workspace.
   * @param signal - Cancels session preparation.
   * @returns Recent excerpts and readable legacy session links, without inferred outcomes.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async recentLearning(sessionId: StudentSessionId, signal: AbortSignal): Promise<{ rows: (RecentEntry & { sessionId: StudentSessionId })[]; partial: boolean }> {
    return handleRecentLearning(this.rpc(), sessionId, signal)
  }

  /** Suggest evidence-backed links without saving or confirming a question.
   * @param sessionId - Authorized learning session.
   * @param question - Current editor content to match.
   * @param revision - Observed question revision, zero for a new manual question.
   * @param signal - Cancels candidate reads and model work.
   * @returns At most three suggestions, each quoting supplied textbook text.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async suggestMistakeLinks(sessionId: StudentSessionId, question: Mistake, revision: number, signal: AbortSignal): Promise<LinkSuggestion[]> {
    return handleSuggestMistakeLinks(this.rpc(), sessionId, question, revision, signal)
  }

  /** Batch-diagnose confirmed mistakes against current textbook concepts without mutating storage.
   * @param sessionId - Authorized learning session.
   * @param request - Start, inspect or stop the workspace's background diagnosis.
   * @param signal - Cancels only this Remote request; started model work belongs to the Host.
   * @returns The current job snapshot, or undefined when no job exists yet.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async diagnoseMistakes(sessionId: StudentSessionId, request: { action: 'start'; mistakeIds: string[] } | { action: 'status' } | { action: 'stop' }, signal: AbortSignal): Promise<MistakeDiagnosisJob | undefined> {
    return handleDiagnoseMistakes(this.rpc(), sessionId, request, signal)
  }
}

export default StudentRemote
