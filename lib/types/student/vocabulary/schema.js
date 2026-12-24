/** English vocabulary entries bound to reviewed textbook sources. */
import { z } from 'zod';
import { buildNotebookCommandSchema, notebookEntryBaseShape, notebookSourceBaseShape } from "../notebook-schema-core.js";
/** A textbook page and the sentence a captured term came from. */
export const vocabularySourceSchema = z.object({
    ...notebookSourceBaseShape,
    sentence: z.string().trim().max(500).optional(),
}).strict();
/** One current term; repeated capture appends a source rather than creating another entry. */
export const vocabularyEntrySchema = z.object({
    ...notebookEntryBaseShape,
    term: z.string().trim().min(1).max(80),
    normalized: z.string().min(1).max(80),
    reading: z.string().trim().max(120).default(''),
    meaning: z.string().trim().max(1000).default(''),
    note: z.string().trim().max(1000).default(''),
    sources: z.array(vocabularySourceSchema).min(1).max(20),
}).strict();
const optionalFields = {
    reading: z.string().trim().max(120).optional(),
    meaning: z.string().trim().max(1000).optional(),
    note: z.string().trim().max(1000).optional(),
};
/** Validated notebook read or mutation; mutations carry a retry identity. */
export const vocabularyCommandSchema = buildNotebookCommandSchema({
    addShape: { term: z.string().trim().min(1).max(80), ...optionalFields, source: vocabularySourceSchema },
    updateShape: optionalFields,
    listExtra: {},
});
/** Review mode selected when starting conversational English vocabulary practice. */
export const englishWordReviewModeSchema = z.enum(['listen-phonics', 'spell', 'context']);
/** Normalize case, apostrophes, hyphens and repeated spaces for one stable entry. */
export function normalizeVocabularyTerm(term) {
    return term.normalize('NFKC').trim().replace(/’/gu, "'").replace(/[‐‑‒–—]/gu, '-').replace(/\s+/gu, ' ').toLowerCase();
}
/** Accept one to four plain English words, allowing apostrophes and hyphens. */
export function validVocabularyTerm(term) {
    return /^[A-Za-z][A-Za-z'\-]*(?:\s[A-Za-z][A-Za-z'\-]*){0,3}$/u.test(term.trim());
}
//# sourceMappingURL=schema.js.map