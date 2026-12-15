import type { ExamAttemptView, ExamAnswerInput } from '../exams/schema.ts';
type Pending = {
    requestId: string;
    answer: ExamAnswerInput;
};
/** Owns the pending answers and serialized writes for one online attempt. */
export declare class AttemptSession {
    current: ExamAttemptView;
    private readonly save;
    private readonly changed;
    private readonly failed;
    private readonly pending;
    private readonly key;
    private timer?;
    private saving;
    private closed;
    constructor(workspaceId: string, current: ExamAttemptView, save: (attemptId: string, entry: Pending) => Promise<ExamAttemptView>, changed: () => void, failed: (reason: unknown) => void);
    get drafts(): {
        [k: string]: string;
    };
    get dirty(): boolean;
    private persist;
    private put;
    edit(questionId: string, response: string): void;
    schedule(): void;
    update(latest: ExamAttemptView): void;
    private drain;
    flush(): Promise<void>;
    close(): void;
}
export {};
//# sourceMappingURL=exams-attempt-session.d.ts.map