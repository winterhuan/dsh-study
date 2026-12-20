/** Rewards describe effort; learning judgments remain owned by the profile evidence. */
import { z } from 'zod';
/** Supported learning reward collection themes. */
export const rewardThemeSchema = z.enum(['ocean', 'forest', 'space']);
/** Ocean collection item IDs ordered by their unlock milestone. */
export const OCEAN_REWARD_ITEM_IDS = ['shell', 'otter', 'turtle', 'whale'];
/** Forest collection item IDs ordered by their unlock milestone. */
export const FOREST_REWARD_ITEM_IDS = ['sprout', 'fox', 'pond', 'newSprout'];
/** Space collection item IDs ordered by their unlock milestone. */
export const SPACE_REWARD_ITEM_IDS = ['planet', 'rocket', 'saturn', 'probe'];
/** Collection inventory keyed by reward theme. */
export const REWARD_THEME_ITEM_IDS = {
    ocean: OCEAN_REWARD_ITEM_IDS,
    forest: FOREST_REWARD_ITEM_IDS,
    space: SPACE_REWARD_ITEM_IDS,
};
/** Grid cell and quarter-turn facing for one unlocked collection item. */
export const dioramaPlacementSchema = z.object({
    slot: z.number().int().min(0).max(7),
    facing: z.number().int().min(0).max(3).default(0),
}).strict();
/** Backward-compatible preferences, collection placements, and opt-in timestamp. */
export const rewardSettingsSchema = z.object({
    revision: z.number().int().nonnegative(), theme: rewardThemeSchema.nullable(), startedAt: z.number().nullable(),
    agreement: z.object({ title: z.string(), start: z.number().int().nonnegative(), fulfilledAt: z.number().nullable() }).nullable(),
    diorama: z.partialRecord(rewardThemeSchema, z.record(z.string(), dioramaPlacementSchema)).optional(),
});
/** Validated learner commands for themes, claims, agreements, and diorama placement. */
export const rewardCommandSchema = z.discriminatedUnion('action', [
    z.object({ action: z.literal('theme'), revision: z.number().int().nonnegative(), theme: rewardThemeSchema }).strict(),
    z.object({ action: z.literal('claim'), evidenceId: z.string().min(1).max(500) }).strict(),
    z.object({ action: z.literal('agreement'), revision: z.number().int().nonnegative(), title: z.string().trim().min(1).max(80) }).strict(),
    z.object({ action: z.literal('fulfill'), revision: z.number().int().nonnegative() }).strict(),
    z.object({ action: z.literal('diorama'), revision: z.number().int().nonnegative(), theme: rewardThemeSchema, placements: z.record(z.string(), dioramaPlacementSchema) }).strict(),
]);
//# sourceMappingURL=schema.js.map