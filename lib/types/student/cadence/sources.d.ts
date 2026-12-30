import type { KnowledgeBook } from '../knowledge/schema.ts';
import type { Capture, Mistake } from '../mistakes/schema.ts';
import type { Workbook, WorkbookPage } from '../workbooks/schema.ts';
import type { CadencePaperMistakeSource, CadencePaperWorkbookSource } from './paper.ts';
import type { CadenceLessonItem } from './schema.ts';
export interface CadenceMistake {
    question: Mistake;
    revision: number;
    equivalentRevisions?: number[];
    answeredAt?: number | null;
    questionId?: string;
}
interface PeriodSources {
    mistakes: readonly CadenceMistake[];
    batches: readonly Capture[];
    workbooks: readonly Workbook[];
    workbookPages: readonly WorkbookPage[];
    workbookQuestionIds?: ReadonlyMap<string, string>;
}
/** Count and assemble the same set of originals. A question may appear in several lessons or mistakes. */
export declare function cadenceSources(book: KnowledgeBook, lessons: readonly CadenceLessonItem[], mistakeIds: readonly string[], data: PeriodSources): {
    mistakeSources: CadencePaperMistakeSource[];
    workbookSources: CadencePaperWorkbookSource[];
    count: number;
};
export {};
//# sourceMappingURL=sources.d.ts.map