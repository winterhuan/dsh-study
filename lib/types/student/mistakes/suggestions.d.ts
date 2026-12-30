/** Candidate ranking and verbatim evidence validation for human-confirmed textbook links. */
import { z } from 'zod';
import type { KnowledgeBook } from '../knowledge/schema.ts';
import { type MistakeLink } from './schema.ts';
/** A suggestion never becomes a formal link until the user saves the question. */
export declare const linkSuggestionSchema: z.ZodObject<{
    link: z.ZodObject<{
        bookId: z.ZodString;
        pageId: z.ZodString;
        lessonId: z.ZodOptional<z.ZodString>;
        conceptId: z.ZodOptional<z.ZodString>;
        indexSha256: z.ZodOptional<z.ZodString>;
        contentSha256: z.ZodString;
        label: z.ZodString;
    }, z.core.$strict>;
    quote: z.ZodString;
    reason: z.ZodString;
}, z.core.$strip>;
/** A source link with verbatim evidence and a model-provided explanation. */
export type LinkSuggestion = z.infer<typeof linkSuggestionSchema>;
/** Select a small subject-matched source set using lexical evidence before model ranking.
 * @param books - Validated catalog with confirmed page digests.
 * @param subject - Intake subject.
 * @param stem - Human-reviewed question text.
 * @returns At most twelve lesson or concept links ranked by lexical overlap.
 */
export declare function linkCandidates(books: KnowledgeBook[], subject: string, stem: string, reference?: string, anchors?: MistakeLink[], conceptsOnly?: boolean): MistakeLink[];
/** Validate model choices against the exact supplied source text.
 * @param value - Untrusted model output.
 * @param candidates - Numbered source excerpts provided in the model request.
 * @returns At most three distinct suggestions with verbatim evidence.
 */
export declare function parseSuggestions(value: unknown, candidates: {
    link: MistakeLink;
    text: string;
}[]): LinkSuggestion[];
//# sourceMappingURL=suggestions.d.ts.map