import { type LinkSuggestion } from '../mistakes/suggestions.ts';
import { type MistakeDiagnosisJob } from '../mistakes/diagnosis.ts';
import { type Mistake } from '../mistakes/schema.ts';
import type { TextbookPairing } from '../textbooks/service.ts';
import type { StudentJsonValue, StudentSessionId } from '../types.ts';
import { type StudentRpcContext } from './context.ts';
export declare function handleMistakes(rpc: StudentRpcContext, sessionId: StudentSessionId, request: StudentJsonValue, signal: AbortSignal): Promise<StudentJsonValue>;
export declare function handleMistakePair(rpc: StudentRpcContext, sessionId: StudentSessionId, signal: AbortSignal): Promise<TextbookPairing>;
export declare function handleMistakeImage(rpc: StudentRpcContext, sessionId: StudentSessionId, batchId: string, pageId: string, signal: AbortSignal): Promise<{
    data: string;
    mediaType: string;
}>;
export declare function handleMistakePreview(rpc: StudentRpcContext, sessionId: StudentSessionId, batchId: string, pageId: string, sha256Digest: string, signal: AbortSignal): Promise<{
    data: string;
    mediaType: string;
}>;
export declare function handleSuggestMistakeLinks(rpc: StudentRpcContext, sessionId: StudentSessionId, question: Mistake, revision: number, signal: AbortSignal): Promise<LinkSuggestion[]>;
export declare function handleDiagnoseMistakes(rpc: StudentRpcContext, sessionId: StudentSessionId, request: {
    action: 'start';
    mistakeIds: string[];
} | {
    action: 'status';
} | {
    action: 'stop';
}, signal: AbortSignal): Promise<MistakeDiagnosisJob | undefined>;
//# sourceMappingURL=mistakes.d.ts.map