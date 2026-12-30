import type { TextbookStore } from './store.ts';
import { REVIEW_MODEL, REVIEW_RESERVE } from '../records/review-ledger.ts';
export { REVIEW_MODEL, REVIEW_RESERVE };
export declare const REVIEW_THRESHOLD = 0.7;
export declare const digest: (value: string | Uint8Array) => string;
export type ReviewRequest = {
    model: typeof REVIEW_MODEL;
    state: unknown;
    questions: Record<string, {
        type: 'noul';
        instructions: unknown;
        criteria: {
            true: string;
            false: string;
        };
    }>;
    assets?: Record<string, {
        type: 'image';
        format: 'jpg';
        data_base64: string;
    }>;
};
export declare const question: (instructions: unknown) => {
    type: "noul";
    instructions: unknown;
    criteria: {
        true: string;
        false: string;
    };
};
export declare class ProcessingError extends Error {
    readonly state: 'budget' | 'uncertain' | 'needs-correction' | 'stale' | 'failed';
    readonly feedback?: string | undefined;
    constructor(state: 'budget' | 'uncertain' | 'needs-correction' | 'stale' | 'failed', message: string, feedback?: string | undefined);
}
/** Source text blocks for literal comparison; the full draft remains in completeness and uncertainty reviews.
 * @param markdown - saved transcription, including retained image references and proofreading markers.
 * @param images - saved image URLs mapped to review asset references for inline symbols.
 * @returns bounded text blocks with inline images retained and layout-only nodes excluded.
 */
export declare function transcriptionBlocks(markdown: string, images?: Record<string, string>): string[];
/** Normalize defect questions to acceptance scores; missing answers can never pass a review. */
export declare function reviewScores(request: ReviewRequest, input: unknown): {
    response: {
        model: "jev-1.14.0";
        usage: {
            input_tokens: number;
        };
        answers: Record<string, {
            type: "noul";
            noul: number;
        }>;
    };
    values: {
        [k: string]: number;
    };
};
/** Reserve before dispatch; retry attempts retain uncertain charges and reuse completed reviews. */
export declare function createTextbookReviewer(store: TextbookStore, options: {
    budget: number;
    job: string;
    retryUncertain: boolean;
    signal: AbortSignal;
    apiKey: string;
    baseUrl?: string | undefined;
    proxyUrl?: string | undefined;
    fetch?: typeof fetch;
}): (request: ReviewRequest) => Promise<{
    id: string;
    scores: {
        [k: string]: number;
    };
}>;
/** Upright baseline JPEG within the review API's image bounds, including narrow crops. */
export declare function reviewImage(bytes: Buffer): Promise<Buffer<ArrayBuffer>>;
//# sourceMappingURL=reviewer.d.ts.map