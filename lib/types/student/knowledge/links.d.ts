/** Textbook association choices use the content digests from the validated catalog. */
import type { KnowledgeBook } from './schema.ts';
import type { MistakeLink } from '../mistakes/schema.ts';
/** Build page, lesson and concept choices without re-reading source files.
 * @param books - Catalog with current content digests; unpublished indices supply page choices only.
 * @returns Association choices in textbook and source-page order.
 */
export declare function knowledgeLinks(books: KnowledgeBook[]): MistakeLink[];
//# sourceMappingURL=links.d.ts.map