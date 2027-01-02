import { type Mistake } from '../mistakes/schema.ts';
import { type RecitationSegment } from '../tutoring/recitation.ts';
import type { TextbookPairing } from '../textbooks/service.ts';
import { type ChineseDictationPaperRequest, type EnglishDictationPaperRequest, type ExamAttemptView, type ExamGenerationRequest, type ExamVersionReceipt, type MistakeExamRequest, type WorkbookPaperReply, type WorkbookPaperRequest } from '../exams/schema.ts';
import { type CadencePaperRequest } from '../cadence/schema.ts';
import type { StudentJsonValue, StudentSessionId } from '../types.ts';
import { type StudentRpcContext } from './context.ts';
export declare function handleExamPair(rpc: StudentRpcContext, sessionId: StudentSessionId, signal: AbortSignal): Promise<TextbookPairing>;
export declare function handleExams(rpc: StudentRpcContext, sessionId: StudentSessionId, request: StudentJsonValue, signal: AbortSignal): Promise<StudentJsonValue>;
export declare function handleGenerateExam(rpc: StudentRpcContext, sessionId: StudentSessionId, request: ExamGenerationRequest, signal: AbortSignal): Promise<ExamVersionReceipt>;
export declare function handleChineseLessonPassages(rpc: StudentRpcContext, sessionId: StudentSessionId, bookId: string, lessonId: string, signal: AbortSignal): Promise<RecitationSegment[]>;
export declare function handleCreateChineseDictationPaper(rpc: StudentRpcContext, sessionId: StudentSessionId, request: ChineseDictationPaperRequest, signal: AbortSignal): Promise<ExamVersionReceipt>;
export declare function handleListChineseMistakes(rpc: StudentRpcContext, sessionId: StudentSessionId, signal: AbortSignal): Promise<Mistake[]>;
export declare function handleCreateEnglishDictationPaper(rpc: StudentRpcContext, sessionId: StudentSessionId, request: EnglishDictationPaperRequest, signal: AbortSignal): Promise<ExamVersionReceipt>;
export declare function handleListEnglishMistakes(rpc: StudentRpcContext, sessionId: StudentSessionId, signal: AbortSignal): Promise<Mistake[]>;
export declare function handleCreateMistakeExam(rpc: StudentRpcContext, sessionId: StudentSessionId, request: MistakeExamRequest, signal: AbortSignal): Promise<ExamVersionReceipt>;
export declare function handleCreateCadencePaper(rpc: StudentRpcContext, sessionId: StudentSessionId, request: CadencePaperRequest, signal: AbortSignal): Promise<ExamVersionReceipt>;
export declare function handleCreateWorkbookPaper(rpc: StudentRpcContext, sessionId: StudentSessionId, request: WorkbookPaperRequest, signal: AbortSignal): Promise<WorkbookPaperReply>;
export declare function handleRecognizeExam(rpc: StudentRpcContext, sessionId: StudentSessionId, attemptId: string, requestId: string, revision: number, allowRetry: boolean, signal: AbortSignal): Promise<ExamAttemptView>;
export declare function handleExamImage(rpc: StudentRpcContext, sessionId: StudentSessionId, attemptId: string, photoId: string, signal: AbortSignal): Promise<{
    data: string;
    mediaType: string;
}>;
//# sourceMappingURL=exams.d.ts.map