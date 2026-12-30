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
        teacher: "none" | "unclear" | "correct" | "wrong";
        status: "blank" | "pending" | "unclear" | "correct" | "wrong" | "partial";
        skillHint?: string | undefined;
        responseEvidence?: {
            firstResponseStatus: "visible" | "not-recorded" | "unclear";
            firstResponse: string | null;
            correctedResponse: string | null;
            marking?: "none" | "unclear" | "correct" | "wrong" | undefined;
        } | undefined;
    }[];
};
/** Ask the learning session model for transcription only. The second image is an optional answer key. */
export declare function recognizeWorkbook(ctx: Context, agent: Agent, store: WorkbookStore, page: WorkbookPage, book: KnowledgeBook, timeoutMs: number, signal: AbortSignal, options?: {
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
        teacher: "none" | "unclear" | "correct" | "wrong";
        status: "blank" | "pending" | "unclear" | "correct" | "wrong" | "partial";
        skillHint?: string | undefined;
        responseEvidence?: {
            firstResponseStatus: "visible" | "not-recorded" | "unclear";
            firstResponse: string | null;
            correctedResponse: string | null;
            marking?: "none" | "unclear" | "correct" | "wrong" | undefined;
        } | undefined;
    }[];
}>;
//# sourceMappingURL=recognize.d.ts.map