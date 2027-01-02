import type { Context } from '@deepseek-ai/cordis';
import { createUserMessage } from '@deepseek-ai/dsh-llm';
import type { z as Zod } from 'zod';
import type { Agent } from '@deepseek-ai/dsh-agent';
import { RemoteError } from '@deepseek-ai/dsh-typert-protocol';
import type { attemptMaterialSchema } from '../profile/schema.ts';
import type { TtsReply, TtsRequest } from '../tts/config.ts';
import type { StoredMistakeDiagnosisJob } from '../mistakes/diagnosis.ts';
import type { TutoringAnswer } from '../tutoring/answer.ts';
import type { RecitationSegment } from '../tutoring/recitation.ts';
import type { TutoringAudioSelection, TutoringSelection } from '../tutoring/schema.ts';
import type { AudioTranscript } from '../knowledge/transcript.ts';
import type { PanelIntent } from '../panel-intent.ts';
import { PracticeVariantPrefetcher } from '../practice/prefetch.ts';
import type { KnowledgeBook, KnowledgeReply, KnowledgeRequest } from '../knowledge/schema.ts';
import type { StudentJsonValue, StudentPanelReply, StudentSessionId, StudentTransportConfig } from '../types.ts';
export declare const sha256: (value: string | Uint8Array) => string;
export declare const badRequest: (message: string) => RemoteError;
export declare const isCurrentBook: (book: KnowledgeBook | undefined, subject?: string) => book is KnowledgeBook & {
    index: NonNullable<KnowledgeBook["index"]>;
};
export type ActiveDiagnosis = StoredMistakeDiagnosisJob & {
    workspace: string;
    owner: string;
    stopRequested: boolean;
};
export type StudentRecordsEnv = {
    agent: Agent;
    records: NonNullable<Context['studentRecords']>;
    workspace: string;
    store: ReturnType<NonNullable<Context['studentRecords']>['ensure']>;
    owner: {
        learnerId: string;
        termId: string;
    };
    ownerKey: string;
};
export type PanelSubmitDetails = {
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
export type KnowledgeReader = (sessionId: StudentSessionId, request: KnowledgeRequest, signal: AbortSignal) => Promise<KnowledgeReply>;
export declare function storedDiagnosisJob(job: ActiveDiagnosis): StoredMistakeDiagnosisJob;
/** Long-lived per-service state shared across all invocation-scoped RPC calls. */
export declare class StudentRpcState {
    readonly config: StudentTransportConfig;
    readonly panelIntents: WeakMap<Agent, Map<string, {
        hash: string;
        pending: Promise<StudentPanelReply>;
    }>>;
    readonly assistance: Map<string, {
        hash: string;
        task: Promise<AudioTranscript>;
    }>;
    readonly shutdown: AbortController;
    readonly jobs: Set<Promise<unknown>>;
    readonly diagnosisJobs: Map<string, ActiveDiagnosis>;
    readonly variantPrefetcher: PracticeVariantPrefetcher;
    constructor(config: StudentTransportConfig);
    dispose(ctx: Context): Promise<void>;
}
/** Per-invocation RPC context preserving Cordis invocation scoping (`this.ctx`) and virtual `knowledge` dispatch. */
export declare class StudentRpcContext {
    readonly ctx: Context;
    readonly state: StudentRpcState;
    readonly knowledge: KnowledgeReader;
    constructor(ctx: Context, state: StudentRpcState, knowledge: KnowledgeReader);
    get config(): StudentTransportConfig;
    get shutdown(): AbortController;
    get panelIntents(): WeakMap<Agent, Map<string, {
        hash: string;
        pending: Promise<StudentPanelReply>;
    }>>;
    get assistance(): Map<string, {
        hash: string;
        task: Promise<AudioTranscript>;
    }>;
    get diagnosisJobs(): Map<string, ActiveDiagnosis>;
    get variantPrefetcher(): PracticeVariantPrefetcher;
    get assistanceTimeoutMs(): number;
    readCatalog(sessionId: StudentSessionId, signal: AbortSignal, message?: string, asRemoteError?: boolean): Promise<Extract<KnowledgeReply, {
        kind: 'catalog';
    }>>;
    trackJob<T>(work: Promise<T>): Promise<T>;
    resolveMainSessionHeader(sessionId: StudentSessionId, message: string, requireCwd?: boolean): Promise<import("@deepseek-ai/dsh-session").SessionHeader>;
    mainAgent(sessionId: StudentSessionId, signal: AbortSignal): Promise<Agent>;
    textbookAgent(sessionId: StudentSessionId, signal: AbortSignal): Promise<Agent>;
    withRecords<T>(sessionId: StudentSessionId, signal: AbortSignal, fn: (env: StudentRecordsEnv) => Promise<T> | T): Promise<T>;
    runReadingCheck(agent: Agent, recording: NonNullable<TutoringAnswer['recording']>, language: string, signal: AbortSignal): Promise<string>;
    synthesizeSpeechInternal(request: TtsRequest, signal: AbortSignal): Promise<TtsReply>;
    findInboxMessage(agent: Agent, rpcId: string): import("@deepseek-ai/dsh-llm").UserMessage | undefined;
    submitPanel(agent: Agent, requestId: string, hash: string, signal: AbortSignal, prepare: () => Promise<Parameters<typeof createUserMessage>[0]['content']>, details: PanelSubmitDetails): Promise<StudentPanelReply>;
    wire<T>(value: T): T;
    wireJson(value: object): StudentJsonValue;
}
//# sourceMappingURL=context.d.ts.map