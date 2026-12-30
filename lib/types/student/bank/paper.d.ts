import type { DatabaseSync } from 'node:sqlite';
import type { ExamStore } from '../exams/store.ts';
import type { BankCommand, BankReply } from './schema.ts';
/** Reuse the current presentation and scoring rules, retaining the bank ID. Never turn a missing key into a wrong answer. */
export declare function bankPaper(db: DatabaseSync, exams: ExamStore, owner: string, session: string, input: Extract<BankCommand, {
    action: 'paper';
}>): BankReply;
//# sourceMappingURL=paper.d.ts.map