/** Rewards describe effort; learning judgments remain owned by the profile evidence. */
import { z } from 'zod';
import type { LearningEvidence } from '../profile/schema.ts';
import type { StudentSessionId } from '../types.ts';
/** Supported learning reward collection themes. */
export declare const rewardThemeSchema: z.ZodEnum<{
    ocean: "ocean";
    forest: "forest";
    space: "space";
}>;
/** Visual themes share one lifetime count. */
export type RewardTheme = z.infer<typeof rewardThemeSchema>;
/** Ocean collection item IDs ordered by their unlock milestone. */
export declare const OCEAN_REWARD_ITEM_IDS: readonly ["shell", "otter", "turtle", "whale"];
/** Forest collection item IDs ordered by their unlock milestone. */
export declare const FOREST_REWARD_ITEM_IDS: readonly ["sprout", "fox", "pond", "newSprout"];
/** Space collection item IDs ordered by their unlock milestone. */
export declare const SPACE_REWARD_ITEM_IDS: readonly ["planet", "rocket", "saturn", "probe"];
/** Collection inventory keyed by reward theme. */
export declare const REWARD_THEME_ITEM_IDS: Record<RewardTheme, readonly string[]>;
/** Grid cell and quarter-turn facing for one unlocked collection item. */
export declare const dioramaPlacementSchema: z.ZodObject<{
    slot: z.ZodNumber;
    facing: z.ZodDefault<z.ZodNumber>;
}, z.core.$strict>;
/** Persisted placement for a collection item. */
export type DioramaPlacement = z.infer<typeof dioramaPlacementSchema>;
/** Backward-compatible preferences, collection placements, and opt-in timestamp. */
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
    diorama: z.ZodOptional<z.ZodRecord<z.ZodEnum<{
        ocean: "ocean";
        forest: "forest";
        space: "space";
    }> & z.core.$partial, z.ZodRecord<z.ZodString, z.ZodObject<{
        slot: z.ZodNumber;
        facing: z.ZodDefault<z.ZodNumber>;
    }, z.core.$strict>>>>;
}, z.core.$strip>;
/** Revision-checked preferences and the permanent opt-in timestamp. */
export type RewardSettings = z.infer<typeof rewardSettingsSchema>;
/** Validated learner commands for themes, claims, agreements, and diorama placement. */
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
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"diorama">;
    revision: z.ZodNumber;
    theme: z.ZodEnum<{
        ocean: "ocean";
        forest: "forest";
        space: "space";
    }>;
    placements: z.ZodRecord<z.ZodString, z.ZodObject<{
        slot: z.ZodNumber;
        facing: z.ZodDefault<z.ZodNumber>;
    }, z.core.$strict>>;
}, z.core.$strict>], "action">;
/** Explicit user actions never carry award points or an assessment. */
/** Explicit user actions accepted by the rewards Host service. */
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