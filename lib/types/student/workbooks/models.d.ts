/** Bounded visual scans and independent review use native source-limited task sessions. */
import type { Context } from '@deepseek-ai/cordis';
import type { Agent } from '@deepseek-ai/dsh-agent';
import type { KnowledgeBook } from '../knowledge/schema.ts';
import { type ReviewRequest } from '../textbooks/reviewer.ts';
import { type WorkbookOrganization, type WorkbookReview } from './intake-schema.ts';
import type { WorkbookPage } from './schema.ts';
import type { WorkbookStore } from './store.ts';
/** Reject partial inventories, invalid lesson IDs and references outside the workbook. */
export declare function parseWorkbookScan(value: unknown, pages: WorkbookPage[], all: WorkbookPage[], book: KnowledgeBook): {
    role: "blank" | "foreign" | "practice" | "cover" | "test" | "answer_key" | "toc" | "spread";
    section: string;
    printedPage: string;
    title: string;
    lessons: string[];
    duplicateOf: string | null;
    answerFor: {
        section: string;
        from: number;
        to: number;
    }[];
    handwriting: "none" | "present" | "unclear";
    marks: "none" | "present" | "unclear";
    issues: ("number" | "review" | "duplicate" | "quality" | "lesson" | "spread" | "gap" | "order" | "handwriting")[];
    evidence: string;
    pageId: string;
}[];
/** Scan up to six upright previews, then inspect exclusions and duplicate pairs at higher resolution. */
export declare function scanWorkbook(ctx: Context, agent: Agent, store: WorkbookStore, pages: WorkbookPage[], all: WorkbookPage[], book: KnowledgeBook, route: {
    provider: string;
    model: string;
}, timeoutMs: number, signal: AbortSignal): Promise<{
    role: "blank" | "foreign" | "practice" | "cover" | "test" | "answer_key" | "toc" | "spread";
    section: string;
    printedPage: string;
    title: string;
    lessons: string[];
    duplicateOf: string | null;
    answerFor: {
        section: string;
        from: number;
        to: number;
    }[];
    handwriting: "none" | "present" | "unclear";
    marks: "none" | "present" | "unclear";
    issues: ("number" | "review" | "duplicate" | "quality" | "lesson" | "spread" | "gap" | "order" | "handwriting")[];
    evidence: string;
    pageId: string;
}[]>;
/** Review complete original pixels, not thumbnails or the transcriber's own confidence. */
export declare function workbookReviewRequest(store: WorkbookStore, page: WorkbookPage, all: WorkbookPage[], book: KnowledgeBook, organization: WorkbookOrganization, kind: 'organize' | 'transcribe'): Promise<ReviewRequest>;
/** Independent findings may reject or corroborate a Jev check; they never confirm student correctness. */
export declare function adjudicateWorkbook(ctx: Context, agent: Agent, request: ReviewRequest, rejected: string[], route: {
    provider: string;
    model: string;
}, timeoutMs: number, signal: AbortSignal): Promise<WorkbookReview['adjudication']>;
//# sourceMappingURL=models.d.ts.map