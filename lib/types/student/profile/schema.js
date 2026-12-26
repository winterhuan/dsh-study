/** Personal observations remain separate from source-backed learning evidence. */
import { z } from 'zod';
import { tutoringSelectionSchema } from "../tutoring/schema.js";
export const profileFieldsSchema = z.object({
    name: z.string().trim().max(40), grade: z.string().trim().max(40),
    progress: z.string().trim().max(500), goal: z.string().trim().max(500),
}).strict();
export const personalProfileSchema = z.object({
    revision: z.number().int().nonnegative(), fields: profileFieldsSchema,
    notes: z.array(z.object({ id: z.string(), text: z.string(), at: z.number() })),
    lastCourseId: z.string().nullable(),
    courseProgress: z.record(z.string(), z.enum(['active', 'done'])).optional(),
    currentLessons: z.record(z.string(), z.string()).optional(),
    completedLessons: z.record(z.string(), z.number()).optional(),
    courseOpenedAt: z.record(z.string(), z.number()).optional(),
    courseSyncedAt: z.record(z.string(), z.number()).optional(),
});
export const profileCommandSchema = z.discriminatedUnion('action', [
    z.object({ action: z.literal('course-progress'), revision: z.number().int().nonnegative(), id: z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/u), state: z.enum(['active', 'done', 'clear']) }).strict(),
    z.object({ action: z.literal('lesson-progress'), revision: z.number().int().nonnegative(), id: z.string().min(1).max(512), subject: z.string().min(1).max(80), state: z.enum(['active', 'done', 'clear']) }).strict(),
    z.object({ action: z.literal('save'), revision: z.number().int().nonnegative(), fields: profileFieldsSchema }).strict(),
    z.object({ action: z.literal('note'), id: z.string().regex(/^[a-zA-Z0-9_-]{1,160}$/u), text: z.string().trim().min(1).max(1000) }).strict(),
]);
export const learningOwnerSchema = z.object({ learnerId: z.string(), termId: z.string() });
export const attemptMaterialSchema = z.object({ owner: learningOwnerSchema, title: z.string().max(160).optional(), selection: tutoringSelectionSchema });
export const assessmentSchema = z.object({
    attemptId: z.string().min(1).max(160), outcome: z.enum(['correct', 'incorrect', 'unknown']),
    hint: z.enum(['independent', 'assisted', 'unknown']), reason: z.string().trim().min(1).max(2000),
    conceptId: z.string().min(1).max(160).optional(),
    targetId: z.string().min(1).max(160).optional(),
}).strict();
//# sourceMappingURL=schema.js.map