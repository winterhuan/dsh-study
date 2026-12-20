/** Rewards describe effort; learning judgments remain owned by the profile evidence. */
import { z } from 'zod'
import type { LearningEvidence } from '../profile/schema.ts'
import type { StudentSessionId } from '../types.ts'

/** Supported learning reward collection themes. */
export const rewardThemeSchema = z.enum(['ocean', 'forest', 'space'])
/** Visual themes share one lifetime count. */
export type RewardTheme = z.infer<typeof rewardThemeSchema>
/** Ocean collection item IDs ordered by their unlock milestone. */
export const OCEAN_REWARD_ITEM_IDS = ['shell', 'otter', 'turtle', 'whale'] as const
/** Forest collection item IDs ordered by their unlock milestone. */
export const FOREST_REWARD_ITEM_IDS = ['sprout', 'fox', 'pond', 'newSprout'] as const
/** Space collection item IDs ordered by their unlock milestone. */
export const SPACE_REWARD_ITEM_IDS = ['planet', 'rocket', 'saturn', 'probe'] as const
/** Collection inventory keyed by reward theme. */
export const REWARD_THEME_ITEM_IDS: Record<RewardTheme, readonly string[]> = {
  ocean: OCEAN_REWARD_ITEM_IDS,
  forest: FOREST_REWARD_ITEM_IDS,
  space: SPACE_REWARD_ITEM_IDS,
}
/** Grid cell and quarter-turn facing for one unlocked collection item. */
export const dioramaPlacementSchema = z.object({
  slot: z.number().int().min(0).max(7),
  facing: z.number().int().min(0).max(3).default(0),
}).strict()
/** Persisted placement for a collection item. */
export type DioramaPlacement = z.infer<typeof dioramaPlacementSchema>
/** Backward-compatible preferences, collection placements, and opt-in timestamp. */
export const rewardSettingsSchema = z.object({
  revision: z.number().int().nonnegative(), theme: rewardThemeSchema.nullable(), startedAt: z.number().nullable(),
  agreement: z.object({ title: z.string(), start: z.number().int().nonnegative(), fulfilledAt: z.number().nullable() }).nullable(),
  diorama: z.partialRecord(rewardThemeSchema, z.record(z.string(), dioramaPlacementSchema)).optional(),
})
/** Revision-checked preferences and the permanent opt-in timestamp. */
export type RewardSettings = z.infer<typeof rewardSettingsSchema>
/** Validated learner commands for themes, claims, agreements, and diorama placement. */
export const rewardCommandSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('theme'), revision: z.number().int().nonnegative(), theme: rewardThemeSchema }).strict(),
  z.object({ action: z.literal('claim'), evidenceId: z.string().min(1).max(500) }).strict(),
  z.object({ action: z.literal('agreement'), revision: z.number().int().nonnegative(), title: z.string().trim().min(1).max(80) }).strict(),
  z.object({ action: z.literal('fulfill'), revision: z.number().int().nonnegative() }).strict(),
  z.object({ action: z.literal('diorama'), revision: z.number().int().nonnegative(), theme: rewardThemeSchema, placements: z.record(z.string(), dioramaPlacementSchema) }).strict(),
])
/** Explicit user actions never carry award points or an assessment. */
/** Explicit user actions accepted by the rewards Host service. */
export type RewardCommand = z.infer<typeof rewardCommandSchema>
/** Evidence-supported encouragement, independent of mastery status. */
export type RewardKind = 'try' | 'progress' | 'remember'
/** Immutable receipt refers back to the original answer; the host owns classification and time. */
export interface RewardReceipt {
  evidenceId: string; sessionId: StudentSessionId; kind: RewardKind; at: number; step: number
}
/** Only authorized receipts and eligible, source-backed answers enter the sidebar. */
export interface RewardView {
  settings: RewardSettings; count: number; receipts: (RewardReceipt & { question: string | null })[]; total: number; offset: number
  pending: LearningEvidence[]; pendingTotal: number; agreementProgress: number
}
/** A retry returns its original receipt with added=false. */
export interface RewardResult { rewards: RewardView; receipt: RewardReceipt | null; added: boolean }
