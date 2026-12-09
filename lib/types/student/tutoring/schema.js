import { z } from 'zod';
import { knowledgeLessonSelectionSchema } from "../knowledge/schema.js";
import { textbookId } from "../textbooks/schema.js";
/** The observed source identity for a request to start conversational tutoring. */
export const tutoringSelectionSchema = z.discriminatedUnion('kind', [
    knowledgeLessonSelectionSchema.extend({ kind: z.literal('passage') }),
    knowledgeLessonSelectionSchema.extend({ kind: z.literal('audio'), audioId: textbookId, sha256: z.string().regex(/^[a-f0-9]{64}$/u) }),
    z.object({ kind: z.literal('mistake'), mistakeId: textbookId, revision: z.number().int().positive() }).strict(),
]);
//# sourceMappingURL=schema.js.map