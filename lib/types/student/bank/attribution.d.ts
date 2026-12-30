import type { DatabaseSync } from 'node:sqlite';
import type { KnowledgePointCatalog } from '../knowledge/catalog.ts';
import type { KnowledgeBook } from '../knowledge/schema.ts';
import type { WorkbookStore } from '../workbooks/store.ts';
import type { BankDecision } from './schema.ts';
/** A proposed name may have no matching ID. Only a reviewer can add it to the catalog. */
export declare class QuestionReview {
    private readonly db;
    private readonly catalog;
    constructor(db: DatabaseSync, catalog: KnowledgePointCatalog);
    private candidate;
    /** Apply the same recognition pass to every original question. Reviewed decisions always win. */
    importWorkbook(owner: string, workbooks: WorkbookStore, books: Map<string, KnowledgeBook>): void;
    suggest(owner: string, id: string): void;
    decide(owner: string, decision: BankDecision): void;
}
//# sourceMappingURL=attribution.d.ts.map