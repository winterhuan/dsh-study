import type { Context } from '@deepseek-ai/cordis';
import { z } from 'zod';
import type { recognitionSchema } from './parser.ts';
type Question = z.infer<typeof recognitionSchema>['questions'][number];
/** Check the pixels the notebook will show. A reviewer can only veto a candidate. */
export declare function reviewSources(ctx: Context, workspace: string, title: string, route: {
    provider: string;
    model: string;
}, photos: Map<string, Buffer>, questions: Question[], signal: AbortSignal, remaining: number): Promise<void>;
export {};
//# sourceMappingURL=source-review.d.ts.map