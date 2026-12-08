/** Protected SQLite owner for short activities, immutable sources and durable conversation delivery. */
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { type LearningActivity, type LearningOwner, type ActivitySource, type QuestionInput, type LearningCommand, type AudioTranscript, type TranscriptCommand, type LearningRecommendation } from './activity-schema.ts';
export declare const learningHash: (value: unknown) => string;
declare const deliverySchema: z.ZodObject<{
    id: z.ZodString;
    activityId: z.ZodString;
    sessionId: z.ZodString;
    kind: z.ZodEnum<{
        answer: "answer";
        start: "start";
        end: "end";
    }>;
    attemptId: z.ZodOptional<z.ZodString>;
    state: z.ZodEnum<{
        pending: "pending";
        delivered: "delivered";
    }>;
}, z.core.$strict>;
export type LearningDelivery = z.infer<typeof deliverySchema>;
export interface LearningAsset {
    hash: string;
    bytes: Uint8Array;
    mediaType: string;
}
export declare class LearningStore {
    private readonly db;
    constructor(db: DatabaseSync);
    private transaction;
    private receipt;
    private write;
    get(owner: LearningOwner, id: string, sessionId?: string): LearningActivity;
    list(owner: LearningOwner, limit?: number): LearningActivity[];
    priorStart(owner: LearningOwner, sessionId: string, requestId: string, request: unknown): LearningActivity | undefined;
    start(owner: LearningOwner, sessionId: string, requestId: string, request: unknown, source: ActivitySource, assets: LearningAsset[], related?: {
        activity: LearningActivity;
        questionId?: string | undefined;
        segmentId?: string | undefined;
    }): LearningActivity;
    asset(owner: LearningOwner, activityId: string, hash: string): {
        data: string;
        mediaType: string;
    };
    private enqueue;
    deliveries(owner: LearningOwner, sessionId: string, activityId?: string): LearningDelivery[];
    delivered(delivery: LearningDelivery): void;
    private newQuestion;
    question(owner: LearningOwner, sessionId: string, activityId: string, requestId: string, input: QuestionInput): LearningActivity;
    feedback(owner: LearningOwner, sessionId: string, id: string, attemptId: string, requestId: string, text: string, judgment: 'unknown' | 'resolved' | 'needs-help'): LearningActivity;
    private advance;
    command(owner: LearningOwner, sessionId: string, command: Exclude<LearningCommand, {
        action: 'start' | 'deliver' | 'dismiss' | 'recommendation';
    }>): LearningActivity;
    transcript(audioId: string, sha256: string): AudioTranscript | undefined;
    saveTranscript(command: Exclude<TranscriptCommand, {
        action: 'read';
    }>, duration: number): AudioTranscript;
    dismiss(owner: LearningOwner, id: string): void;
    recommendations(owner: LearningOwner): LearningRecommendation[];
}
export {};
//# sourceMappingURL=activity-store.d.ts.map