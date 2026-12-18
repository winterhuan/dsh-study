/** Printed text, learner handwriting and grading annotations stay separate until review. */
import type { Context } from '@deepseek-ai/cordis';
import type { Agent } from '@deepseek-ai/dsh-agent';
import type { KnowledgeBook } from '../knowledge/schema.ts';
import type { WorkbookPage } from './schema.ts';
import type { WorkbookStore } from './store.ts';
/** Unknown lessons and ambiguous handwriting cannot become confirmed answers. */
export declare function parseWorkbook(value: unknown, book: KnowledgeBook, hasKey: boolean): {
    title: string;
    lessons: string[];
    indexHash: string;
    questions: {
        number: string;
        prompt: string;
        reference: string;
        response: string;
        teacher: "none" | "correct" | "wrong" | "unclear";
        status: "blank" | "pending" | "correct" | "wrong" | "unclear";
    }[];
};
/** Ask the configured vision model for transcription only. The second image is an optional answer key. */
export declare function recognizeWorkbook(ctx: Context, agent: Agent, store: WorkbookStore, page: WorkbookPage, book: KnowledgeBook, timeoutMs: number, signal: AbortSignal, options?: {
    route?: {
        provider: string;
        model: string;
    };
    keys?: WorkbookPage[];
    feedback?: string;
}): Promise<{
    title: string;
    lessons: string[];
    indexHash: string;
    questions: {
        number: string;
        prompt: string;
        reference: string;
        response: string;
        teacher: "none" | "correct" | "wrong" | "unclear";
        status: "blank" | "pending" | "correct" | "wrong" | "unclear";
    }[];
}>;
//# sourceMappingURL=recognize.d.ts.map