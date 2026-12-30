/** Unscored school papers preserve separate page transcriptions and parent decisions. */
import { z } from 'zod';
import { textbookId as id } from "../textbooks/schema.js";
import { captureSchema, regionSchema, responseEvidenceSchema, responsePartsSchema } from "../mistakes/schema.js";
const text = z.string().max(8000);
/** One question on an already completed paper. */
export const schoolQuestionSchema = z.object({
    id, number: z.string().max(40), stem: text, answer: text, reference: text.default(''),
    responseEvidence: responseEvidenceSchema.optional(), parts: responsePartsSchema.optional(),
    regions: z.array(regionSchema).min(1).max(20),
    judgment: z.enum(['unknown', 'wrong', 'partial', 'correct', 'blank']),
}).strict();
const page = { id, pageId: id };
const revision = z.number().int().nonnegative();
const pageIds = z.array(id).min(1).max(40).refine(ids => new Set(ids).size === ids.length);
/** Reserve the full page order before accepting the first upload. */
export const schoolCommandSchema = z.discriminatedUnion('action', [
    z.object({ action: z.literal('list') }).strict(),
    z.object({ action: z.literal('practice'), id }).strict(),
    z.object({ action: z.literal('create'), id, title: captureSchema.shape.title, subject: captureSchema.shape.subject, date: captureSchema.shape.date, pageIds }).strict(),
    z.object({ action: z.literal('adopt'), id, revision, pageIds }).strict(),
    z.object({ action: z.literal('upload'), ...page, data: z.string().min(1).max(28000000) }).strict(),
    z.object({ action: z.literal('page'), ...page }).strict(),
    z.object({ action: z.literal('image'), ...page }).strict(),
    z.object({ action: z.literal('transcribe'), ...page, revision }).strict(),
    z.object({ action: z.literal('review'), ...page, revision, operationId: id, questions: z.array(schoolQuestionSchema).max(150) }).strict(),
]);
/** Runtime shape check for the JSON reply from a school-paper command. */
export const schoolReplySchema = z.custom(value => !!value && typeof value === 'object');
//# sourceMappingURL=school-schema.js.map