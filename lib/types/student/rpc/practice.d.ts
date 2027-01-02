import type { RecentEntry } from '../tutoring/recent.ts';
import { type TutoringAnswer } from '../tutoring/answer.ts';
import { type TutoringSelection } from '../tutoring/schema.ts';
import { type CourseCommand } from '../records/courses.ts';
import { type PracticeCommand, type PracticeReply } from '../practice/schema.ts';
import type { StudentJsonValue, StudentPanelReply, StudentPanelRequest, StudentQueryRequest, StudentQueryResult, StudentSessionId, StudentWatchFrame } from '../types.ts';
import { type StudentRpcContext } from './context.ts';
export declare function handleSubmitIntent(rpc: StudentRpcContext, sessionId: StudentSessionId, request: StudentPanelRequest, signal: AbortSignal): Promise<StudentPanelReply>;
export declare function handleStartTutoring(rpc: StudentRpcContext, sessionId: StudentSessionId, selection: TutoringSelection, requestId: string, signal: AbortSignal): Promise<StudentPanelReply>;
export declare function handleCheckReading(rpc: StudentRpcContext, sessionId: StudentSessionId, answer: TutoringAnswer, signal: AbortSignal): Promise<{
    reference: string;
    text: string;
}>;
export declare function handleAnswerTutoring(rpc: StudentRpcContext, sessionId: StudentSessionId, answer: TutoringAnswer, requestId: string, signal: AbortSignal): Promise<StudentPanelReply>;
export declare function handlePractice(rpc: StudentRpcContext, sessionId: StudentSessionId, request: PracticeCommand, signal: AbortSignal): Promise<PracticeReply>;
export declare function handleQuery(rpc: StudentRpcContext, sessionId: StudentSessionId, request: StudentQueryRequest, signal: AbortSignal): Promise<StudentQueryResult>;
export declare function handleWatch(rpc: StudentRpcContext, sessionId: StudentSessionId, request: StudentQueryRequest, signal: AbortSignal): AsyncIterable<StudentWatchFrame>;
export declare function handleCourse(rpc: StudentRpcContext, sessionId: StudentSessionId, command: CourseCommand, signal: AbortSignal): Promise<StudentJsonValue>;
export declare function handleTutoringReceipt(rpc: StudentRpcContext, sessionId: StudentSessionId, requestId: string, signal: AbortSignal): Promise<boolean>;
export declare function handleRecentLearning(rpc: StudentRpcContext, sessionId: StudentSessionId, signal: AbortSignal): Promise<{
    rows: (RecentEntry & {
        sessionId: StudentSessionId;
    })[];
    partial: boolean;
}>;
//# sourceMappingURL=practice.d.ts.map