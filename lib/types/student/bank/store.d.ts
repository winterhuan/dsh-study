import type { DatabaseSync } from 'node:sqlite';
import type { ExamStore } from '../exams/store.ts';
import type { KnowledgePointCatalog } from '../knowledge/catalog.ts';
import type { MistakeStore } from '../mistakes/store.ts';
import { type BankCommand, type BankReply } from './schema.ts';
import { QuestionReview } from './attribution.ts';
/** An assignment updates the one shared question, including its workbook and notebook projections. */
export declare class QuestionBank {
    private readonly db;
    private readonly mistakes;
    private readonly exams;
    readonly review: QuestionReview;
    constructor(db: DatabaseSync, catalog: KnowledgePointCatalog, mistakes: MistakeStore, exams: ExamStore);
    command(owner: string, session: string, input: BankCommand): BankReply;
}
//# sourceMappingURL=store.d.ts.map