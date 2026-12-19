/** Daily, weekly and monthly spaced-review cadence models derived from Study learning records. */
import { z } from 'zod';
const windowKeyStr = z.string().regex(/^(?:\d{4}-\d{2}-\d{2}|\d{4}-W\d{2}|\d{4}-\d{2})$/u);
/** Review cycle tier: same-evening daily, weekend weekly, or month-end monthly. */
export const cadencePeriodSchema = z.enum(['daily', 'weekly', 'monthly']);
/** Three-tier retention ladder corresponding to 1-day, 7-day and 30-day review intervals. */
export const retentionStageSchema = z.enum(['new', 'daily', 'weekly', 'monthly']);
/** Persisted per-window review check-in state and generated review paper references. */
export const cadenceCheckInSchema = z.object({
    period: cadencePeriodSchema,
    windowKey: windowKeyStr,
    completedLessonKeys: z.array(z.string().max(320)).max(200),
    completedMistakeIds: z.array(z.string().max(160)).max(200),
    examVersionIds: z.array(z.string().max(160)).max(50),
    updatedAt: z.number().int().positive(),
}).strict();
/** Validated mutations for marking review items done inside a daily/weekly/monthly window. */
export const cadenceCommandSchema = z.discriminatedUnion('action', [
    z.object({
        action: z.literal('complete-item'),
        period: cadencePeriodSchema,
        windowKey: windowKeyStr,
        itemKind: z.enum(['lesson', 'mistake']),
        itemKey: z.string().trim().min(1).max(320),
        done: z.boolean(),
    }).strict(),
]);
/** Request to deterministically build a zero-LLM review paper for one period and subject. */
export const cadencePaperRequestSchema = z.object({
    period: cadencePeriodSchema,
    windowKey: windowKeyStr,
    subject: z.enum(['math', 'chinese', 'english']),
    requestId: z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/u),
    paperId: z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/u),
    title: z.string().trim().min(1).max(160).optional(),
    firstMode: z.enum(['online', 'paper']).default('online'),
    maxQuestions: z.number().int().min(1).max(20).default(15),
}).strict();
//# sourceMappingURL=schema.js.map