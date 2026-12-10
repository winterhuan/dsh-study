/** Rewards describe effort; learning judgments remain owned by the profile evidence. */
import { z } from 'zod';
export const rewardThemeSchema = z.enum(['ocean', 'forest', 'space']);
export const rewardSettingsSchema = z.object({
    revision: z.number().int().nonnegative(), theme: rewardThemeSchema.nullable(), startedAt: z.number().nullable(),
    agreement: z.object({ title: z.string(), start: z.number().int().nonnegative(), fulfilledAt: z.number().nullable() }).nullable(),
});
export const rewardCommandSchema = z.discriminatedUnion('action', [
    z.object({ action: z.literal('theme'), revision: z.number().int().nonnegative(), theme: rewardThemeSchema }).strict(),
    z.object({ action: z.literal('claim'), evidenceId: z.string().min(1).max(500) }).strict(),
    z.object({ action: z.literal('agreement'), revision: z.number().int().nonnegative(), title: z.string().trim().min(1).max(80) }).strict(),
    z.object({ action: z.literal('fulfill'), revision: z.number().int().nonnegative() }).strict(),
]);
//# sourceMappingURL=schema.js.map