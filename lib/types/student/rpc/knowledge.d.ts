import { type WorkbookReply } from '../workbooks/schema.ts';
import type { KnowledgeReply, KnowledgeRequest } from '../knowledge/schema.ts';
import type { StudentJsonValue, StudentSessionId } from '../types.ts';
import { type StudentRpcContext } from './context.ts';
export declare function handleKnowledge(rpc: StudentRpcContext, sessionId: StudentSessionId, request: KnowledgeRequest, signal: AbortSignal): Promise<KnowledgeReply>;
export declare function handleSchoolPapers(rpc: StudentRpcContext, sessionId: StudentSessionId, request: StudentJsonValue, signal: AbortSignal): Promise<StudentJsonValue>;
export declare function handleKnowledgeGraph(rpc: StudentRpcContext, sessionId: StudentSessionId, request: StudentJsonValue, signal: AbortSignal): Promise<StudentJsonValue>;
export declare function handleQuestionBank(rpc: StudentRpcContext, sessionId: StudentSessionId, request: StudentJsonValue, signal: AbortSignal): Promise<StudentJsonValue>;
export declare function handleWorkbooks(rpc: StudentRpcContext, sessionId: StudentSessionId, request: StudentJsonValue, signal: AbortSignal): Promise<WorkbookReply>;
//# sourceMappingURL=knowledge.d.ts.map