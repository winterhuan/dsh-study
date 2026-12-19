import { z } from 'zod';
import { knowledgeLessonSelectionSchema } from "../knowledge/schema.js";
import { chineseWordReviewModeSchema } from "../chinese-wordbook/schema.js";
import { englishWordReviewModeSchema } from "../vocabulary/schema.js";
import { mathNotebookReviewModeSchema } from "../math-notebook/schema.js";
import { textbookId } from "../textbooks/schema.js";
const priorAttemptSchema = z.object({
    answer: z.string().trim().max(4000),
    usedHint: z.boolean().optional(),
    note: z.string().trim().max(600).optional(),
}).strict();
/** The observed source identity for a request to start conversational tutoring. */
export const tutoringSelectionSchema = z.discriminatedUnion('kind', [
    knowledgeLessonSelectionSchema.extend({ kind: z.literal('passage'), practice: z.object({ conceptId: textbookId.optional() }).strict().optional() }),
    knowledgeLessonSelectionSchema.extend({ kind: z.literal('roleplay'), mode: z.enum(['script', 'blind']).default('script') }),
    knowledgeLessonSelectionSchema.extend({ kind: z.literal('recitation'), resumeContentSha256: z.string().regex(/^[a-f0-9]{64}$/u).optional() }),
    knowledgeLessonSelectionSchema.extend({ kind: z.literal('writing') }),
    knowledgeLessonSelectionSchema.extend({ kind: z.literal('math-example') }),
    knowledgeLessonSelectionSchema.extend({ kind: z.literal('math-variant') }),
    knowledgeLessonSelectionSchema.extend({ kind: z.literal('lesson-explainer') }),
    knowledgeLessonSelectionSchema.extend({ kind: z.literal('audio'), audioId: textbookId, sha256: z.string().regex(/^[a-f0-9]{64}$/u), resumeRevision: z.number().int().nonnegative().optional() }),
    z.object({ kind: z.literal('mistakes'), questions: z.array(z.object({ mistakeId: textbookId, revision: z.number().int().positive(), priorAttempt: priorAttemptSchema.optional() }).strict()).min(1).max(5), group: z.object({ bookId: textbookId, lessonId: textbookId, conceptId: textbookId.optional() }).strict() }).strict(),
    z.object({ kind: z.literal('vocabulary'), bookId: textbookId, lessonId: textbookId, indexSha256: z.string().regex(/^[a-f0-9]{64}$/u), entryIds: z.array(textbookId).min(1).max(10), mode: englishWordReviewModeSchema.default('listen-phonics') }).strict(),
    z.object({ kind: z.literal('chinese-wordbook'), bookId: textbookId, lessonId: textbookId, indexSha256: z.string().regex(/^[a-f0-9]{64}$/u), entryIds: z.array(textbookId).min(1).max(10), mode: chineseWordReviewModeSchema.default('recognize') }).strict(),
    z.object({ kind: z.literal('math-notebook'), bookId: textbookId, lessonId: textbookId, indexSha256: z.string().regex(/^[a-f0-9]{64}$/u), entryIds: z.array(textbookId).min(1).max(10), mode: mathNotebookReviewModeSchema.default('recall') }).strict(),
    z.object({ kind: z.literal('mistake'), mistakeId: textbookId, revision: z.number().int().positive(), priorAttempt: priorAttemptSchema.optional(), explainMode: z.enum(['standard', 'explainer']).optional() }).strict(),
]);
//# sourceMappingURL=schema.js.map