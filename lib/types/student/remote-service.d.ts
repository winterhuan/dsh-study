import type { LearningCommand, LearningActivityView, LearningOverview, TranscriptCommand, AudioTranscript } from './learning/activity-schema.ts';
import { type CourseCommand } from './records/courses.ts';
import type { StudentPanelRequest, StudentPanelReply } from './types.ts';
import type { MistakeCommand, MistakeReply } from './mistakes/schema.ts';
import type { TextbookCommand, TextbookReply } from './textbooks/schema.ts';
import type { TextbookDevice, TextbookPairing } from './textbooks/service.ts';
import type { KnowledgeRequest, KnowledgeReply } from './knowledge/schema.ts';
import { type AudioUpload, type LessonAudio } from './knowledge/audio-schema.ts';
import type { Context } from '@deepseek-ai/cordis';
import z from '@deepseek-ai/schemastery';
import { TypertRemoteService, type Principal } from '@deepseek-ai/dsh-typert-protocol';
import type { StudentTransportConfig, StudentQueryRequest, StudentQueryResult, StudentWatchFrame, StudentSessionId } from './types.ts';
declare module '@deepseek-ai/dsh-llm' {
    interface MessageSourceMap {
        /** Authenticated panel input; source metadata is intent, not verified learning evidence. */
        'student-panel': {
            kind: 'user';
            rpcId: string;
            principal?: Principal;
            studentRequestHash?: string;
            studentIntent: import('./panel-intent.ts').PanelIntent;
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
    static inject: string[];
    static Config: z<StudentTransportConfig>;
    /**
     * @param ctx - Host services containing authorized native Agent lookups.
     * @param config - validated refresh interval and complete wire-response limit.
     */
    constructor(ctx: Context, config: StudentTransportConfig);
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
    textbooks(sessionId: StudentSessionId, request: TextbookCommand, signal: AbortSignal): Promise<TextbookReply>;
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
    /** Current mistake operations share the phone validation and storage owner.
     * @param sessionId - Authorized main Session.
     * @param request - Validated operation, including observed revision for mutations.
     * @param signal - Cancellation while resolving the Session.
     * @returns Current records and pagination cursors; stale mutations reject.
     */
    mistakes(sessionId: StudentSessionId, request: MistakeCommand, signal: AbortSignal): Promise<MistakeReply>;
    /** Explicitly grants textbook and mistake access to a newly paired phone.
     * @param sessionId - Authorized main Session.
     * @param signal - Cancellation while resolving the Session.
     * @returns Expiring single-use pairing credentials for this workspace.
     */
    mistakePair(sessionId: StudentSessionId, signal: AbortSignal): Promise<TextbookPairing>;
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
    course(sessionId: StudentSessionId, command: CourseCommand, signal: AbortSignal): Promise<import('./types.ts').StudentJsonValue>;
    /** Save a short activity operation in the authorized conversation before delivery.
     * @param sessionId - Owning main learning session.
     * @param command - Validated learner operation and retry identity.
     * @param signal - Request cancellation signal.
     * @returns Saved activity or refreshed overview; pending delivery remains retryable.
     */
    learning(sessionId: StudentSessionId, command: LearningCommand, signal: AbortSignal): Promise<LearningActivityView | LearningOverview>;
    /** Locate the durable turn containing retained activity evidence.
     * @param sessionId - Owning main learning session.
     * @param id - Activity to locate.
     * @param attemptId - Exact saved answer, or null for the original material.
     * @param signal - Request cancellation signal.
     * @returns Turn start sequence, or null while the message remains queued.
     */
    learningAnchor(sessionId: StudentSessionId, id: string, attemptId: string | null, signal: AbortSignal): Promise<number | null>;
    /** Load one retained material asset; the activity authorizes its exact content hash.
     * @param sessionId - Owning main learning session.
     * @param id - Activity retaining the asset.
     * @param hash - SHA-256 of the retained bytes.
     * @param signal - Request cancellation signal.
     * @returns Base64 asset bytes and media type.
     */
    learningAsset(sessionId: StudentSessionId, id: string, hash: string, signal: AbortSignal): Promise<{
        data: string;
        mediaType: string;
    }>;
    /** Save and explicitly review timestamp transcripts against the current audio bytes.
     * @param sessionId - Authorized main learning session.
     * @param command - Transcript read, edit or human review operation.
     * @param signal - Request cancellation signal.
     * @returns Current transcript, or null when none exists.
     */
    learningTranscript(sessionId: StudentSessionId, command: TranscriptCommand, signal: AbortSignal): Promise<AudioTranscript | null>;
    private wire;
    private textbookAgent;
    private mainAgent;
}
export default StudentRemote;
//# sourceMappingURL=remote-service.d.ts.map