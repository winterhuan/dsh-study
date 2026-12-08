/** Client callbacks own draft timers and native navigation, without introducing another session. */
import type { Context } from '@deepseek-ai/cordis';
import { type ActivityCheckpoint, type LearningActivity, type LearningActivityView, type LearningCommand, type ActivitySelection, type TranscriptCommand } from '../learning/activity-schema.ts';
import type { StudentSessionId } from '../types.ts';
import type { Translate } from './locales.ts';
type Draft = {
    checkpoint: ActivityCheckpoint;
    activity: LearningActivity;
    request?: Extract<LearningCommand, {
        action: 'checkpoint';
    }> | undefined;
    timer?: ReturnType<typeof setTimeout> | undefined;
    saving?: Promise<LearningActivityView> | undefined;
    saved(value: LearningActivityView): void;
    failed(error: Error): void;
};
/** One callback face is shared by the sidebar, source details and conversation cards. */
export declare function createLearningActions(scope: Context, t: Translate): {
    command(sessionId: StudentSessionId, command: LearningCommand): Promise<LearningActivityView | import("../types.ts").LearningOverview>;
    start(sessionId: StudentSessionId, selection: ActivitySelection, requestId: string): Promise<LearningActivityView>;
    open(sessionId: string, activityId: string, evidenceId?: string): Promise<void>;
    transcript(sessionId: StudentSessionId, command: TranscriptCommand): Promise<{
        audioId: string;
        sha256: string;
        revision: number;
        duration: number;
        state: "draft" | "stale" | "reviewed";
        segments: {
            id: string;
            start: number;
            end: number;
            text: string;
        }[];
        reviewedAt: number | null;
    } | null>;
    recover(activity: LearningActivity): ActivityCheckpoint | undefined;
    schedule(activity: LearningActivity, checkpoint: ActivityCheckpoint, saved: Draft["saved"], failed: Draft["failed"]): void;
    flush: (id: string) => Promise<LearningActivityView | undefined>;
    discard(id: string): void;
    openKnowledge: () => void;
};
export type LearningActions = ReturnType<typeof createLearningActions>;
export {};
//# sourceMappingURL=learning-actions.d.ts.map