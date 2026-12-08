/** Host operations share the authorized main conversation and protected workspace store. */
import type { Agent } from '@deepseek-ai/dsh-agent';
import type { ToolExecution } from '@deepseek-ai/dsh-tools';
import type { Context } from '@deepseek-ai/cordis';
import { type LearningCommand, type LearningActivityView, type TranscriptCommand, type AudioTranscript, type LearningOverview } from './activity-schema.ts';
declare module '@deepseek-ai/dsh-llm' {
    interface MessageSourceMap {
        'student-activity': {
            kind: 'user';
            rpcId: string;
            studentActivity: {
                id: string;
                action: 'start' | 'answer' | 'end';
                attemptId?: string;
            };
        };
    }
}
type Execution = Pick<ToolExecution, 'agent' | 'signal'>;
/** Reconcile against durable inbox insertions before waking the driver; a lost response never admits twice. */
export declare function deliverLearning(agent: Agent): Promise<void>;
/** Restore pending work only when its native session is restored, before the driver consumes its inbox. */
export declare function registerLearningRecovery(ctx: Context): void;
/** Reads remain available when delivery fails; saved attempts never depend on tutor availability. */
export declare function learningView(exec: Execution, id: string): Promise<LearningActivityView>;
export declare function learningOverview(exec: Execution): Promise<LearningOverview>;
export declare function learningCommand(exec: Execution, raw: LearningCommand): Promise<LearningActivityView | LearningOverview>;
export declare function learningTranscript(exec: Execution, raw: TranscriptCommand): Promise<AudioTranscript | null>;
export {};
//# sourceMappingURL=activity-service.d.ts.map