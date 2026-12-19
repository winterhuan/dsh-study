/** Daily, weekly and monthly spaced-review cadence models with discipline-specific tracking (Math depth, English daily streak, Chinese reading volume). */
import { z } from 'zod';
const idStr = z.string().regex(/^[a-zA-Z0-9_:-]{1,120}$/u);
const dateStr = z.string().date();
const windowKeyStr = z.string().regex(/^(?:\d{4}-\d{2}-\d{2}|\d{4}-W\d{2}|\d{4}-\d{2})$/u);
/** Review cycle tier: same-evening daily, weekend weekly, or month-end monthly. */
export const cadencePeriodSchema = z.enum(['daily', 'weekly', 'monthly']);
/** Three-tier retention ladder corresponding to 1-day, 7-day and 30-day review intervals. */
export const retentionStageSchema = z.enum(['new', 'daily', 'weekly', 'monthly']);
/** Four-step math mastery progression: uncorrected -> redone original -> variant mastered -> spaced rechecked. */
export const mathMasteryStageSchema = z.enum(['uncorrected', 'redone', 'mastered', 'rechecked']);
/** Category of a logged Chinese reading item. */
export const readingCategorySchema = z.enum(['workbook', 'book', 'story', 'poem', 'science']);
/** Persisted per-window review check-in state and generated review paper references. */
export const cadenceCheckInSchema = z.object({
    period: cadencePeriodSchema,
    windowKey: windowKeyStr,
    completedLessonKeys: z.array(z.string().max(320)).max(200),
    completedMistakeIds: z.array(z.string().max(160)).max(200),
    examVersionIds: z.array(z.string().max(160)).max(50),
    updatedAt: z.number().int().positive(),
}).strict();
/** One persisted Chinese reading accumulation entry (from workbook passages, pasted passages, or extracurricular books). */
export const readingEntrySchema = z.object({
    id: idStr,
    date: dateStr,
    title: z.string().trim().min(1).max(200),
    category: readingCategorySchema,
    chars: z.number().int().min(0).max(500_000),
    pages: z.number().int().min(0).max(5000),
    sourceKey: z.string().max(240).optional(),
    content: z.string().max(8000).optional(),
    note: z.string().trim().max(500).default(''),
    at: z.number().int().positive(),
}).strict();
/** One persisted daily English touch record (e.g. casual listening/playlist check-in). */
export const englishTouchSchema = z.object({
    date: dateStr,
    kind: z.enum(['listening', 'reading', 'vocab']),
    note: z.string().trim().max(200).default(''),
    at: z.number().int().positive(),
}).strict();
/** Validated mutations for cadence review completion, English daily continuity, and Chinese reading accumulation. */
export const cadenceCommandSchema = z.discriminatedUnion('action', [
    z.object({
        action: z.literal('complete-item'),
        period: cadencePeriodSchema,
        windowKey: windowKeyStr,
        itemKind: z.enum(['lesson', 'mistake']),
        itemKey: z.string().trim().min(1).max(320),
        done: z.boolean(),
    }).strict(),
    z.object({
        action: z.literal('english-touch'),
        date: dateStr,
        kind: z.enum(['listening', 'reading', 'vocab']).default('listening'),
        note: z.string().trim().max(200).optional(),
    }).strict(),
    z.object({
        action: z.literal('log-reading'),
        date: dateStr,
        title: z.string().trim().min(1).max(200),
        category: readingCategorySchema,
        chars: z.number().int().min(0).max(500_000).optional(),
        pages: z.number().int().min(0).max(5000).optional(),
        sourceKey: z.string().trim().min(1).max(240).optional(),
        content: z.string().trim().max(8000).optional(),
        note: z.string().trim().max(500).optional(),
    }).strict(),
    z.object({
        action: z.literal('remove-reading'),
        id: idStr,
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