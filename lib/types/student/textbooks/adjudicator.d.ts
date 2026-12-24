/** Independent visual evidence for rejected source checks; never edits the textbook. */
import type { Context } from '@deepseek-ai/cordis';
import type { z } from 'zod';
import { adjudicationSchema, type TextbookModel, type TextbookPage } from './schema.ts';
import type { TextbookStore } from './store.ts';
import type { ReviewRequest } from './reviewer.ts';
/** Input bundle for independent visual adjudication of rejected textbook page checks. */
export interface AdjudicationInput {
    page: TextbookPage;
    text: string;
    request: ReviewRequest;
    rejected: string[];
}
/** Validated independent adjudication response. */
export type Adjudication = z.infer<typeof adjudicationSchema>;
/** Missing, duplicate and unrelated findings cannot satisfy a rejected check. */
export declare function parseAdjudication(value: unknown, rejected: string[]): Adjudication;
/** Compare rejected checks with original pixels in a separate restricted native Session. */
export declare function adjudicateTextbookPage(ctx: Context, store: TextbookStore, route: TextbookModel, input: AdjudicationInput, sessionId: string, timeoutMs: number, signal: AbortSignal): Promise<Adjudication>;
//# sourceMappingURL=adjudicator.d.ts.map