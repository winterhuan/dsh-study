/** Rewards describe effort; learning judgments remain owned by the profile evidence. */
import { z } from 'zod'
import type { LearningEvidence } from '../profile/schema.ts'
import type { StudentSessionId } from '../types.ts'

export const rewardThemeSchema = z.enum(['ocean', 'forest', 'space'])
/** Visual themes share one lifetime count. */
export type RewardTheme = z.infer<typeof rewardThemeSchema>
export const rewardSettingsSchema = z.object({
  revision: z.number().int().nonnegative(), theme: rewardThemeSchema.nullable(), startedAt: z.number().nullable(),
  agreement: z.object({ title: z.string(), start: z.number().int().nonnegative(), fulfilledAt: z.number().nullable() }).nullable(),
})
/** Revision-checked preferences and the permanent opt-in timestamp. */
export type RewardSettings = z.infer<typeof rewardSettingsSchema>
export const rewardCommandSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('theme'), revision: z.number().int().nonnegative(), theme: rewardThemeSchema }).strict(),
  z.object({ action: z.literal('claim'), evidenceId: z.string().min(1).max(500) }).strict(),
  z.object({ action: z.literal('agreement'), revision: z.number().int().nonnegative(), title: z.string().trim().min(1).max(80) }).strict(),
  z.object({ action: z.literal('fulfill'), revision: z.number().int().nonnegative() }).strict(),
])
/** Explicit user actions never carry award points or an assessment. */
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
