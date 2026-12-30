import type { KnowledgeBook, KnowledgeIndex } from './schema.ts';
import type { Textbook } from '../textbooks/schema.ts';
import type { MistakeLink } from '../mistakes/schema.ts';
/** Catalog snapshot used within the publication transaction. */
export declare function publishedBook(book: Textbook, next: KnowledgeIndex, printed: Map<string, string>): KnowledgeBook;
/** Build one translation table per publication. Never match by an ordinal ID alone. */
export declare function catalogLinkMigration(book: Textbook, previous: KnowledgeIndex, next: KnowledgeIndex, printed: Map<string, string>, publication?: boolean): (link: MistakeLink) => MistakeLink;
//# sourceMappingURL=migration.d.ts.map