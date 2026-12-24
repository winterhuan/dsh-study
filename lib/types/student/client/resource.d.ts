import type { Context } from '@deepseek-ai/cordis';
import type { ResourceProvider } from '@deepseek-ai/dsh-client-resources/client';
import type { ResourceProtocolMap } from '@deepseek-ai/dsh-client-ui-slots';
import type { RemoteStream, RemoteStreamOptions } from '@deepseek-ai/dsh-api-gateway/client';
import { type RemoteResult, type RemoteStreamHandle, type TypertRemoteContribution } from '@deepseek-ai/dsh-typert-protocol';
import type { StudentSessionId, StudentQueryRequest, StudentQueryResult } from '../types.ts';
import type { KnowledgeReply, KnowledgeRequest } from '../knowledge/schema.ts';
/** Knowledge resource payload with lazily hydrated inline data-URL page assets. */
export type KnowledgeResource = KnowledgeReply & {
    images?: Record<string, string>;
};
declare module '@deepseek-ai/dsh-client-ui-slots' {
    interface ResourceProtocolMap {
        /** Current Student projection with explicit partial status and independent Session cut. */
        student: StudentQueryResult;
        'student-knowledge': KnowledgeResource;
    }
}
declare module '@deepseek-ai/dsh-typert-protocol' {
    interface RemoteErrorDetailsMap {
        'student/main-session-required': Record<string, never>;
        'student/invalid-address': Record<string, never>;
        'student/unavailable': Record<string, never>;
        'student/invalid-records': Record<string, never>;
    }
}
/** The generated stream and its native reconnect supervisor are the resource's transport seam. */
export interface StudentResourceRemote {
    readonly student: Pick<Context['remote']['student'], 'watch'>;
    $stream<T>(options: RemoteStreamOptions<T>): RemoteStream<T>;
}
/** Provider and awaited shutdown owned by one Client plugin. */
export interface StudentResourceOwner {
    provider: ResourceProvider<'student'>;
    dispose(): Promise<void>;
}
/** Address one shared query in a native Session; block and term identities remain in query data. */
export declare function studentResourceAddress(sessionId: StudentSessionId, request: StudentQueryRequest): string;
/** Exact revision addresses prevent a late page response from replacing another selection. */
export declare function knowledgeAddress(sessionId: StudentSessionId, request: KnowledgeRequest, refresh?: number): string;
/** Resource provider for textbook catalog, pages, and progressive inline asset hydration. */
export declare function knowledgeProvider(remote: Pick<Context['remote']['student'], 'knowledge'>): ResourceProvider<'student-knowledge'>;
/** Own every active reconnect-supervised stream until cancellation or Client plugin disposal settles. */
export declare function createStreamResourceOwner<K extends keyof ResourceProtocolMap, Input, Frame>(streamFactory: {
    $stream<T>(options: RemoteStreamOptions<T>): RemoteStream<T>;
}, options: {
    protocol: K;
    name: string;
    disconnectedMessage: string;
    unavailableMessage: string;
    continueOnFrameAbort?: boolean;
    parseAddress: (address: string) => {
        ok: true;
        input: Input;
    } | {
        ok: false;
        result: RemoteResult<ResourceProtocolMap[K]>;
    };
    openStream: (input: Input, signal: AbortSignal) => RemoteStreamHandle<Frame, never>;
    mapFrame: (frame: Frame) => RemoteResult<ResourceProtocolMap[K]>;
}): {
    provider: ResourceProvider<K>;
    dispose(): Promise<void>;
};
/** Follow generated Host snapshots through the native reconnect supervisor. */
export declare function createStudentResourceOwner(remote: StudentResourceRemote): StudentResourceOwner;
/** Mount the generated namespace and register its providers under one awaited Client lifetime. */
export declare function mountStudentResource(ctx: Context, contribution?: TypertRemoteContribution): Promise<void>;
//# sourceMappingURL=resource.d.ts.map