/** Deterministic zero-LLM bridge from workbook practice pages into the structured Exams paper engine. */
import type { KnowledgeBook } from '../knowledge/schema.ts';
import { type Workbook, type WorkbookPage } from '../workbooks/schema.ts';
import { type ExamVersion, type ExamWorkbookMode, type WorkbookPaperRequest } from './schema.ts';
/** Canonical accepted answer recorded when a learner confirms an oral workbook activity. */
export declare const WORKBOOK_ORAL_DONE_ANSWER = "\u5DF2\u5B8C\u6210\u53E3\u5934\u7EC3\u4E60";
/** Canonical accepted answer recorded when a learner confirms a visual-matching workbook activity. */
export declare const WORKBOOK_VISUAL_DONE_ANSWER = "\u5DF2\u5B8C\u6210\u770B\u56FE\u7EC3\u4E60";
/** Classify a workbook prompt into the practice mode the Exams engine should run it in. */
export declare function classifyWorkbookActivity(prompt: string, reference?: string): ExamWorkbookMode;
/** Build a validated ExamVersion draft from workbook practice pages without any model calls. */
export declare function buildWorkbookPaper(request: WorkbookPaperRequest, book: KnowledgeBook, workbook: Workbook, pages: readonly WorkbookPage[], printedPages?: ReadonlyMap<string, string>): ExamVersion;
//# sourceMappingURL=workbook-paper.d.ts.map