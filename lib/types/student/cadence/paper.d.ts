/** Deterministic zero-LLM review paper builder combining period mistakes and companion workbook exercises. */
import type { KnowledgeBook } from '../knowledge/schema.ts';
import type { Mistake } from '../mistakes/schema.ts';
import { type ExamVersion } from '../exams/schema.ts';
import type { WorkbookPage, WorkbookQuestion } from '../workbooks/schema.ts';
import type { CadencePaperRequest } from './schema.ts';
/** One confirmed mistake candidate eligible for a cadence review paper. */
export interface CadencePaperMistakeSource {
    mistake: Mistake;
    sourceTitle: string;
}
/** One transcribed workbook question eligible for a cadence review paper. */
export interface CadencePaperWorkbookSource {
    page: WorkbookPage;
    workbookTitle: string;
    question: WorkbookQuestion;
}
/** Build a validated ExamVersion draft from period mistakes (prioritized) and companion workbook questions. */
export declare function buildCadenceReviewPaper(request: CadencePaperRequest, book: KnowledgeBook, mistakeItems: readonly CadencePaperMistakeSource[], workbookItems: readonly CadencePaperWorkbookSource[]): ExamVersion;
//# sourceMappingURL=paper.d.ts.map