import type { TextbookStore } from './store.ts';
import { type TextbookProcessing, type TextbookPage } from './schema.ts';
import { type Adjudication, type AdjudicationInput } from './adjudicator.ts';
import { type PageCandidate, type CandidateInput } from './generator.ts';
import { type ReviewRequest } from './reviewer.ts';
/** Exact source identity includes ordering, exclusions, pending candidates and human revisions. */
export declare function textbookSnapshot(store: TextbookStore, bookId: string): Promise<{
    book: {
        format: 1;
        id: string;
        title: string;
        subject: "other" | "chinese" | "math" | "english";
        expectedPages: number | null;
        revision: number;
        enabled?: boolean | undefined;
        confirmedAt?: number | undefined;
        organization?: {
            key: string;
            state: "running" | "ready" | "needs-correction" | "failed";
            attempts: number;
            sessionId: string;
            message: string;
            retryAt?: number | undefined;
        } | undefined;
        grade?: number | undefined;
        semester?: string | undefined;
    };
    pages: {
        format: 1;
        id: string;
        bookId: string;
        position: number;
        printedPage: string;
        sha256: string;
        mediaType: "" | "image/jpeg" | "image/png" | "image/webp";
        width: number;
        height: number;
        original: string;
        revision: number;
        status: "failed" | "received" | "queued" | "parsing" | "review" | "confirmed";
        updatedAt: number;
        excluded?: boolean | undefined;
        duplicateOf?: string | undefined;
        selection?: {
            source: "manual" | "automatic";
            reason: string;
            replacementId?: string | undefined;
        } | undefined;
        content?: {
            path: string;
            assets: {
                path: string;
                left: number;
                top: number;
                width: number;
                height: number;
            }[];
            issues: string[];
            source: "agent" | "manual";
        } | undefined;
        candidate?: {
            path: string;
            assets: {
                path: string;
                left: number;
                top: number;
                width: number;
                height: number;
            }[];
            issues: string[];
            source: "agent" | "manual";
        } | undefined;
        job?: {
            id: string;
            model: {
                provider: string;
                model: string;
            };
            sessionId?: string | undefined;
            startedAt?: number | undefined;
            attempts?: number | undefined;
            retryAt?: number | undefined;
            correction?: {
                attempt: number;
                feedback: string;
            } | undefined;
        } | undefined;
        error?: string | undefined;
    }[];
    texts: string[];
    sourceKey: string;
}>;
export interface ProcessingDependencies {
    review(request: ReviewRequest): Promise<{
        id: string;
        scores: Record<string, number>;
    }>;
    adjudicate(input: AdjudicationInput, sessionId: string): Promise<Adjudication>;
    repair(page: TextbookPage, feedback: string): Promise<void>;
    generate(input: CandidateInput, sessionId: string): Promise<PageCandidate>;
    /** Serialize commits with upload/edit commands; model calls stay outside this boundary. */
    commit<T>(action: () => Promise<T>): Promise<T>;
    signal: AbortSignal;
}
/** Resume checkpoints and bounded corrections; only reviewed source revisions publish. */
export declare function processTextbook(store: TextbookStore, original: TextbookProcessing, deps: ProcessingDependencies): Promise<void>;
//# sourceMappingURL=processing.d.ts.map