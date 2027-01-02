import { type CadenceCheckIn, type CadenceCommand, type EnglishTouch, type ReadingEntry } from '../cadence/schema.ts';
import { type ReadingCommand, type ReadingReply } from '../reading/schema.ts';
import { type VocabularyCommand, type VocabularyReply } from '../vocabulary/schema.ts';
import { type ChineseWordCommand, type ChineseWordReply } from '../chinese-wordbook/schema.ts';
import { type MathNotebookCommand, type MathNotebookReply } from '../math-notebook/schema.ts';
import type { StudentSessionId } from '../types.ts';
import { type StudentRpcContext } from './context.ts';
export declare function handleVocabulary(rpc: StudentRpcContext, sessionId: StudentSessionId, request: VocabularyCommand, signal: AbortSignal): Promise<VocabularyReply>;
export declare function handleChineseWordbook(rpc: StudentRpcContext, sessionId: StudentSessionId, request: ChineseWordCommand, signal: AbortSignal): Promise<ChineseWordReply>;
export declare function handleMathNotebook(rpc: StudentRpcContext, sessionId: StudentSessionId, request: MathNotebookCommand, signal: AbortSignal): Promise<MathNotebookReply>;
export declare function handleCadence(rpc: StudentRpcContext, sessionId: StudentSessionId, command: CadenceCommand, signal: AbortSignal): Promise<{
    checkIn?: CadenceCheckIn;
    englishTouch?: EnglishTouch;
    reading?: ReadingEntry;
    removed?: boolean;
}>;
export declare function handleReading(rpc: StudentRpcContext, sessionId: StudentSessionId, command: ReadingCommand, signal: AbortSignal): Promise<ReadingReply>;
//# sourceMappingURL=notebooks.d.ts.map