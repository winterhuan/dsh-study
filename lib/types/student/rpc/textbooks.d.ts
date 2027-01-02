import type { TextbookReply } from '../textbooks/schema.ts';
import type { TextbookDevice, TextbookPairing } from '../textbooks/service.ts';
import { type AudioUpload, type LessonAudio } from '../knowledge/audio-schema.ts';
import type { StudentJsonValue, StudentSessionId } from '../types.ts';
import type { StudentRpcContext } from './context.ts';
export declare function handleTextbooks(rpc: StudentRpcContext, sessionId: StudentSessionId, request: StudentJsonValue, signal: AbortSignal): Promise<TextbookReply>;
export declare function handleTextbookTaskSessions(rpc: StudentRpcContext, sessionId: StudentSessionId, signal: AbortSignal): Promise<{
    id: string;
    title: string;
    createdAt: number;
}[]>;
export declare function handleTextbookPair(rpc: StudentRpcContext, sessionId: StudentSessionId, signal: AbortSignal): Promise<TextbookPairing>;
export declare function handleTextbookDevices(rpc: StudentRpcContext, sessionId: StudentSessionId, revoke: string | undefined, signal: AbortSignal): Promise<TextbookDevice[]>;
export declare function handleTextbookUpload(rpc: StudentRpcContext, sessionId: StudentSessionId, request: {
    bookId: string;
    pageId: string;
    position: number;
    printedPage: string;
    requestId?: string;
    data: string;
}, signal: AbortSignal): Promise<TextbookReply>;
export declare function handleTextbookAudioUpload(rpc: StudentRpcContext, sessionId: StudentSessionId, request: AudioUpload, signal: AbortSignal): Promise<LessonAudio>;
export declare function handleTextbookAudioRemove(rpc: StudentRpcContext, sessionId: StudentSessionId, bookId: string, audioId: string, signal: AbortSignal): Promise<void>;
export declare function handleTextbookImage(rpc: StudentRpcContext, sessionId: StudentSessionId, bookId: string, pageId: string, kind: 'original' | 'asset', index: number, candidate: boolean, revision: number, signal: AbortSignal): Promise<{
    data: string;
    mediaType: string;
}>;
//# sourceMappingURL=textbooks.d.ts.map