/** Workbook workers checkpoint per page; model calls never hold the workspace write queue. */
import type { KnowledgeBook } from '../knowledge/schema.ts';
import { type ReviewRequest } from '../textbooks/reviewer.ts';
import { type WorkbookJob, type WorkbookOrganization, type WorkbookReview } from './intake-schema.ts';
import type { WorkbookPage } from './schema.ts';
import type { WorkbookStore } from './store.ts';
export interface WorkbookProcessing {
    store: WorkbookStore;
    job: WorkbookJob;
    signal: AbortSignal;
    book(): Promise<KnowledgeBook>;
    commit<T>(action: () => T | Promise<T>): Promise<T>;
    scan(pages: WorkbookPage[], all: WorkbookPage[], book: KnowledgeBook): Promise<(WorkbookOrganization & {
        pageId: string;
    })[]>;
    transcribe(page: WorkbookPage, keys: WorkbookPage[], book: KnowledgeBook, feedback: string, signal: AbortSignal): Promise<Pick<WorkbookPage, 'questions' | 'title' | 'lessons' | 'indexHash'>>;
    review(request: ReviewRequest): Promise<{
        id: string;
        scores: Record<string, number>;
    }>;
    adjudicate(request: ReviewRequest, rejected: string[], signal: AbortSignal): Promise<WorkbookReview['adjudication']>;
}
/** Clean organization permits navigation, never publication of learner answers. */
export declare function workbookOrganized(store: WorkbookStore, page: WorkbookPage, indexHash: string): boolean;
/** Keep successful scan/transcription checkpoints across restarts and isolate per-page failures. */
export declare function processWorkbook(deps: WorkbookProcessing): Promise<void>;
//# sourceMappingURL=processing.d.ts.map