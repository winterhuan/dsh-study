/** Rewards describe effort; learning judgments remain owned by the profile evidence. */
import { z } from 'zod';
import type { LearningEvidence } from '../profile/schema.ts';
import type { StudentSessionId } from '../types.ts';
export declare const rewardThemeSchema: z.ZodEnum<{
    ocean: "ocean";
    forest: "forest";
    space: "space";
}>;
/** Visual themes share one lifetime count. */
export type RewardTheme = z.infer<typeof rewardThemeSchema>;
export declare const rewardSettingsSchema: z.ZodObject<{
    revision: z.ZodNumber;
    theme: z.ZodNullable<z.ZodEnum<{
        ocean: "ocean";
        forest: "forest";
        space: "space";
    }>>;
    startedAt: z.ZodNullable<z.ZodNumber>;
    agreement: z.ZodNullable<z.ZodObject<{
        title: z.ZodString;
        start: z.ZodNumber;
        fulfilledAt: z.ZodNullable<z.ZodNumber>;
    }, z.core.$strip>>;
}, z.core.$strip>;
/** Revision-checked preferences and the permanent opt-in timestamp. */
export type RewardSettings = z.infer<typeof rewardSettingsSchema>;
export declare const rewardCommandSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    action: z.ZodLiteral<"theme">;
    revision: z.ZodNumber;
    theme: z.ZodEnum<{
        ocean: "ocean";
        forest: "forest";
        space: "space";
    }>;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"claim">;
    evidenceId: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"agreement">;
    revision: z.ZodNumber;
    title: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"fulfill">;
    revision: z.ZodNumber;
}, z.core.$strict>], "action">;
/** Explicit user actions never carry award points or an assessment. */
export type RewardCommand = z.infer<typeof rewardCommandSchema>;
/** Evidence-supported encouragement, independent of mastery status. */
export type RewardKind = 'try' | 'progress' | 'remember';
/** Immutable receipt refers back to the original answer; the host owns classification and time. */
export interface RewardReceipt {
    evidenceId: string;
    sessionId: StudentSessionId;
    kind: RewardKind;
    at: number;
    step: number;
}
/** Only authorized receipts and eligible, source-backed answers enter the sidebar. */
export interface RewardView {
    settings: RewardSettings;
    count: number;
    receipts: (RewardReceipt & {
        question: string | null;
    })[];
    total: number;
    offset: number;
    pending: LearningEvidence[];
    pendingTotal: number;
    agreementProgress: number;
}
/** A retry returns its original receipt with added=false. */
export interface RewardResult {
    rewards: RewardView;
    receipt: RewardReceipt | null;
    added: boolean;
}
//# sourceMappingURL=schema.d.ts.map