import type { KnowledgeIndex } from './schema.ts';
import type { Textbook } from '../textbooks/schema.ts';
import type { MistakeLink } from '../mistakes/schema.ts';
/** Build one translation table per publication. Never match by an ordinal ID alone. */
export declare function catalogLinkMigration(book: Textbook, previous: KnowledgeIndex, next: KnowledgeIndex, printed: Map<string, string>): (link: MistakeLink) => MistakeLink;
//# sourceMappingURL=migration.d.ts.map