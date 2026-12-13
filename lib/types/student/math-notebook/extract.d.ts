/** Conservative candidate extraction from confirmed math textbook Markdown. */
import type { KnowledgeBook } from '../knowledge/schema.ts';
import { type MathNotebookCategory, type MathNotebookSource } from './schema.ts';
/** One unconfirmed candidate extracted from a math textbook page for parent review. */
export interface ExtractedMathNotebookCandidate {
    title: string;
    category: MathNotebookCategory;
    expression: string;
    example: string;
    source: MathNotebookSource;
    alreadySaved?: boolean;
}
/** Extract conservative math formula, unit, method and pitfall candidates without calling a model.
 * @param markdown - Confirmed math textbook page Markdown.
 * @param source - Verified page source identity without excerpt.
 * @returns Deduplicated candidate list capped at 60 items per page.
 */
export declare function extractMathNotebookFromMarkdown(markdown: string, source: Omit<MathNotebookSource, 'excerpt'>): ExtractedMathNotebookCandidate[];
/** Extract math formula/method candidates directly from reviewed `knowledge.json` concepts.
 * @param book - Enabled math KnowledgeBook with a current reviewed index.
 * @param lessonId - Optional lesson filter; omitted scans all non-supplemental lessons.
 * @returns Deduplicated candidate list mapped from reviewed concept definitions and examples.
 */
export declare function extractMathNotebookFromConcepts(book: KnowledgeBook, lessonId?: string): ExtractedMathNotebookCandidate[];
//# sourceMappingURL=extract.d.ts.map